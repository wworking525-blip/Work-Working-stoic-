"""
STOIC Python Backend Comprehensive Test Suite
Tests all 8 core Python modules and service logic across medical pedagogics,
grounded citations, 3D storyboard synthesis, Z-Anatomy integration, adaptive learning,
Supabase synchronization, and Antigravity agent diagnostics.
"""

import sys
import os
import unittest
from pathlib import Path

# Add backend_python to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from medical_engine import (
    extract_key_concepts,
    generate_first_principles,
    generate_simplified_explanation,
    generate_podcast_script,
    generate_mcq_set,
)
from grounded_qa import (
    split_into_sentences_with_offsets,
    verify_evidence_in_text,
    answer_grounded_question_locally,
)
from video_explanation_engine import (
    extract_clinical_themes,
    generate_visual_storyboard,
    build_veo_video_prompt,
)
from z_anatomy_service import z_anatomy_service
from adaptive_learning_service import AdaptiveLearningService
from supabase_service import SupabaseService
from antigravity_agent_service import StoicAntigravityAgent
from gemini_service import GeminiService


SAMPLE_NOTE = (
    "The left ventricle generates high systolic pressure, ejecting blood across the aortic valve into the compliant systemic vasculature. "
    "According to Laplace's Law, wall tension increases proportionally to intracavitary radius and transmural pressure. "
    "Elevated afterload triggers concentric hypertrophy to normalize wall stress, eventually risking subendocardial ischemia. "
    "The continuous kinematic chain of cardiac myocytes sustains systemic organ perfusion."
)


class TestMedicalEngine(unittest.TestCase):
    def test_extract_key_concepts(self):
        concepts = extract_key_concepts(SAMPLE_NOTE)
        self.assertIsInstance(concepts, list)
        self.assertTrue(len(concepts) > 0)
        self.assertTrue(any("ventricle" in c or "systolic" in c or "pressure" in c for c in concepts))

    def test_generate_first_principles(self):
        breakdown = generate_first_principles(SAMPLE_NOTE, "How does Laplace law apply?")
        self.assertIn("First Principles", breakdown)
        self.assertIn("Core Intuitive Idea", breakdown)
        self.assertIn("Biomechanical Cascade", breakdown)

    def test_generate_simplified_explanation(self):
        eli5 = generate_simplified_explanation(SAMPLE_NOTE)
        self.assertIn("ELI5", eli5)
        self.assertIn("Everyday Physical Analogy", eli5)

    def test_generate_podcast_script(self):
        podcast = generate_podcast_script(SAMPLE_NOTE, "Cardiovascular Hemodynamics")
        self.assertIn("Dr. Alex:", podcast)
        self.assertIn("Dr. Taylor:", podcast)

    def test_generate_mcq_set(self):
        mcqs = generate_mcq_set(SAMPLE_NOTE, count=4, level="clinical", system_name="Cardiovascular")
        self.assertEqual(len(mcqs), 4)
        for q in mcqs:
            self.assertIn("q", q)
            self.assertEqual(len(q["options"]), 4)
            self.assertIn(q["correct"], ["A", "B", "C", "D"])
            self.assertIn(q["answer"], [0, 1, 2, 3])
            self.assertTrue(len(q["why"]) > 10)


class TestGroundedQA(unittest.TestCase):
    def test_split_into_sentences_with_offsets(self):
        sentences = split_into_sentences_with_offsets(SAMPLE_NOTE)
        self.assertTrue(len(sentences) >= 3)
        for s in sentences:
            self.assertIn("sentence", s)
            self.assertIn("start_char", s)
            self.assertIn("end_char", s)
            self.assertGreater(s["end_char"], s["start_char"])

    def test_verify_evidence_in_text(self):
        quote = "According to Laplace's Law, wall tension increases proportionally to intracavitary radius"
        res = verify_evidence_in_text(SAMPLE_NOTE, quote)
        self.assertTrue(res["verified"])
        self.assertGreater(res["confidence"], 0.8)

    def test_answer_grounded_question_locally(self):
        ans = answer_grounded_question_locally(SAMPLE_NOTE, "What law governs wall tension?")
        self.assertTrue(ans["is_grounded"])
        self.assertIn("Laplace", ans["answer"])
        self.assertTrue(len(ans["citations"]) > 0)

    def test_refuse_unsupported_question(self):
        ans = answer_grounded_question_locally(SAMPLE_NOTE, "What is the orbital speed of Jupiter?")
        self.assertFalse(ans["is_grounded"])
        self.assertIn("cannot support", ans["answer"].lower())


class TestVideoExplanationEngine(unittest.TestCase):
    def test_extract_clinical_themes(self):
        themes = extract_clinical_themes(SAMPLE_NOTE)
        self.assertTrue(themes["is_cardiac"])
        self.assertIn("Cardiovascular Hemodynamics", themes["detected_terms"])

    def test_generate_visual_storyboard(self):
        sb = generate_visual_storyboard(SAMPLE_NOTE, "Ventricular Mechanics")
        self.assertEqual(len(sb.scenes), 4)
        self.assertGreater(sb.total_duration_seconds, 60)
        for scene in sb.scenes:
            self.assertEqual(len(scene.camera_position), 3)
            self.assertEqual(len(scene.camera_target), 3)
            self.assertGreaterEqual(scene.explosion_level, 0.0)
            self.assertLessEqual(scene.explosion_level, 1.0)
            self.assertTrue(len(scene.visual_callouts) > 0)
            self.assertTrue(len(scene.narration_script) > 20)

    def test_build_veo_video_prompt(self):
        prompt = build_veo_video_prompt(SAMPLE_NOTE, "Ventricular Mechanics")
        self.assertIn("Cinematic 4K 60fps", prompt)
        self.assertIn("Ventricular Mechanics", prompt)


