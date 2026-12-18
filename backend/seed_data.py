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
                "NexaTech Solutions — Employee Handbook (2026 Edition)\n\n"
                "1. Office Timings & Core Hours\n"
                "Standard office hours are Monday through Friday, 9:30 AM to 6:30 PM local time. "
                "Core collaboration hours are 11:00 AM to 4:00 PM when all team members are expected "
                "to be reachable on Slack and available for standups or design reviews.\n\n"
                "2. Work-From-Home (WFH) Policy\n"
                "Full-time employees are eligible for hybrid work with up to 2 WFH days per week. "
                "WFH days must be logged in the internal portal at least 24 hours in advance and "
                "approved by your direct engineering or team manager."
            ),
            (
                "3. Annual Leave & Paid Time Off\n"
                "All full-time employees receive 18 paid annual leaves per calendar year, accrued at "
                "1.5 days per month, in addition to 10 company-wide public holidays and 8 paid sick "
                "or wellness days. Up to 5 unused annual leave days may carry over into Q1.\n\n"
                "4. IT Support & Security Desk\n"
                "For laptop provisioning, VPN access, MFA resets, or software licenses, contact the "
                "IT Support Desk at it-support@nexatech.internal or open a ticket on #help-it-desk. "
                "Urgent production access issues are handled 24/7 via the on-call pager."
            ),
        ],
    ),
    (
        "hr_compensation_policy.pdf",
        "hr",
        [
            (
                "NexaTech Solutions — HR Compensation & Appraisal Policy (CONFIDENTIAL - HR)\n\n"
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
                "3. Performance Bonus Structure\n"
                "Target annual performance bonuses are 10% of base salary for L3-L4, 15% for L5, "
                "and 20% for L6, weighted 70% on individual impact and 30% on company OKRs.\n\n"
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
                "NexaTech Solutions — 2026 Board Financial Report (STRICTLY CONFIDENTIAL - ADMIN)\n\n"
                "1. FY2026 Revenue & Margin Performance\n"
                "Total FY2026 ARR reached $28.4M, up 64% YoY. Quarterly recognized revenue:\n"
                "- Q1 2026: $5.6M (Gross Margin: 74%)\n"
                "- Q2 2026: $6.4M (Gross Margin: 76%)\n"
                "- Q3 2026: $7.5M (Gross Margin: 78%)\n"
                "- Q4 2026: $8.9M (Gross Margin: 80%)\n"
                "Net operating profit margin in Q4 2026 reached 14.2%, turning cash-flow positive."
            ),
            (
                "2. Series B Funding & Valuation\n"
                "NexaTech has signed a term sheet for a $42M Series B round led by Apex Ventures "
                "at a $260M pre-money valuation, scheduled to close in Q2 2027.\n\n"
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
        pages_count, chunks_count = index_pdf_bytes(pdf_bytes, filename, access_level)
        print(f"Indexed {filename} [{access_level}]: {pages_count} pages, {chunks_count} chunks")


if __name__ == "__main__":
    main()
