import io
import re
import time
from pathlib import Path

import pytest
from PIL import Image

from app import create_app
from signing import make_upload_signature, upload_link_is_valid


def _jpeg_bytes():
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (10, 20, 30)).save(buf, "JPEG")
    return buf.getvalue()


@pytest.fixture
def gated_app(tmp_path, monkeypatch):
    for k in ("RMS_REQUIRE_AUTH", "RMS_API_TOKEN"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("APP_PASSWORD", "pw")
    app = create_app(tmp_path / "loans.db")
    upload_dir = Path(app.config["DB_PATH"]).resolve().parent / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    (upload_dir / "share.jpg").write_bytes(_jpeg_bytes())
    return app


def _signed_path(app, name, exp):
    sig = make_upload_signature(app.config["SECRET_KEY"], name, exp)
    return f"/uploads/{name}?exp={exp}&sig={sig}"


def test_valid_signed_link_opens_without_login(gated_app):
    client = gated_app.test_client()
    assert client.get("/uploads/share.jpg").status_code != 200  # 沒登入、沒簽章：打不開
    exp = int(time.time()) + 600
    assert client.get(_signed_path(gated_app, "share.jpg", exp)).status_code == 200


def test_expired_or_tampered_links_are_refused(gated_app):
    client = gated_app.test_client()
    expired = int(time.time()) - 5
    assert client.get(_signed_path(gated_app, "share.jpg", expired)).status_code != 200
    exp = int(time.time()) + 600
    good = _signed_path(gated_app, "share.jpg", exp)
    assert client.get(good.replace("sig=", "sig=0")).status_code != 200
    assert client.get(good.replace("share.jpg", "other.jpg")).status_code != 200
    assert client.get(good.replace(f"exp={exp}", f"exp={exp + 3600}")).status_code != 200


def test_upload_link_check_rejects_missing_or_garbage_values():
    secret = "s"
    assert not upload_link_is_valid(secret, "a.jpg", None, None)
    assert not upload_link_is_valid(secret, "a.jpg", "abc", "x")
    exp = int(time.time()) + 60
    sig = make_upload_signature(secret, "a.jpg", exp)
    assert upload_link_is_valid(secret, "a.jpg", str(exp), sig)
    assert not upload_link_is_valid(secret, "a.jpg", str(exp), sig, now=exp + 1)


def test_loan_list_carries_a_signed_link_for_each_image(tmp_path, monkeypatch):
    for k in ("APP_PASSWORD", "RMS_REQUIRE_AUTH", "RMS_API_TOKEN"):
        monkeypatch.delenv(k, raising=False)
    app = create_app(tmp_path / "loans.db")
    client = app.test_client()
    client.post("/loans/new", data={"direction": "lent", "counterpart": "ERIC", "item": "分享測試",
                                    "quantity": "1", "loan_date": "2026-11-16", "note": "",
                                    "returned_date": ""})
    loan_id = re.search(r"/loans/(\d+)/edit", client.get("/loans").get_data(as_text=True)).group(1)
    assert 'data-copy-url="' not in client.get("/loans").get_data(as_text=True)  # 還沒有圖片
    buf = io.BytesIO(_jpeg_bytes())
    resp = client.post(f"/loans/{loan_id}/images", data={"files": [(buf, "a.jpg")]},
                       content_type="multipart/form-data")
    assert resp.status_code == 302
    html = client.get("/loans").get_data(as_text=True)
    match = re.search(r'data-copy-url="([^"]+)"', html)
    assert match, "圖片要帶簽章網址"
    assert "exp=" in match.group(1) and "sig=" in match.group(1)
    assert match.group(1).startswith("http")
