import asyncio
import base64
import json
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import enforce_rate_limit
from app.core.security import get_optional_user
from app.db.session import get_db
from app.models import AIFeedback, ChatMessage, ChatSession, User
from app.schemas.chat import AIFeedbackRequest, ChatRequest, ChatResponse
from app.services.ai.netra_ai import handle_netra_chat

router = APIRouter(prefix="/chat", tags=["Netra AI Chatbot"])


@router.post("", response_model=ChatResponse)
async def chat_with_netra(
    payload: ChatRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    settings = get_settings()
    if not settings.feature_netra_ai:
        raise HTTPException(status_code=503, detail="Netra AI is currently disabled.")
    enforce_rate_limit(request, bucket="netra_ai", limit=settings.ai_rate_limit_per_minute)
    return await handle_netra_chat(db, req=payload, user=current_user)


@router.post("/stream")
async def stream_chat_with_netra(
    payload: ChatRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    settings = get_settings()
    if not settings.feature_netra_ai:
        raise HTTPException(status_code=503, detail="Netra AI is currently disabled.")
    enforce_rate_limit(request, bucket="netra_ai", limit=settings.ai_rate_limit_per_minute)

    res = await handle_netra_chat(db, req=payload, user=current_user)

    async def event_stream():
        words = res.answer.split(" ")
        chunk_size = 6
        for i in range(0, len(words), chunk_size):
            chunk = " ".join(words[i : i + chunk_size]) + (" " if i + chunk_size < len(words) else "")
            yield f"data: {json.dumps({'type': 'delta', 'content': chunk})}\n\n"
            await asyncio.sleep(0.02)
        yield f"data: {json.dumps({'type': 'done', 'payload': res.model_dump()})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.get("/sessions")
def list_chat_sessions(
    guest_session_id: str | None = None,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    q = db.query(ChatSession)
    if current_user:
        q = q.filter(ChatSession.user_id == current_user.id)
    elif guest_session_id:
        q = q.filter(ChatSession.guest_session_id == guest_session_id)
    else:
        return []
    sessions = q.order_by(ChatSession.updated_at.desc()).limit(30).all()
    return [
        {
            "id": s.id,
            "title": s.title,
            "language": s.language,
            "product_id": s.product_id,
            "created_at": s.created_at,
        }
        for s in sessions
    ]


@router.get("/sessions/{session_id}")
def get_chat_session(
    session_id: int,
    guest_session_id: str | None = None,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    if session.user_id:
        if not current_user or (current_user.id != session.user_id and current_user.role != "admin"):
            raise HTTPException(status_code=403, detail="Not authorized to access this chat session.")
    elif session.guest_session_id and session.guest_session_id != guest_session_id:
        raise HTTPException(status_code=403, detail="Guest session mismatch.")

    msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session.id)
        .order_by(ChatMessage.id.asc())
        .all()
    )
    return {
        "session": {"id": session.id, "title": session.title, "language": session.language},
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "citations": m.citations_json,
                "suggested_actions": getattr(m, "suggested_actions_json", []) or [],
                "agents_used": m.agents_used_json,
                "created_at": m.created_at,
            }
            for m in msgs
        ],
    }


@router.post("/feedback")
def submit_ai_feedback(
    payload: AIFeedbackRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    fb = AIFeedback(
        user_id=current_user.id if current_user else None,
        message_id=payload.message_id,
        rating=payload.rating,
        comment=payload.comment,
        category=payload.category,
    )
    db.add(fb)
    db.commit()
    return {"status": "recorded", "id": fb.id}


@router.post("/transcribe")
async def transcribe_voice_audio(
    request: Request,
    file: UploadFile = File(...),
    language: str = Form("en"),
):
    """Server-side STT fallback (free Groq Whisper / Gemini Flash Audio) for browsers that block Web Speech API."""
    settings = get_settings()
    enforce_rate_limit(request, bucket="netra_ai_stt", limit=settings.ai_rate_limit_per_minute)

    audio_bytes = await file.read()
    if not audio_bytes or len(audio_bytes) > 6 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Audio recording is empty or exceeds 6 MB limit.")

    mime_type = (file.content_type or "audio/webm").split(";")[0].strip()
    lang_code = "hi" if language.startswith("hi") else "en"

    # 1. Free Groq Whisper transcription
    if settings.groq_api_key:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {settings.groq_api_key}"},
                    files={"file": (file.filename or "voice.webm", audio_bytes, mime_type)},
                    data={"model": "whisper-large-v3-turbo", "language": lang_code, "response_format": "json"},
                )
            if resp.status_code == 200:
                text = (resp.json().get("text") or "").strip()
                if text:
                    return {"transcript": text}
        except Exception:
            pass

    # 2. Free Gemini Flash audio transcription
    if settings.gemini_api_key:
        try:
            b64 = base64.b64encode(audio_bytes).decode("ascii")
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent",
                    params={"key": settings.gemini_api_key},
                    json={
                        "contents": [
                            {
                                "parts": [
                                    {
                                        "text": (
                                            "Transcribe the spoken food or nutrition question verbatim in plain text "
                                            f"(language hint: {language}). Return only the spoken words."
                                        )
                                    },
                                    {"inlineData": {"mimeType": mime_type, "data": b64}},
                                ]
                            }
                        ]
                    },
                )
            if resp.status_code == 200:
                cands = resp.json().get("candidates") or []
                parts = cands[0].get("content", {}).get("parts", []) if cands else []
                text = "".join(p.get("text", "") for p in parts).strip()
                if text:
                    return {"transcript": text}
        except Exception:
            pass

    # 3. OpenAI Whisper fallback
    if settings.openai_api_key:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    files={"file": (file.filename or "voice.webm", audio_bytes, mime_type)},
                    data={"model": "whisper-1", "language": lang_code},
                )
            if resp.status_code == 200:
                text = (resp.json().get("text") or "").strip()
                if text:
                    return {"transcript": text}
        except Exception:
            pass

    raise HTTPException(
        status_code=503,
        detail="Server voice transcription is not configured. Open in Google Chrome/Safari or set GROQ_API_KEY / GEMINI_API_KEY on the backend.",
    )
