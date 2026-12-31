from sqlalchemy.orm import Session

from app.core.security import sanitize_untrusted_text
from app.models import ChatMessage, ChatSession, Product, ScanHistory, User
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.ai.orchestrator import MultiAgentOrchestrator

orchestrator = MultiAgentOrchestrator()


async def handle_netra_chat(
    db: Session,
    *,
    req: ChatRequest,
    user: User | None = None,
) -> ChatResponse:
    product: Product | None = None
    if req.product_id:
        product = db.query(Product).filter(Product.id == req.product_id).first()
    elif req.barcode:
        product = db.query(Product).filter(Product.barcode == req.barcode).first()

    session: ChatSession | None = None
    if req.session_id:
        session = db.query(ChatSession).filter(ChatSession.id == req.session_id).first()
        if session and user and session.user_id and session.user_id != user.id:
            session = None

    if not session:
        session = ChatSession(
            user_id=user.id if user else None,
            guest_session_id=req.guest_session_id,
            title=sanitize_untrusted_text(req.message, 80) or "Netra AI Consultation",
            language=req.language,
            product_id=product.id if product else None,
            include_scan_history=bool(req.include_scan_history and user),
        )
        db.add(session)
        db.flush()

    # Load prior conversation turns for multi-turn memory before inserting current turn
    prior_msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session.id)
        .order_by(ChatMessage.id.desc())
        .limit(8)
        .all()
    )
    conversation_history = [
        {"role": m.role, "content": m.content} for m in reversed(prior_msgs)
    ]

    if not product and session.product_id:
        product = db.query(Product).filter(Product.id == session.product_id).first()

    db.add(
        ChatMessage(
            session_id=session.id,
            role="user",
            content=sanitize_untrusted_text(req.message, 3000),
        )
    )
    db.flush()

    recent_scan_names: list[str] = []
    if req.include_scan_history and user:
        scans = (
            db.query(ScanHistory)
            .filter(ScanHistory.user_id == user.id)
            .order_by(ScanHistory.scanned_at.desc())
            .limit(5)
            .all()
        )
        for s in scans:
            p = db.query(Product).filter(Product.id == s.product_id).first()
            if p:
                recent_scan_names.append(p.name)

    user_pref = (
        user.preferences
        if user and user.preferences and user.preferences.health_consent_given
        else None
    )
    effective_goal = req.user_goal or (user.preferences.weight_goal if user and user.preferences else None)

    result = await orchestrator.run(
        db,
        query=req.message,
        language=req.language,
        jurisdiction=req.jurisdiction,
        user_goal=effective_goal,
        product=product,
        user=user,
        user_pref=user_pref,
        image_context_text=req.image_context_text,
        recent_scans=recent_scan_names,
        conversation_history=conversation_history,
    )

    assistant_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=result["summary"],
        citations_json=result["citations"],
        suggested_actions_json=result.get("suggested_actions", []),
        agents_used_json=result["agents_used"],
        provider_used=result["provider_used"],
        tokens_used=result["tokens_used"],
        latency_ms=result["latency_ms"],
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return ChatResponse(
        session_id=session.id,
        message_id=assistant_msg.id,
        answer=result["summary"],
        summary=result["summary"],
        scientific_detail=result["scientific_detail"],
        uncertainty_note=result["uncertainty_note"],
        citations=result["citations"],
        follow_ups=result.get("follow_ups", []),
        suggested_actions=result.get("suggested_actions", []),
        agents_used=result["agents_used"],
        provider_used=result["provider_used"],
        tokens_used=result["tokens_used"],
        latency_ms=result["latency_ms"],
    )
