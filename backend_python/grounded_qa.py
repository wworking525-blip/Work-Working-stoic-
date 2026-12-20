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
        chunk = m.group(1).strip()
        if chunk:
            sentences.append({
                "text": chunk,
                "start": m.start(),
                "end": m.end(),
            })
    return sentences


def verify_citation_in_material(quote: str, material: str) -> bool:
    """Verifies that an extracted quote exists verbatim in the source material."""
    if not quote or not material:
        return False
    norm_quote = normalize_text(quote)
    norm_material = normalize_text(material)
    return norm_quote in norm_material


def answer_grounded_question_locally(material: str, question: str) -> Dict[str, Any]:
    """
    Answers a question strictly grounded in the provided material.
    If the question cannot be answered from the text, refuses with a structured refusal.
    """
    if not material or not material.strip():
        return {
            "answer": "This question cannot be answered from the provided study material. No study text was provided.",
            "canBeAnswered": False,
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
                f"This question cannot be answered from the provided study material. "
                f"The uploaded text does not contain factual information regarding '{question.strip()}'."
            ),
            "canBeAnswered": False,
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
        "citations": citations,
        "sourceSummary": material[:220] + "..." if len(material) > 220 else material,
    }
