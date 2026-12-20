"""
STOIC Backend Configuration
Centralized settings, filesystem paths, and model cascades.
"""

import os
from pathlib import Path

# Load .env from project root (graceful fallback if python-dotenv is not installed)
BASE_DIR = Path(__file__).resolve().parent.parent
_env_path = BASE_DIR / ".env"
try:
    from dotenv import load_dotenv
    load_dotenv(_env_path)
except ImportError:
    if _env_path.exists():
        for _line in _env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            _line = _line.strip()
            if not _line or _line.startswith("#") or "=" not in _line:
                continue
            _k, _v = _line.split("=", 1)
            _k = _k.strip()
            _v = _v.strip().strip('"').strip("'")
            if _k and _k not in os.environ:
                os.environ[_k] = _v

# Server Settings
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "3000"))
DEBUG = os.getenv("DEBUG", "false").lower() == "true"

# Paths
PUBLIC_DIR = BASE_DIR / "public"
DIST_DIR = BASE_DIR / "dist"
MODELS_DIR = PUBLIC_DIR / "models"
DRACO_DIR = PUBLIC_DIR / "draco"
DATA_DIR = PUBLIC_DIR / "data"
TA2_JSON_PATH = DATA_DIR / "ta2_dictionary.json"

# Local E: Drive Z-Anatomy master repository path with workspace clone fallback
LOCAL_E_DRIVE = Path(r"E:\Models-of-human-anatomy-master")
WORKSPACE_CLONE = BASE_DIR / "Models-of-human-anatomy"

# Database Settings
LEARNING_DB = os.getenv("LEARNING_DB", str(BASE_DIR / "learning.db"))

# API Keys & Cloud Credentials
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", "https://hkmvmsjovkwhlpxvzkou.supabase.co")
SUPABASE_ANON_KEY = os.getenv(
    "SUPABASE_ANON_KEY",
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhrbXZtc2pvdmt3aGxweHZ6a291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDk4NTYwMDAsImV4cCI6MjAyNTQzMjAwMH0.placeholder",
)
if not SUPABASE_ANON_KEY or "placeholder" in SUPABASE_ANON_KEY:
    print("[STOIC Config] WARNING: SUPABASE_ANON_KEY is not set. Supabase cloud persistence disabled.")

# Admin/Reviewer email allowlist (comma-separated, requires email_verified=true)
ADMIN_EMAILS = [
    e.strip().lower() for e in os.getenv("ADMIN_EMAILS", "").split(",") if e.strip()
]

# Explicit CORS allowed origins (never combine "*" with allow_credentials=True)
_DEFAULT_ALLOWED_ORIGINS = (
    "http://localhost:3000,http://127.0.0.1:3000,"
    "http://localhost:5173,http://127.0.0.1:5173"
)
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", _DEFAULT_ALLOWED_ORIGINS).split(",")
    if o.strip() and o.strip() != "*"
]
if not ALLOWED_ORIGINS:
    ALLOWED_ORIGINS = _DEFAULT_ALLOWED_ORIGINS.split(",")

# Google Gemini Official Current Model Cascade
PRIMARY_MODELS = ["gemini-3.8-flash", "gemini-4-argon"]
FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
