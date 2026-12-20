"""
STOIC Backend Configuration
Centralized settings, filesystem paths, and model cascades.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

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
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhrbXZtc2pvdmt3aGxweHZ6a291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDEyNjQ2NDEsImV4cCI6MjA1Njg0MDY0MX0.Gg_4_W72u_2r_X4L2q4YgYjWpWwtlP2A")

# Google Gemini Official Current Model Cascade
PRIMARY_MODELS = ["gemini-3.8-flash", "gemini-4-argon"]
FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
