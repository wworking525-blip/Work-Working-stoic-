"""
STOIC Supabase Service
Manages study notes, quiz attempt logs, and 3D anatomical bookmarks with
both Supabase Cloud Postgres support and automatic in-memory / local fallback.
"""

import time
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone

from config import SUPABASE_URL, SUPABASE_ANON_KEY

try:
    from supabase import create_client, Client
    HAS_SUPABASE_SDK = True
except ImportError:
    HAS_SUPABASE_SDK = False


class SupabaseService:
    def __init__(self):
        self.url = SUPABASE_URL
        self.key = SUPABASE_ANON_KEY
        self.client: Optional[Any] = None
        self._notes_cache: List[Dict[str, Any]] = [
            {
                "id": "sn-default-1",
                "title": "Aortic Valve Hemodynamics & Laplace Mechanics",
                "content": "Peak systolic ejection across the aortic valve generates maximum wall stress. Laplace law defines wall stress as proportional to pressure and radius, divided by twice the thickness.",
                "category": "Cardiovascular",
                "system": "cardiovascular",
                "tags": ["hemodynamics", "valves", "laplace"],
                "pinned": True,
                "color": "#e0e7ff",
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        ]
        self._quizzes_cache: List[Dict[str, Any]] = []
        self._bookmarks_cache: List[Dict[str, Any]] = [
            {
                "id": "bm-default-1",
                "part_id": "heart_ventricles",
                "name": "Left & Right Ventricles",
                "system": "cardiovascular",
                "notes": "Pivotal chamber for systolic stroke volume generation.",
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        ]

        if HAS_SUPABASE_SDK and self.url and self.key and "placeholder" not in self.key:
            try:
                self.client = create_client(self.url, self.key)
            except Exception as e:
                print(f"[SupabaseService] Cloud connection error: {e}")

    def get_status(self) -> Dict[str, Any]:
        is_configured = bool(self.url and self.key and "placeholder" not in self.key)
        connected = False
        if is_configured and self.client:
            try:
                resp = self.client.from_("study_notes").select("id").limit(1).execute()
                connected = bool(resp.data is not None)
            except Exception:
                connected = False

        return {
            "status": "ok",
            "provider": "Supabase Cloud Database & Auth Engine",
            "configured": is_configured,
            "connected": connected,
            "url": self.url if is_configured else None,
            "fallback": not connected,
            "cached_notes": len(self._notes_cache),
            "cached_quizzes": len(self._quizzes_cache),
            "cached_bookmarks": len(self._bookmarks_cache),
        }

    # Notes
    def get_notes(self) -> Dict[str, Any]:
        if self.client:
            try:
                res = self.client.from_("study_notes").select("*").order("created_at", desc=True).execute()
                if res.data:
                    return {"notes": res.data, "source": "supabase_cloud"}
            except Exception as e:
                print(f"[SupabaseService] Notes fetch warning: {e}")
        return {"notes": self._notes_cache, "source": "local_cache"}

    def save_note(self, note_data: Dict[str, Any]) -> Dict[str, Any]:
        now_str = datetime.now(timezone.utc).isoformat()
        saved = {
            "id": note_data.get("id") or f"sn-{int(time.time() * 1000)}",
            "title": note_data.get("title", "Untitled Note"),
            "content": note_data.get("content", ""),
            "category": note_data.get("category", "Anatomy"),
            "system": note_data.get("system", "general"),
            "tags": note_data.get("tags", []),
            "pinned": bool(note_data.get("pinned", False)),
            "color": note_data.get("color", "#e0e7ff"),
            "created_at": note_data.get("created_at") or now_str,
            "updated_at": now_str,
        }

        # Update in-memory cache
        self._notes_cache = [saved] + [n for n in self._notes_cache if n["id"] != saved["id"]]

        if self.client:
            try:
                self.client.from_("study_notes").upsert(saved).execute()
            except Exception as e:
                print(f"[SupabaseService] Cloud note upsert warning: {e}")

        return {"success": True, "note": saved}

    def delete_note(self, note_id: str) -> Dict[str, Any]:
        self._notes_cache = [n for n in self._notes_cache if n["id"] != note_id]
        if self.client:
            try:
                self.client.from_("study_notes").delete().eq("id", note_id).execute()
            except Exception as e:
                print(f"[SupabaseService] Cloud note delete warning: {e}")
        return {"success": True, "id": note_id}

    # Quizzes
    def get_quizzes(self) -> Dict[str, Any]:
        if self.client:
            try:
                res = self.client.from_("quiz_attempts").select("*").order("created_at", desc=True).execute()
                if res.data:
                    return {"quizzes": res.data, "source": "supabase_cloud"}
            except Exception as e:
                print(f"[SupabaseService] Quizzes fetch warning: {e}")
        return {"quizzes": self._quizzes_cache, "source": "local_cache"}

    def save_quiz_attempt(self, attempt_data: Dict[str, Any]) -> Dict[str, Any]:
        record = {
            "id": attempt_data.get("id") or f"qz-{int(time.time() * 1000)}",
            "created_at": attempt_data.get("created_at") or datetime.now(timezone.utc).isoformat(),
            **attempt_data,
        }
        self._quizzes_cache = [record] + self._quizzes_cache
        if self.client:
            try:
                self.client.from_("quiz_attempts").insert(record).execute()
            except Exception as e:
                print(f"[SupabaseService] Cloud quiz insert warning: {e}")
        return {"success": True, "quiz": record}

    # Bookmarks
    def get_bookmarks(self) -> Dict[str, Any]:
        return {"bookmarks": self._bookmarks_cache}

    def save_bookmark(self, bm_data: Dict[str, Any]) -> Dict[str, Any]:
        record = {
            "id": bm_data.get("id") or f"bm-{int(time.time() * 1000)}",
            "created_at": datetime.now(timezone.utc).isoformat(),
            **bm_data,
        }
        self._bookmarks_cache = [record] + [b for b in self._bookmarks_cache if b.get("part_id") != record.get("part_id")]
        return {"success": True, "bookmark": record}


# Singleton Supabase service
supabase_service = SupabaseService()
