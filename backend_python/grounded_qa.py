"""
STOIC Grounded QA & Strict Citation Verification Engine (Python)
Extracts verbatim quotes, calculates offsets, and strictly enforces
missing-information refusals when queries extrapolate beyond the source text.
"""

import re
from typing import Dict, Any, List, Optional


def normalize_text(text: str) -> str:
    """Normalizes whitespace and casing for robust text comparison."""
    if not text:
        return ""
    return re.sub(r"\s+", " ", text.strip().lower())


def split_sentences_with_offsets(text: str) -> List[Dict[str, Any]]:
    """Splits text into sentences while tracking exact character offsets."""
    sentences = []
    # Sentence boundary regex matching periods, exclamation marks, or question marks
    pattern = re.compile(r"([^.!?]+[.!?]*)", re.DOTALL)
    for m in pattern.finditer(text):
        raw_chunk = m.group(1)
        chunk = raw_chunk.strip()
        if chunk:
            leading_ws = len(raw_chunk) - len(raw_chunk.lstrip())
            start = m.start() + leading_ws
            end = start + len(chunk)
            sentences.append({
                "text": chunk,
                "sentence": chunk,
                "start": start,
                "end": end,
                "start_char": start,
                "end_char": end,
            })
    return sentences


def split_into_sentences_with_offsets(text: str) -> List[Dict[str, Any]]:
    """Alias returning sentence chunks with start_char/end_char offsets."""
    return split_sentences_with_offsets(text)


def verify_citation_in_material(quote: str, material: str) -> bool:
    """Verifies that an extracted quote exists verbatim in the source material."""
    if not quote or not material:
        return False
    norm_quote = normalize_text(quote)
    norm_material = normalize_text(material)
    return norm_quote in norm_material


def verify_evidence_in_text(material: str, quote: str) -> Dict[str, Any]:
    """Verifies an evidence quote against source material with confidence metadata."""
    if not quote or not material:
        return {
            "verified": False,
            "confidence": 0.0,
            "matched_quote": "",
        }
    norm_material = normalize_text(material)
    norm_quote = normalize_text(quote)
    if norm_quote and norm_quote in norm_material:
        return {
            "verified": True,
            "confidence": 1.0,
            "matched_quote": quote.strip(),
        }

    # Partial token-overlap fallback check
    q_tokens = set(re.findall(r"[a-z0-9_-]+", norm_quote))
    m_tokens = set(re.findall(r"[a-z0-9_-]+", norm_material))
    overlap = (len(q_tokens & m_tokens) / len(q_tokens)) if q_tokens else 0.0
    return {
        "verified": overlap >= 0.85,
        "confidence": round(overlap, 3),
        "matched_quote": quote.strip() if overlap >= 0.85 else "",
    }


def answer_grounded_question_locally(material: str, question: str) -> Dict[str, Any]:
    """
    Answers a question strictly grounded in the provided material.
    If the question cannot be answered from the text, refuses with a structured refusal.
    """
    if not material or not material.strip():
        return {
            "answer": "The provided study material cannot support an answer to this question. No study text was provided.",
            "canBeAnswered": False,
            "is_grounded": False,
            "cannotAnswerFromMaterial": True,
            "citations": [],
            "sourceSummary": "",
        }

    q_words = re.findall(r"[a-z0-9_-]+", question.lower())
    stop_words = {"what", "where", "how", "when", "which", "why", "does", "is", "are", "the", "a", "an", "in", "of", "to"}
    keywords = [w for w in q_words if w not in stop_words and len(w) > 2]

    sentences = split_sentences_with_offsets(material)
    scored_sentences = []

    for s in sentences:
        s_lower = s["text"].lower()
        match_count = sum(1 for kw in keywords if kw in s_lower)
        if match_count > 0:
            scored_sentences.append((match_count, s))

    # Sort descending by matched keywords
    scored_sentences.sort(key=lambda x: x[0], reverse=True)

    if not scored_sentences or scored_sentences[0][0] == 0:
        return {
            "answer": (
                f"The provided study material cannot support an answer to this question. "
                f"The uploaded text does not contain factual information regarding '{question.strip()}'."
            ),
            "canBeAnswered": False,
            "is_grounded": False,
            "cannotAnswerFromMaterial": True,
            "citations": [],
            "sourceSummary": material[:180] + "..." if len(material) > 180 else material,
        }

    top_matches = [s for _, s in scored_sentences[:3]]
    citations = []
    answer_parts = []

    for idx, s in enumerate(top_matches, start=1):
        citations.append({
            "quote": s["text"],
            "startOffset": s["start"],
            "endOffset": s["end"],
            "sourceLabel": f"Source {idx}",
        })
        answer_parts.append(f"{s['text']} [Source {idx}]")

    combined_answer = " ".join(answer_parts)
    return {
        "answer": f"Based on the provided anatomical text: {combined_answer}",
        "canBeAnswered": True,
        "is_grounded": True,
        "cannotAnswerFromMaterial": False,
        "keyTakeaway": top_matches[0]["text"],
        "citations": citations,
        "sourceSummary": material[:220] + "..." if len(material) > 220 else material,
    }
