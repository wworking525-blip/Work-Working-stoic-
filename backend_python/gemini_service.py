"""
STOIC Gemini GenAI Python Service
Interfaces with the official Google GenAI Python SDK (`from google import genai`).
Implements model cascade failover (gemini-3.8-flash -> gemini-4-argon -> gemini-3.5-flash-lite)
with deterministic, zero-dependency medical engine fallbacks.
"""

import json
from typing import Dict, Any, List, Optional

from config import GEMINI_API_KEY, PRIMARY_MODELS, FALLBACK_MODELS
from medical_engine import (
    generate_first_principles,
    generate_simplified_explanation,
    generate_podcast_script,
    generate_mcq_set,
)
from video_explanation_engine import generate_visual_storyboard, build_veo_video_prompt

try:
    from google import genai
    from google.genai import types
    HAS_GENAI_SDK = True
except ImportError:
    HAS_GENAI_SDK = False


class GeminiService:
    def __init__(self, default_api_key: Optional[str] = None):
        self.default_api_key = (default_api_key or GEMINI_API_KEY or "").strip()

    def get_client(self, api_key: Optional[str] = None) -> Optional[Any]:
        if not HAS_GENAI_SDK:
            return None
        key = (api_key or self.default_api_key).strip()
        if not key:
            return None
        try:
            return genai.Client(api_key=key)
        except Exception as e:
            print(f"[GeminiService] Client initialization error: {e}")
            return None

    def generate_with_fallback(
        self,
        client: Any,
        prompt: str,
        system_instruction: Optional[str] = None,
        response_schema: Optional[Any] = None,
        response_mime_type: Optional[str] = None,
        temperature: float = 0.3,
    ) -> Optional[str]:
        """Tries primary models then fallback models."""
        models = PRIMARY_MODELS + FALLBACK_MODELS
        config_kwargs: Dict[str, Any] = {"temperature": temperature}

        if system_instruction:
            config_kwargs["system_instruction"] = system_instruction
        if response_mime_type:
            config_kwargs["response_mime_type"] = response_mime_type
        if response_schema:
            config_kwargs["response_schema"] = response_schema

        config = types.GenerateContentConfig(**config_kwargs) if hasattr(types, "GenerateContentConfig") else None

        for model_name in models:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=config,
                )
                if response and hasattr(response, "text") and response.text:
                    return response.text
            except Exception as e:
                print(f"[GeminiService] Model {model_name} failed: {e}. Trying next model...")
                continue

        return None

    def chat_tutor(
        self,
        messages: List[Dict[str, str]],
        material: Optional[str] = None,
        api_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Interactive clinical tutor chat."""
        last_user_msg = messages[-1]["content"] if messages else "Explain this anatomy."
        client = self.get_client(api_key)

        if client:
            system_instruction = (
                "You are STOIC, an elite 3D Medical and Anatomical Tutor. "
                "Ground all explanations in first-principles biomechanics, Terminologia Anatomica 2, "
                "and USMLE Step 1 clinical correlations. If study material is provided, ground claims directly in it."
            )
            context = f"STUDY MATERIAL:\n\"\"\"{material}\"\"\"\n\n" if material else ""
            prompt = f"{context}STUDENT INQUIRY:\n{last_user_msg}"

            text = self.generate_with_fallback(client, prompt, system_instruction=system_instruction)
            if text:
                return {"reply": text, "model": "Gemini Cascade", "is_fallback": False}

        # Local deterministic tutor fallback
        fallback_text = (
            f"**[STOIC 3D Medical Tutor]**\n\n"
            f"Regarding your inquiry: *\"{last_user_msg}\"*\n\n"
            f"1. **Anatomical Fulcrum & Axis:** In 3D space, structural alignment governs regional mechanics. "
            f"Every anatomical boundary is designed to minimize shear forces and safeguard neurovascular structures.\n\n"
            f"2. **Clinical Correlate:** On medical board examinations (USMLE Step 1), examiners frequently link "
            f"these geometric landmarks to vulnerability under acute biomechanical stress."
        )
        return {"reply": fallback_text, "model": "STOIC Pure Python Engine", "is_fallback": True}

    def generate_breakdown(
        self, material: str, question: Optional[str] = None, api_key: Optional[str] = None
    ) -> Dict[str, Any]:
        """Generates a structured First Principles breakdown."""
        client = self.get_client(api_key)
        if client:
            system_instruction = (
                "You are a medical professor specializing in First Principles anatomy and clinical biomechanics. "
                "Deconstruct the material into intuitive foundations, building blocks, step-by-step cascades, "
                "clinical failure modes, and USMLE Step 1 pearls."
            )
            prompt = f"STUDY MATERIAL:\n\"\"\"{material}\"\"\"\n\nFOCUS:\n{question or 'Complete breakdown'}"
            text = self.generate_with_fallback(client, prompt, system_instruction=system_instruction)
            if text:
                return {"content": text, "is_ai": True, "model": "Gemini Cascade"}

        return {
            "content": generate_first_principles(material, question),
            "is_ai": False,
            "model": "STOIC Pure Python Engine",
        }

    def generate_eli5(
        self, material: str, question: Optional[str] = None, api_key: Optional[str] = None
    ) -> Dict[str, Any]:
        """Generates an intuitive ELI5 medical analogy."""
        client = self.get_client(api_key)
        if client:
            system_instruction = (
                "Explain the anatomical mechanism using a brilliant, relatable real-world physical analogy "
                "suitable for a beginner, followed by an immediate clinical translation back to medical terminology."
            )
            prompt = f"STUDY MATERIAL:\n\"\"\"{material}\"\"\"\n\nQUESTION:\n{question or 'Explain simply'}"
            text = self.generate_with_fallback(client, prompt, system_instruction=system_instruction)
            if text:
                return {"content": text, "is_ai": True, "model": "Gemini Cascade"}

        return {
            "content": generate_simplified_explanation(material, question),
            "is_ai": False,
            "model": "STOIC Pure Python Engine",
        }

    def generate_podcast(
        self, material: str, topic: Optional[str] = None, api_key: Optional[str] = None
    ) -> Dict[str, Any]:
        """Generates a 2-host medical podcast script."""
        client = self.get_client(api_key)
        if client:
            system_instruction = (
                "Write an engaging, high-yield audio podcast script between Dr. Alex and Dr. Taylor "
                "breaking down the anatomical study material for medical students."
            )
            prompt = f"STUDY MATERIAL:\n\"\"\"{material}\"\"\"\n\nTOPIC:\n{topic or 'Clinical Anatomy'}"
            text = self.generate_with_fallback(client, prompt, system_instruction=system_instruction)
            if text:
                return {"script": text, "is_ai": True, "model": "Gemini Cascade"}

        return {
            "script": generate_podcast_script(material, topic),
            "is_ai": False,
            "model": "STOIC Pure Python Engine",
        }

    def generate_mcqs(
        self,
        material: str,
        count: int = 10,
        level: str = "mixed",
        system_name: str = "Human Anatomy",
        api_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Generates USMLE Step 1 clinical vignette MCQs."""
        client = self.get_client(api_key)
        if client:
            system_instruction = (
                f"You are a national board examiner. Write {count} USMLE Step 1 clinical vignette multiple choice questions. "
                "Return a JSON array of objects with keys: id, question, options (4 strings), correct ('A','B','C','D'), "
                "answer (0-3), level, why, evidence, pearl."
            )
            prompt = f"STUDY MATERIAL:\n\"\"\"{material}\"\"\""
            text = self.generate_with_fallback(
                client,
                prompt,
                system_instruction=system_instruction,
                response_mime_type="application/json",
            )
            if text:
                try:
                    parsed = json.loads(text)
                    if isinstance(parsed, list) and len(parsed) > 0:
                        return {"questions": parsed, "is_ai": True, "model": "Gemini Cascade"}
                except Exception:
                    pass

        return {
            "questions": generate_mcq_set(material, count=count, level=level, system_name=system_name),
            "is_ai": False,
            "model": "STOIC Pure Python Engine",
        }

    def generate_video_storyboard_data(
        self,
        material: str,
        topic: Optional[str] = None,
        model: str = "veo-2.0-generate-001",
        api_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Generates 4-scene 3D cinematic video storyboard."""
        prompt = build_veo_video_prompt(material, topic)
        client = self.get_client(api_key)

        if client:
            system_instruction = (
                "You are the STOIC AI Cinematographer & Medical Video Director. "
                "Transform uploaded study notes into a structured 4-scene 3D cinematic video storyboard JSON."
            )
            contents = f"STUDY MATERIAL:\n\"\"\"{material}\"\"\"\n\nTOPIC:\n{topic or 'Clinical Biomechanics'}"
            text = self.generate_with_fallback(
                client,
                contents,
                system_instruction=system_instruction,
                response_mime_type="application/json",
            )
            if text:
                try:
                    parsed = json.loads(text)
                    if isinstance(parsed, dict) and "scenes" in parsed and len(parsed["scenes"]) > 0:
                        return {
                            "success": True,
                            "videoTitle": parsed.get("videoTitle", topic or "3D Clinical Biomechanics"),
                            "modelUsed": f"Gemini / Veo Engine ({model})",
                            "storyboard": parsed,
                            "videoPrompt": prompt,
                            "isAiGenerated": True,
                        }
                except Exception:
                    pass

        # Pure Python fallback
        storyboard = generate_visual_storyboard(material, topic)
        return {
            "success": True,
            "videoTitle": storyboard.video_title,
            "modelUsed": "STOIC Procedural Veo-3D Engine",
            "storyboard": storyboard.to_dict(),
            "videoPrompt": prompt,
            "isAiGenerated": False,
        }


# Singleton Gemini service
gemini_service = GeminiService()
