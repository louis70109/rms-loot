import sqlite3
from io import BytesIO

from PIL import Image

from app import create_app


def _png():
    buf = BytesIO()
    Image.new("RGB", (120, 90), (30, 90, 160)).save(buf, format="PNG")
    return buf.getvalue()


def _db(app):
    db = sqlite3.connect(app.config["DB_PATH"])
    db.row_factory = sqlite3.Row
    return db


def test_duplicate_loan_copies_fields_and_photos(tmp_path, monkeypatch):
    for k in ("APP_PASSWORD", "RMS_REQUIRE_AUTH", "RMS_API_TOKEN"):
        monkeypatch.delenv(k, raising=False)
    app = create_app(tmp_path / "dupl.db")
    client = app.test_client()
    client.post("/loans/new", data={"direction": "borrowed", "counterpart": "阿航",
                                    "item": "3b goggle", "quantity": "2", "loan_date": "2026-11-29",
                                    "note": "要還"})
    client.post("/loans/1/images", data={"files": [(BytesIO(_png()), "a.png")]},
                content_type="multipart/form-data")
    resp = client.post("/loans/1/duplicate")
    assert resp.status_code == 302
    db = _db(app)
    assert db.execute("SELECT COUNT(*) FROM loans").fetchone()[0] == 2
    new = dict(db.execute("SELECT * FROM loans WHERE id = 2").fetchone())
    assert new["item"] == "3b goggle" and new["counterpart"] == "阿航"
    assert new["quantity"] == 2 and new["note"] == "要還" and new["archived"] == 0
    imgs = [r["filename"] for r in db.execute("SELECT filename FROM loan_images WHERE loan_id = 2")]
    assert len(imgs) == 1
    src = db.execute("SELECT filename FROM loan_images WHERE loan_id = 1").fetchone()["filename"]
    assert imgs[0] != src
    assert (tmp_path / "uploads" / imgs[0]).exists()


def test_duplicate_loan_is_owner_only_and_404_for_missing(tmp_path, monkeypatch):
    for k in ("APP_PASSWORD", "RMS_REQUIRE_AUTH"):
        monkeypatch.delenv(k, raising=False)
    for k, v in {"DISCORD_CLIENT_ID": "123", "DISCORD_CLIENT_SECRET": "shh",
                 "DISCORD_REDIRECT_URI": "https://example.test/cb",
                 "OWNER_DISCORD_IDS": "1566669526534324304", "RMS_SECRET_KEY": "k"}.items():
        monkeypatch.setenv(k, v)
    app = create_app(tmp_path / "dupm.db")
    client = app.test_client()
    with client.session_transaction() as s:
        s["role"] = "member"
        s["name"] = "ERIC"
    assert client.post("/loans/1/duplicate").status_code == 403
    with client.session_transaction() as s:
        s["role"] = "owner"
        s["name"] = "NJ"
    assert client.post("/loans/999/duplicate").status_code == 404
