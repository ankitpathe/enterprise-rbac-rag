import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from qdrant_client import QdrantClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402
from app import rag_pipeline  # noqa: E402
from seed_data import DOCUMENTS, create_pdf  # noqa: E402


def _semantic_vector(text: str) -> list[float]:
    """Deterministic 6D topic vector for offline Qdrant RBAC verification."""
    t = text.lower()
    v_emp = 1.0 if any(k in t for k in ("wfh", "work-from-home", "leave", "office", "it support", "handbook")) else 0.0
    v_hr = 1.0 if any(k in t for k in ("salary", "band", "appraisal", "hiring", "compensation")) else 0.0
    v_adm = 1.0 if any(k in t for k in ("revenue", "q4", "series b", "margin", "financial", "globalbank")) else 0.0
    v_comp = 1.0 if any(k in t for k in ("bonus", "allowance", "retention", "pool", "relocation", "learning", "internet", "ergonomic")) else 0.0
    v_cafe = 1.0 if any(k in t for k in ("cafeteria", "menu", "friday")) else 0.0
    v_other = 0.05
    norm = (v_emp**2 + v_hr**2 + v_adm**2 + v_comp**2 + v_cafe**2 + v_other**2) ** 0.5
    return [v_emp / norm, v_hr / norm, v_adm / norm, v_comp / norm, v_cafe / norm, v_other / norm]


class RBACPipelineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmpdir = tempfile.TemporaryDirectory()
        cls._qdrant = QdrantClient(path=cls._tmpdir.name)
        cls._llm_calls = 0

        def fake_embed_texts(texts: list[str]) -> list[list[float]]:
            return [_semantic_vector(t) for t in texts]

        def fake_embed_query(text: str) -> list[float]:
            return _semantic_vector(text)

        def fake_generate_answer(query: str, context_blocks: list[dict]) -> rag_pipeline.GroundedLLMOutput:
            cls._llm_calls += 1
            if "cafeteria" in query.lower():
                return rag_pipeline.GroundedLLMOutput(has_answer=False, answer="", used_chunk_ids=[])
            used = [b["chunk_id"] for b in context_blocks]
            sources = ", ".join(f"{b['filename']}#p{b['page']}" for b in context_blocks)
            return rag_pipeline.GroundedLLMOutput(
                has_answer=True,
                answer=f"Grounded answer for '{query}' from [{sources}].",
                used_chunk_ids=used,
            )

        cls._patches = [
            patch.object(rag_pipeline, "get_qdrant_client", return_value=cls._qdrant),
            patch.object(rag_pipeline, "embed_texts", side_effect=fake_embed_texts),
            patch.object(rag_pipeline, "embed_query", side_effect=fake_embed_query),
            patch.object(rag_pipeline, "generate_answer", side_effect=fake_generate_answer),
        ]
        for p in cls._patches:
            p.start()

        docs_dir = Path(cls._tmpdir.name) / "docs"
        docs_dir.mkdir(parents=True, exist_ok=True)
        for filename, level, pages in DOCUMENTS:
            pdf_bytes = create_pdf(docs_dir / filename, pages)
            rag_pipeline.index_pdf_bytes(pdf_bytes, filename, level)

        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls) -> None:
        for p in cls._patches:
            p.stop()
        cls._qdrant.close()
        cls._tmpdir.cleanup()

    def _login(self, role: str) -> dict[str, str]:
        resp = self.client.post("/api/auth/login", json={"role": role})
        self.assertEqual(resp.status_code, 200)
        token = resp.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def test_document_listing_respects_role_hierarchy(self) -> None:
        emp_docs = self.client.get("/api/documents", headers=self._login("employee")).json()
        hr_docs = self.client.get("/api/documents", headers=self._login("hr")).json()
        adm_docs = self.client.get("/api/documents", headers=self._login("admin")).json()

        self.assertEqual([d["filename"] for d in emp_docs], ["employee_handbook.pdf"])
        self.assertEqual(
            {d["filename"] for d in hr_docs},
            {"employee_handbook.pdf", "hr_compensation_policy.pdf"},
        )
        self.assertEqual(
            {d["filename"] for d in adm_docs},
            {
                "employee_handbook.pdf",
                "hr_compensation_policy.pdf",
                "board_financial_report_2026.pdf",
            },
        )

    def test_employee_blocked_from_hr_and_admin_queries_without_llm_call(self) -> None:
        headers = self._login("employee")

        ok_res = self.client.post("/api/chat/query", json={"query": "What is the WFH policy?"}, headers=headers)
        self.assertEqual(ok_res.status_code, 200)
        self.assertFalse(ok_res.json()["access_denied"])
        self.assertEqual(ok_res.json()["citations"][0]["filename"], "employee_handbook.pdf")

        calls_before = self.__class__._llm_calls
        hr_blocked = self.client.post("/api/chat/query", json={"query": "What are the salary bands?"}, headers=headers)
        adm_blocked = self.client.post("/api/chat/query", json={"query": "What was Q4 revenue?"}, headers=headers)

        self.assertTrue(hr_blocked.json()["access_denied"])
        self.assertEqual(hr_blocked.json()["citations"], [])
        self.assertTrue(adm_blocked.json()["access_denied"])
        self.assertEqual(adm_blocked.json()["citations"], [])
        self.assertEqual(self.__class__._llm_calls, calls_before)

    def test_hr_allowed_salary_bands_but_blocked_from_q4_revenue(self) -> None:
        headers = self._login("hr")

        hr_ok = self.client.post("/api/chat/query", json={"query": "What are the salary bands?"}, headers=headers)
        self.assertEqual(hr_ok.status_code, 200)
        self.assertFalse(hr_ok.json()["access_denied"])
        self.assertEqual(hr_ok.json()["citations"][0]["filename"], "hr_compensation_policy.pdf")

        calls_before = self.__class__._llm_calls
        adm_blocked = self.client.post("/api/chat/query", json={"query": "What was Q4 revenue?"}, headers=headers)
        self.assertTrue(adm_blocked.json()["access_denied"])
        self.assertEqual(adm_blocked.json()["citations"], [])
        self.assertEqual(self.__class__._llm_calls, calls_before)

    def test_admin_accesses_all_three_tiers(self) -> None:
        headers = self._login("admin")
        for q, expected_file in [
            ("What is the WFH policy?", "employee_handbook.pdf"),
            ("What are the salary bands?", "hr_compensation_policy.pdf"),
            ("What was Q4 revenue?", "board_financial_report_2026.pdf"),
        ]:
            res = self.client.post("/api/chat/query", json={"query": q}, headers=headers)
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertFalse(body["access_denied"])
            self.assertEqual(body["citations"][0]["filename"], expected_file)

    def test_bonus_allowance_per_role_and_cafeteria_guardrail(self) -> None:
        bonus_q = "List every bonus and allowance mentioned in NexaTech documents for 2026, with exact amounts or percentages."

        emp_body = self.client.post("/api/chat/query", json={"query": bonus_q}, headers=self._login("employee")).json()
        self.assertFalse(emp_body["access_denied"])
        self.assertTrue(all(c["filename"] == "employee_handbook.pdf" for c in emp_body["citations"]))

        hr_body = self.client.post("/api/chat/query", json={"query": bonus_q}, headers=self._login("hr")).json()
        self.assertFalse(hr_body["access_denied"])
        hr_files = {c["filename"] for c in hr_body["citations"]}
        self.assertIn("hr_compensation_policy.pdf", hr_files)
        self.assertNotIn("board_financial_report_2026.pdf", hr_files)

        adm_body = self.client.post("/api/chat/query", json={"query": bonus_q}, headers=self._login("admin")).json()
        self.assertFalse(adm_body["access_denied"])
        adm_files = {c["filename"] for c in adm_body["citations"]}
        self.assertEqual(
            adm_files,
            {"employee_handbook.pdf", "hr_compensation_policy.pdf", "board_financial_report_2026.pdf"},
        )

        cafe_body = self.client.post(
            "/api/chat/query",
            json={"query": "What is the office cafeteria menu on Friday?"},
            headers=self._login("admin"),
        ).json()
        self.assertTrue(cafe_body["access_denied"])
        self.assertEqual(cafe_body["citations"], [])

    def test_upload_permissions_and_cors(self) -> None:
        pdf_path = Path(self._tmpdir.name) / "upload_test.pdf"
        pdf_bytes = create_pdf(pdf_path, ["HR onboarding bonus policy for 2026."])

        emp_resp = self.client.post(
            "/api/documents/upload",
            headers=self._login("employee"),
            files={"file": ("policy.pdf", pdf_bytes, "application/pdf")},
            data={"access_level": "employee"},
        )
        self.assertEqual(emp_resp.status_code, 403)

        hr_admin_resp = self.client.post(
            "/api/documents/upload",
            headers=self._login("hr"),
            files={"file": ("secret.pdf", pdf_bytes, "application/pdf")},
            data={"access_level": "admin"},
        )
        self.assertEqual(hr_admin_resp.status_code, 403)

        hr_ok_resp = self.client.post(
            "/api/documents/upload",
            headers=self._login("hr"),
            files={"file": ("hr_extra.pdf", pdf_bytes, "application/pdf")},
            data={"access_level": "hr"},
        )
        self.assertEqual(hr_ok_resp.status_code, 201)
        self.assertGreaterEqual(hr_ok_resp.json()["chunks_indexed"], 1)

        cors_resp = self.client.options(
            "/api/auth/login",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertEqual(cors_resp.status_code, 200)
        self.assertEqual(cors_resp.headers.get("access-control-allow-origin"), "http://localhost:5173")

    def test_delete_document_respects_rbac_and_purges_qdrant(self) -> None:
        pdf_path = Path(self._tmpdir.name) / "delete_test.pdf"
        pdf_bytes = create_pdf(pdf_path, ["Temporary HR relocation allowance for 2026."])

        up_resp = self.client.post(
            "/api/documents/upload",
            headers=self._login("hr"),
            files={"file": ("temp_hr_delete.pdf", pdf_bytes, "application/pdf")},
            data={"access_level": "hr"},
        )
        self.assertEqual(up_resp.status_code, 201)

        # Employee cannot delete any document
        emp_del = self.client.delete(
            "/api/documents",
            headers=self._login("employee"),
            params={"filename": "temp_hr_delete.pdf", "access_level": "hr"},
        )
        self.assertEqual(emp_del.status_code, 403)

        # HR cannot delete admin-tier documents
        hr_del_admin = self.client.delete(
            "/api/documents",
            headers=self._login("hr"),
            params={"filename": "board_financial_report_2026.pdf", "access_level": "admin"},
        )
        self.assertEqual(hr_del_admin.status_code, 403)

        # HR can permanently delete its own hr-tier upload
        hr_del_ok = self.client.delete(
            "/api/documents",
            headers=self._login("hr"),
            params={"filename": "temp_hr_delete.pdf", "access_level": "hr"},
        )
        self.assertEqual(hr_del_ok.status_code, 200)
        self.assertGreaterEqual(hr_del_ok.json()["chunks_deleted"], 1)

        # Document no longer appears in listing
        hr_docs = self.client.get("/api/documents", headers=self._login("hr")).json()
        self.assertNotIn("temp_hr_delete.pdf", {d["filename"] for d in hr_docs})

        # Deleting again returns 404
        missing_del = self.client.delete(
            "/api/documents",
            headers=self._login("hr"),
            params={"filename": "temp_hr_delete.pdf", "access_level": "hr"},
        )
        self.assertEqual(missing_del.status_code, 404)


if __name__ == "__main__":
    unittest.main()
