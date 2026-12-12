import re
from typing import Any
from sqlalchemy.orm import Session

from app.models import AwarenessPost, Ingredient, ScientificReference


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]{2,}", text.lower()))


def retrieve_knowledge(
    db: Session,
    query: str,
    jurisdiction: str = "FSSAI",
    top_k: int = 5,
) -> dict[str, Any]:
    """
    Lightweight local RAG retriever over verified Ingredients, Regulatory Statuses,
    Awareness Posts, and Scientific References. Ready for pgvector semantic upgrade.
    """
    q_tokens = _tokenize(query)
    ins_match = re.findall(r"\b(?:ins|e)?\s*(\d{3,4}[a-z]?)\b", query.lower())

    scored_docs: list[tuple[float, dict[str, Any]]] = []

    for ing in db.query(Ingredient).all():
        corpus = " ".join(
            [
                ing.name,
                ing.scientific_name or "",
                ing.ins_number or "",
                ing.e_number or "",
                ing.cas_number or "",
                " ".join(str(a) for a in (ing.aliases_json or [])),
                ing.category,
                ing.simple_explanation,
                ing.scientific_explanation,
            ]
        )
        doc_tokens = _tokenize(corpus)
        overlap = len(q_tokens & doc_tokens)
        score = float(overlap)

        for code in ins_match:
            if (ing.ins_number and code in ing.ins_number.lower()) or (
                ing.e_number and code in ing.e_number.lower()
            ):
                score += 10.0

        if ing.name.lower() in query.lower():
            score += 8.0

        if score > 0:
            reg_notes = [
                f"{r.jurisdiction}: {r.status} ({r.max_limit_text or r.notes})"
                for r in ing.regulatory_statuses
                if r.jurisdiction.upper() in {jurisdiction.upper(), "WHO_JECFA", "EFSA", "FDA", "FSSAI"}
            ]
            ref_list = ing.references_json or []
            scored_docs.append(
                (
                    score,
                    {
                        "type": "ingredient",
                        "slug": ing.slug,
                        "title": ing.name,
                        "ins_number": ing.ins_number,
                        "e_number": ing.e_number,
                        "cas_number": ing.cas_number,
                        "risk_classification": ing.risk_classification,
                        "simple_explanation": ing.simple_explanation,
                        "simple_explanation_hi": ing.simple_explanation_hi,
                        "scientific_explanation": ing.scientific_explanation,
                        "dose_dependent_risks": ing.dose_dependent_risks,
                        "regulatory": reg_notes,
                        "references": ref_list,
                    },
                )
            )

    for post in db.query(AwarenessPost).filter(AwarenessPost.is_published.is_(True)).all():
        doc_tokens = _tokenize(f"{post.title} {post.summary} {post.content_md}")
        overlap = len(q_tokens & doc_tokens)
        if overlap >= 2:
            scored_docs.append(
                (
                    float(overlap) * 0.9,
                    {
                        "type": "awareness",
                        "slug": post.slug,
                        "title": post.title,
                        "summary": post.summary,
                        "content_md": post.content_md[:600],
                        "references": post.references_json or [],
                    },
                )
            )

    scored_docs.sort(key=lambda x: x[0], reverse=True)
    hits = [d for _, d in scored_docs[:top_k]]

    citations: list[dict[str, str]] = []
    seen_urls: set[str] = set()
    for hit in hits:
        for ref in hit.get("references", []):
            url = ref.get("url") or ""
            title = ref.get("title") or hit["title"]
            if url not in seen_urls:
                seen_urls.add(url)
                citations.append(
                    {
                        "title": title,
                        "authority": ref.get("authority", "Scientific Reference"),
                        "url": url,
                        "snippet": hit.get("simple_explanation") or hit.get("summary") or "",
                    }
                )

    if not citations:
        default_refs = db.query(ScientificReference).limit(2).all()
        for r in default_refs:
            citations.append(
                {
                    "title": r.title,
                    "authority": r.authority,
                    "url": r.url,
                    "snippet": r.summary,
                }
            )

    return {"hits": hits, "citations": citations[:5]}
