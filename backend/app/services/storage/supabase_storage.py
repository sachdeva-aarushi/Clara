"""Private Supabase Storage adapter with local-disk fallback for dev/test."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

from app.core.config import Settings

_LOCAL_STORAGE_ROOT = Path(__file__).resolve().parents[3] / "uploads" / "private"


def is_supabase_storage_configured(settings: Settings) -> bool:
    url = (settings.supabase_url or "").strip()
    key = (settings.supabase_secret_key or "").strip()
    return bool(
        url
        and key
        and "YOUR_PROJECT_REF" not in url
        and "REPLACE_ME" not in key
    )


def upload_private_object(
    *,
    object_path: str,
    data: bytes,
    content_type: str,
    settings: Settings,
) -> dict[str, Any]:
    """Upload bytes to private Supabase Storage (or local private dir when unconfigured)."""
    clean_path = object_path.lstrip("/")
    if is_supabase_storage_configured(settings):
        bucket = settings.supabase_storage_bucket.strip() or "clara-demo-assets"
        base = settings.supabase_url.rstrip("/")
        url = f"{base}/storage/v1/object/{quote(bucket)}/{quote(clean_path)}"
        headers = {
            "Authorization": f"Bearer {settings.supabase_secret_key}",
            "apikey": settings.supabase_secret_key,
            "Content-Type": content_type or "application/octet-stream",
            "x-upsert": "true",
        }
        try:
            with httpx.Client(timeout=20.0) as client:
                resp = client.post(url, content=data, headers=headers)
            if resp.status_code in (200, 201):
                return {
                    "storage_backend": "supabase",
                    "storage_bucket": bucket,
                    "storage_path": clean_path,
                    "size_bytes": len(data),
                }
        except Exception:
            pass

    target = _LOCAL_STORAGE_ROOT / clean_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return {
        "storage_backend": "local",
        "storage_bucket": "local",
        "storage_path": clean_path,
        "size_bytes": len(data),
    }


def create_signed_url(
    *,
    object_path: str,
    settings: Settings,
    expires_in: int = 3600,
    fallback_local_url: str | None = None,
) -> dict[str, Any]:
    """Create a TTL-bound signed URL for a private storage object."""
    clean_path = object_path.lstrip("/")
    expires_at = (datetime.now(timezone.utc) + timedelta(seconds=expires_in)).isoformat()
    if is_supabase_storage_configured(settings):
        bucket = settings.supabase_storage_bucket.strip() or "clara-demo-assets"
        base = settings.supabase_url.rstrip("/")
        url = f"{base}/storage/v1/object/sign/{quote(bucket)}/{quote(clean_path)}"
        headers = {
            "Authorization": f"Bearer {settings.supabase_secret_key}",
            "apikey": settings.supabase_secret_key,
            "Content-Type": "application/json",
        }
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(url, json={"expiresIn": expires_in}, headers=headers)
            if resp.status_code == 200:
                signed_rel = resp.json().get("signedURL") or ""
                if signed_rel:
                    full_url = signed_rel if signed_rel.startswith("http") else f"{base}/storage/v1{signed_rel}"
                    return {
                        "attached": True,
                        "storage_backend": "supabase",
                        "storage_bucket": bucket,
                        "storage_path": clean_path,
                        "signed_url": full_url,
                        "expires_at": expires_at,
                    }
        except Exception:
            pass

    local_target = _LOCAL_STORAGE_ROOT / clean_path
    attached = local_target.is_file() or bool(fallback_local_url)
    return {
        "attached": attached,
        "storage_backend": "local" if attached else None,
        "storage_bucket": "local" if attached else None,
        "storage_path": clean_path if attached else None,
        "signed_url": fallback_local_url if attached else None,
        "expires_at": expires_at if attached else None,
    }


def delete_private_object(*, object_path: str | None, settings: Settings) -> None:
    if not object_path:
        return
    clean_path = object_path.lstrip("/")
    if is_supabase_storage_configured(settings):
        bucket = settings.supabase_storage_bucket.strip() or "clara-demo-assets"
        base = settings.supabase_url.rstrip("/")
        url = f"{base}/storage/v1/object/{quote(bucket)}/{quote(clean_path)}"
        headers = {
            "Authorization": f"Bearer {settings.supabase_secret_key}",
            "apikey": settings.supabase_secret_key,
        }
        try:
            with httpx.Client(timeout=10.0) as client:
                client.delete(url, headers=headers)
        except Exception:
            pass

    local_target = _LOCAL_STORAGE_ROOT / clean_path
    if local_target.is_file():
        try:
            local_target.unlink()
        except OSError:
            pass
