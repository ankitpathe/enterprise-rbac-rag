from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from app.auth import get_allowed_access_levels, get_current_user, require_roles
from app.rag_pipeline import delete_document_chunks, index_pdf_bytes, list_accessible_documents
from app.schemas import DeleteDocumentResponse, DocumentInfo, Role, UploadResponse, UserProfile

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.get("", response_model=list[DocumentInfo])
def get_documents(user: UserProfile = Depends(get_current_user)) -> list[DocumentInfo]:
    return list_accessible_documents(user.role)


@router.post("/upload", response_model=UploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    access_level: Role = Form(...),
    user: UserProfile = Depends(require_roles("hr", "admin")),
) -> UploadResponse:
    if access_level not in get_allowed_access_levels(user.role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role '{user.role}' cannot upload '{access_level}' level documents.",
        )

    filename = (file.filename or "document.pdf").strip()
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files (.pdf) are supported.",
        )

    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    try:
        pages_processed, chunks_indexed = index_pdf_bytes(pdf_bytes, filename, access_level)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to index PDF: {exc}",
        )

    return UploadResponse(
        filename=filename,
        access_level=access_level,
        pages_processed=pages_processed,
        chunks_indexed=chunks_indexed,
    )


@router.delete("", response_model=DeleteDocumentResponse)
def delete_document(
    filename: str = Query(..., min_length=1),
    access_level: Role = Query(...),
    user: UserProfile = Depends(require_roles("hr", "admin")),
) -> DeleteDocumentResponse:
    if access_level not in get_allowed_access_levels(user.role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role '{user.role}' cannot delete '{access_level}' level documents.",
        )

    chunks_deleted = delete_document_chunks(filename.strip(), access_level)
    if chunks_deleted == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{filename}' with access level '{access_level}' was not found.",
        )

    return DeleteDocumentResponse(
        filename=filename.strip(),
        access_level=access_level,
        chunks_deleted=chunks_deleted,
    )