class TestZAnatomyService(unittest.TestCase):
    def test_get_repository_files(self):
        repo_data = z_anatomy_service.get_repository_files()
        self.assertIn("files", repo_data)
        file_names = [f["name"] for f in repo_data["files"]]
        self.assertIn("Startup.blend", file_names)
        self.assertIn("TA2.csv", file_names)
        self.assertIn("CheatSheet.png", file_names)

    def test_search_ta2(self):
        results = z_anatomy_service.search_ta2("heart", limit=5)
        self.assertIsInstance(results, list)


class TestAdaptiveLearningService(unittest.TestCase):
    def setUp(self):
        self.service = AdaptiveLearningService(database_path=":memory:")

    def test_add_and_retrieve_resource(self):
        res_id = self.service.add_resource("user-1", "Cardio", SAMPLE_NOTE)
        self.assertTrue(len(res_id) > 10)
        chunks = self.service.retrieve("user-1", "Cardio", "Laplace wall tension")
        self.assertTrue(len(chunks) > 0)

    def test_record_answer_and_bayesian_mastery(self):
        # 1 correct answer -> mastery = (1 + 1) / (1 + 2) = 2/3 = 0.667
        plan = self.service.record_answer("user-1", "Cardio", True)
        self.assertEqual(plan["attempts"], 1)
        self.assertEqual(plan["correct"], 1)
        self.assertAlmostEqual(plan["mastery_estimate"], 0.667, places=2)

    def test_anatomy_labels(self):
        res_id = self.service.add_resource("user-1", "Cardio", SAMPLE_NOTE)
        label_id = self.service.add_anatomy_label(
            resource_id=res_id,
            model_id="human-cardio",
            mesh_name="left_ventricle",
            label="Left Ventricle",
            description="Thick-walled muscular pumping chamber",
        )
        labels = self.service.get_anatomy_labels("user-1", "human-cardio")
        self.assertEqual(len(labels), 1)
        self.assertEqual(labels[0]["mesh_name"], "left_ventricle")


class TestSupabaseService(unittest.TestCase):
    def setUp(self):
        self.service = SupabaseService()

    def test_notes_crud(self):
        saved = self.service.save_note({"title": "Test Ventricle Note", "content": "Important note"})
        self.assertTrue(saved["success"])
        note_id = saved["note"]["id"]

        notes = self.service.get_notes()["notes"]
        self.assertTrue(any(n["id"] == note_id for n in notes))

        deleted = self.service.delete_note(note_id)
        self.assertTrue(deleted["success"])

    def test_quizzes_and_bookmarks(self):
        self.service.save_quiz_attempt({"topic": "Cardio", "score": 90})
        quizzes = self.service.get_quizzes()["quizzes"]
        self.assertTrue(len(quizzes) > 0)

        self.service.save_bookmark({"part_id": "aorta", "name": "Ascending Aorta"})
        bms = self.service.get_bookmarks()["bookmarks"]
        self.assertTrue(any(b.get("part_id") == "aorta" for b in bms))


class TestAntigravityAgentService(unittest.TestCase):
    def setUp(self):
        self.agent = StoicAntigravityAgent()

    def test_subsystem_checks(self):
        c1 = self.agent.check_anatomical_assets()
        self.assertIn(c1["status"], ["optimal", "warning", "error"])

        c2 = self.agent.check_local_z_anatomy_drive()
        self.assertIn(c2["status"], ["optimal", "warning", "error"])

        c3 = self.agent.check_ta2_dictionary()
        self.assertIn(c3["status"], ["optimal", "warning", "error"])

        c4 = self.agent.check_memory_and_performance()
        self.assertIn(c4["status"], ["optimal", "warning", "error"])

    def test_run_full_audit(self):
        report = self.agent.run_full_audit()
        self.assertGreaterEqual(report["healthScore"], 0)
        self.assertLessEqual(report["healthScore"], 100)
        self.assertEqual(len(report["checks"]), 5)
        self.assertEqual(len(report["recommendations"]), 4)

    def test_apply_optimizations(self):
        res = self.agent.apply_optimizations()
        self.assertTrue(res["success"])
        self.assertTrue(len(res["appliedActions"]) >= 3)

    def test_chat(self):
        reply = self.agent.chat("What is the health status of the 3D models?")
        self.assertIn("STOIC", reply)
        self.assertTrue(len(reply) > 50)


class TestGeminiService(unittest.TestCase):
    def setUp(self):
        self.service = GeminiService()

    def test_deterministic_fallbacks(self):
        # Even without network/API key, all medical generation succeeds deterministically
        bd = self.service.generate_breakdown(SAMPLE_NOTE)
        self.assertIn("First Principles", bd["content"])

        eli5 = self.service.generate_eli5(SAMPLE_NOTE)
        self.assertIn("ELI5", eli5["content"])

        pod = self.service.generate_podcast(SAMPLE_NOTE)
        self.assertIn("Dr. Alex:", pod["script"])

        mcqs = self.service.generate_mcqs(SAMPLE_NOTE, count=3)
        self.assertEqual(len(mcqs["questions"]), 3)

        sb = self.service.generate_video_storyboard_data(SAMPLE_NOTE)
        self.assertTrue(sb["success"])
        self.assertIn("storyboard", sb)


if __name__ == "__main__":
    unittest.main()
