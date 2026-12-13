"""Northstar Technologies Knowledge Base & RAG search API endpoints."""

from __future__ import annotations

from typing import Any
import uuid

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.knowledge_base.service import (
    _get_or_create_org,
    delete_knowledge_document,
    ingest_knowledge_document,
    list_knowledge_documents,
    search_knowledge_base,
    seed_northstar_knowledge_base,
)

router = APIRouter(prefix="/knowledge-base", tags=["knowledge-base"])


class KnowledgeDocumentCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    doc_type: str = Field(default="policy", min_length=2, max_length=64)
    content: str = Field(min_length=10, max_length=100_000)
    source_filename: str | None = Field(default=None, max_length=255)
    metadata: dict[str, Any] = Field(default_factory=dict)


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=20)
    doc_type: str | None = Field(default=None, max_length=64)


@router.get(
    "/documents",
    status_code=status.HTTP_200_OK,
    summary="List active Northstar knowledge base documents",
)
def list_kb_documents_endpoint(db: Session = Depends(get_db)) -> dict[str, Any]:
    docs = list_knowledge_documents(db)
    return {
        "items": [
            {
                "id": str(d.id),
                "title": d.title,
                "doc_type": d.doc_type,
                "source_filename": d.source_filename,
                "version": d.version,
                "is_synthetic": d.is_synthetic,
                "created_at": d.created_at.isoformat(),
            }
            for d in docs
        ],
        "total": len(docs),
    }


@router.post(
    "/seed",
    status_code=status.HTTP_200_OK,
    summary="Idempotently seed the Northstar Technologies knowledge base",
)
def seed_kb_endpoint(db: Session = Depends(get_db)) -> dict[str, Any]:
    return seed_northstar_knowledge_base(db)


@router.post(
    "/documents",
    status_code=status.HTTP_201_CREATED,
    summary="Ingest a new knowledge base document and generate retrieval chunks",
)
def create_kb_document_endpoint(
    payload: KnowledgeDocumentCreateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    org = _get_or_create_org(db)
    doc = ingest_knowledge_document(
        db,
        organization_id=org.id,
        title=payload.title,
        doc_type=payload.doc_type,
        content=payload.content,
        source_filename=payload.source_filename,
        metadata=payload.metadata,
        is_synthetic=False,
    )
    db.commit()
    db.refresh(doc)
    return {
        "id": str(doc.id),
        "title": doc.title,
        "doc_type": doc.doc_type,
        "version": doc.version,
        "is_synthetic": doc.is_synthetic,
    }


@router.post(
    "/search",
    status_code=status.HTTP_200_OK,
    summary="Hybrid lexical and vector search over Northstar knowledge base chunks",
)
def search_kb_endpoint(
    payload: KnowledgeSearchRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    hits = search_knowledge_base(
        db,
        query=payload.query,
        top_k=payload.top_k,
        doc_type=payload.doc_type,
    )
    return {"query": payload.query, "chunks": hits}


@router.delete(
    "/documents/{document_id}",
    status_code=status.HTTP_200_OK,
    summary="Deactivate a knowledge base document",
)
def delete_kb_document_endpoint(
    document_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    deleted_id = delete_knowledge_document(db, document_id)
    return {"deleted_id": deleted_id}
