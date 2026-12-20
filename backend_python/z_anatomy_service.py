"""
STOIC Z-Anatomy Integration Service
Integrates the complete Z-Anatomy master repository (E:\\Models-of-human-anatomy-master)
and provides file metadata, 14,711-term TA2 multilingual nomenclature lookup,
and byte-range stream slicing for large 3D scene files (Startup.blend).
Attributed under CC-BY-SA 4.0 (Gauthier Kervyn & Marcin Zielinski).
"""

import os
import csv
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple, Generator

from config import LOCAL_E_DRIVE, WORKSPACE_CLONE, BASE_DIR


class ZAnatomyService:
    def __init__(self):
        self.repo_dir = self._detect_repo_dir()
        self._ta2_cache: Optional[List[Dict[str, str]]] = None

    def _detect_repo_dir(self) -> Path:
        if LOCAL_E_DRIVE.exists():
            return LOCAL_E_DRIVE
        if WORKSPACE_CLONE.exists():
            return WORKSPACE_CLONE
        return BASE_DIR

    @property
    def is_connected(self) -> bool:
        return self.repo_dir.exists() and (self.repo_dir / "Z-Anatomy" / "Startup.blend").exists()

    def get_repository_files(self) -> Dict[str, Any]:
        """Returns metadata for all core master Z-Anatomy anatomical files."""
        has_e_drive = LOCAL_E_DRIVE.exists()
        repo_dir = LOCAL_E_DRIVE if has_e_drive else WORKSPACE_CLONE

        files = [
            {
                "name": "Startup.blend",
                "category": "3D Blender Master Scene",
                "size": "306.8 MB",
                "path": "/models-of-human-anatomy/Z-Anatomy/Startup.blend",
                "localPath": str(repo_dir / "Z-Anatomy" / "Startup.blend"),
                "description": "Complete high-poly 3D human anatomy scene with thousands of bones, muscles, viscera, and nerves.",
            },
            {
                "name": "TA2.csv",
                "category": "International Nomenclature",
                "size": "1.51 MB",
                "path": "/models-of-human-anatomy/TA2.csv",
                "localPath": str(repo_dir / "TA2.csv"),
                "description": "Terminologia Anatomica 2 with 14,711 indexed anatomical entries and 6 translations.",
            },
            {
                "name": "CheatSheet.png",
                "category": "Navigation Guide",
                "size": "282 KB",
                "path": "/models-of-human-anatomy/CheatSheet.png",
                "localPath": str(repo_dir / "CheatSheet.png"),
                "description": "Visual reference guide for standard Blender & Z-Anatomy anatomy navigation hotkeys.",
            },
            {
                "name": "Anatomy-shortcuts.py",
                "category": "Python Hotkey Automation",
                "size": "299 KB",
                "path": "/models-of-human-anatomy/Anatomy-shortcuts.py",
                "localPath": str(repo_dir / "Anatomy-shortcuts.py"),
                "description": "Blender Python addon for anatomical hiding, isolation, x-ray inspection, and system framing.",
            },
            {
                "name": "Z-Biomechanics.7z",
                "category": "Biomechanical Models",
                "size": "21.6 MB",
                "path": "/models-of-human-anatomy/Z-Biomechanics.7z",
                "localPath": str(repo_dir / "Z-Biomechanics.7z"),
                "description": "7-Zip archive containing biomechanical armature joints, movement axes, and kinematics.",
            },
            {
                "name": "Z-Anatomy.zip",
                "category": "Full Model Distribution",
                "size": "86.7 MB",
                "path": "/models-of-human-anatomy/Z-Anatomy.zip",
                "localPath": str(repo_dir / "Z-Anatomy.zip"),
                "description": "Compressed standalone distribution of the Z-Anatomy Blender runtime.",
            },
            {
                "name": "Readme.md",
                "category": "Documentation & Citations",
                "size": "4.2 KB",
                "path": "/models-of-human-anatomy/Readme.md",
                "localPath": str(repo_dir / "Readme.md"),
                "description": "Official Z-Anatomy repository documentation, BodyParts3D origins, and release notes.",
            },
            {
                "name": "License.txt",
                "category": "Open Source License",
                "size": "2.7 KB",
                "path": "/models-of-human-anatomy/License.txt",
                "localPath": str(repo_dir / "License.txt"),
                "description": "Creative Commons Attribution-ShareAlike 4.0 International (CC-BY-SA 4.0).",
            },
        ]

        return {
            "repository": "Z-Anatomy/Models-of-human-anatomy",
            "sourceUrl": "https://github.com/Z-Anatomy/Models-of-human-anatomy.git",
            "license": "CC-BY-SA 4.0",
            "localDriveConnected": has_e_drive,
            "localDrivePath": str(LOCAL_E_DRIVE) if has_e_drive else None,
            "files": files,
        }

    def load_ta2_dictionary(self) -> List[Dict[str, str]]:
        """Loads and caches the 14,711 TA2 terminology items from TA2.csv."""
        if self._ta2_cache is not None:
            return self._ta2_cache

        ta2_file = self.repo_dir / "TA2.csv"
        if not ta2_file.exists():
            ta2_file = LOCAL_E_DRIVE / "TA2.csv"

        if not ta2_file.exists():
            self._ta2_cache = []
            return []

        entries = []
        try:
            with open(ta2_file, mode="r", encoding="utf-8", errors="replace") as f:
                reader = csv.reader(f, delimiter=";")
                headers = next(reader, None)
                for row in reader:
                    if not row:
                        continue
                    # Some TA2.csv exports wrap the entire semicolon-delimited row in outer quotes
                    if len(row) == 1 and ";" in row[0]:
                        row = row[0].split(";")
                    if len(row) < 3:
                        continue
                    ta2_id = row[0].strip()
                    if ta2_id.upper() == "TA2ID":
                        continue
                    entry = {
                        "ta2_id": ta2_id,
                        "english": row[1].strip() if len(row) > 1 else "",
                        "latin": row[2].strip() if len(row) > 2 else "",
                        "french": row[3].strip() if len(row) > 3 else "",
                        "spanish": row[4].strip() if len(row) > 4 else "",
                        "portuguese": row[5].strip() if len(row) > 5 else "",
                        "italian": row[6].strip() if len(row) > 6 else "",
                        "parsi": row[7].strip() if len(row) > 7 else "",
                    }
                    entries.append(entry)
        except Exception as e:
            print(f"[ZAnatomyService] Error loading TA2.csv: {e}")

        self._ta2_cache = entries
        return entries

    def search_ta2(self, query: str, limit: int = 20) -> List[Dict[str, str]]:
        """Searches TA2 terms across English, Latin, French, and Spanish."""
        clean_q = query.lower().strip()
        if not clean_q:
            return []

        all_terms = self.load_ta2_dictionary()
        matches = []
        for item in all_terms:
            if (
                clean_q in item["english"].lower()
                or clean_q in item["latin"].lower()
                or clean_q in item["french"].lower()
                or clean_q in item["spanish"].lower()
                or clean_q == item["ta2_id"]
            ):
                matches.append(item)
                if len(matches) >= limit:
                    break

        return matches

    def get_range_stream(
        self, relative_path: str, range_header: Optional[str]
    ) -> Tuple[Generator[bytes, None, None], int, int, int, int]:
        """
        Parses Range header and yields binary chunk stream for 206 Partial Content.
        Returns: (generator, status_code, start, end, total_size)
        """
        repo_root = self.repo_dir.resolve()
        target = (repo_root / relative_path.lstrip("/\\")).resolve()
        if not target.is_relative_to(repo_root) or not target.exists() or not target.is_file():
            raise FileNotFoundError(f"Asset not found: {relative_path}")

        total_size = target.stat().st_size
        if total_size == 0:
            def empty_gen() -> Generator[bytes, None, None]:
                if False:
                    yield b""
            return empty_gen(), 200, 0, 0, 0

        start = 0
        end = total_size - 1
        status_code = 200

        if range_header and range_header.startswith("bytes="):
            try:
                range_spec = range_header[6:].split(",")[0].strip()
                parts = range_spec.split("-")
                if parts[0]:
                    start = int(parts[0])
                if len(parts) > 1 and parts[1]:
                    end = int(parts[1])
                elif not parts[0]:
                    raise ValueError("Empty range")
                start = max(0, start)
                end = min(total_size - 1, end)
                if start > end:
                    start = 0
                    end = total_size - 1
                else:
                    status_code = 206
            except (ValueError, IndexError):
                start = 0
                end = total_size - 1
                status_code = 200

        content_length = end - start + 1

        def chunk_generator(chunk_size: int = 65536) -> Generator[bytes, None, None]:
            with open(target, "rb") as f:
                f.seek(start)
                bytes_left = content_length
                while bytes_left > 0:
                    read_size = min(chunk_size, bytes_left)
                    data = f.read(read_size)
                    if not data:
                        break
                    bytes_left -= len(data)
                    yield data

        return chunk_generator(), status_code, start, end, total_size


# Singleton service instance
z_anatomy_service = ZAnatomyService()
