from pathlib import Path

import fitz

from app.config import get_settings
from app.rag_pipeline import get_qdrant_client, index_pdf_bytes
from app.schemas import Role

DUMMY_DOCS_DIR = Path(__file__).resolve().parent / "dummy_docs"

DOCUMENTS: list[tuple[str, Role, list[str]]] = [
    (
        "employee_handbook.pdf",
        "employee",
        [
            (
                "NexaTech Solutions - Employee Handbook (2026 Edition)\n\n"
                "1. Office Timings & Core Hours\n"
                "Standard office hours are Monday through Friday, 9:30 AM to 6:30 PM local time. "
                "Core collaboration hours are 11:00 AM to 4:00 PM when all team members are expected "
                "to be reachable on Slack and available for standups or design reviews.\n\n"
                "2. Work-From-Home (WFH) Policy & Allowances\n"
                "Full-time employees are eligible for hybrid work with up to 2 WFH days per week. "
                "WFH days must be logged in the internal portal at least 24 hours in advance. "
                "Employees receive an Internet Reimbursement Allowance of $40/month and a one-time "
                "Ergonomic Home-Office Setup Allowance of $300."
            ),
            (
                "3. Annual Leave, Learning Budget & Wellness\n"
                "All full-time employees receive 18 paid annual leaves per calendar year, accrued at "
                "1.5 days per month, in addition to 10 company-wide public holidays and 8 paid sick "
                "or wellness days. Every employee also receives an Annual Learning & Certification "
                "Allowance of $600 for approved courses in 2026.\n\n"
                "4. IT Support & Security Desk\n"
                "For laptop provisioning, VPN access, MFA resets, or software licenses, contact the "
                "IT Support Desk at it-support@nexatech.internal or open a ticket on #help-it-desk."
            ),
        ],
    ),
    (
        "hr_compensation_policy.pdf",
        "hr",
        [
            (
                "NexaTech Solutions - HR Compensation & Appraisal Policy (CONFIDENTIAL - HR)\n\n"
                "1. Engineering Salary Bands (Annual Base USD)\n"
                "- Junior Software Engineer (L3): $85,000 - $110,000\n"
                "- Software Engineer (L4): $115,000 - $145,000\n"
                "- Senior Software Engineer (L5): $150,000 - $185,000\n"
                "- Staff Engineer (L6): $190,000 - $230,000\n\n"
                "2. Annual Appraisal Cycle\n"
                "Performance reviews and compensation adjustments occur annually in April. "
                "Calibration packets are submitted by department heads in mid-March, and revised "
                "compensation letters take effect on the May 1 payroll cycle."
            ),
            (
                "3. 2026 Performance Bonus & Relocation Allowance\n"
                "Target annual performance bonuses for 2026 are 10% of base salary for L3-L4, "
                "15% for L5, and 20% for L6, weighted 70% on individual impact and 30% on company OKRs. "
                "Eligible outstation hires receive a Relocation Allowance capped at $2,500.\n\n"
                "4. FY2026 Hiring Budget\n"
                "The approved FY2026 recruiting budget is $2.4M, covering 14 net-new engineering "
                "hires, 3 product managers, and 2 enterprise solutions architects."
            ),
        ],
    ),
    (
        "board_financial_report_2026.pdf",
        "admin",
        [
            (
                "NexaTech Solutions - 2026 Board Financial Report (STRICTLY CONFIDENTIAL - ADMIN)\n\n"
                "1. FY2026 Revenue & Margin Performance\n"
                "Total FY2026 ARR reached $28.4M, up 64% YoY. Quarterly recognized revenue:\n"
                "- Q1 2026: $5.6M (Gross Margin: 74%)\n"
                "- Q2 2026: $6.4M (Gross Margin: 76%)\n"
                "- Q3 2026: $7.5M (Gross Margin: 78%)\n"
                "- Q4 2026: $8.9M (Gross Margin: 80%)\n"
                "Net operating profit margin in Q4 2026 reached 14.2%, turning cash-flow positive."
            ),
            (
                "2. Series B Funding & Executive Bonus Pool\n"
                "NexaTech has signed a term sheet for a $42M Series B round led by Apex Ventures "
                "at a $260M pre-money valuation. The Board approved a 2026 Executive Retention Bonus "
                "Pool of $450,000 for VP-level leadership upon Series B closing.\n\n"
                "3. Confidential Enterprise Client Contracts\n"
                "Anchor multi-year contracts include GlobalBank Corp ($3.2M/yr, 3-year term) and "
                "MediCore Health Systems ($2.1M/yr, 2-year term) with strict SOC2 Type II SLAs."
            ),
        ],
    ),
]


def create_pdf(path: Path, pages: list[str]) -> bytes:
    doc = fitz.open()
    for page_text in pages:
        page = doc.new_page(width=595, height=842)
        rect = fitz.Rect(50, 50, 545, 792)
        page.insert_textbox(rect, page_text, fontsize=11, fontname="helv", lineheight=1.4)
    pdf_bytes = doc.tobytes()
    doc.close()
    path.write_bytes(pdf_bytes)
    return pdf_bytes


def main() -> None:
    DUMMY_DOCS_DIR.mkdir(parents=True, exist_ok=True)
    settings = get_settings()
    client = get_qdrant_client()

    existing = {c.name for c in client.get_collections().collections}
    if settings.qdrant_collection in existing:
        client.delete_collection(settings.qdrant_collection)
        print(f"Cleared existing collection '{settings.qdrant_collection}'.")

    for filename, access_level, pages in DOCUMENTS:
        pdf_path = DUMMY_DOCS_DIR / filename
        pdf_bytes = create_pdf(pdf_path, pages)
        # Verify zero '?' replacement artifacts in extracted PDF text
        check_doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        extracted = "\n".join(p.get_text("text") for p in check_doc)
        check_doc.close()
        assert "?" not in extracted, f"Encoding artifact '?' found in {filename}"

        pages_count, chunks_count = index_pdf_bytes(pdf_bytes, filename, access_level)
        print(f"Indexed {filename} [{access_level}]: {pages_count} pages, {chunks_count} chunks")


if __name__ == "__main__":
    main()
