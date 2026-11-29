import sqlite3
from pathlib import Path

from app import create_app, import_drops, import_runs

SAMPLE = Path(__file__).resolve().parent.parent / "sample"


def _db(app):
    db = sqlite3.connect(app.config["DB_PATH"])
    db.row_factory = sqlite3.Row
    return db


def _seeded(tmp_path, monkeypatch):
    for k in ("APP_PASSWORD", "RMS_REQUIRE_AUTH"):
        monkeypatch.delenv(k, raising=False)
    app = create_app(tmp_path / "dup.db")
    db = _db(app)
    import_runs(db, (SAMPLE / "runs.csv").read_text(encoding="utf-8"))
    import_drops(db, (SAMPLE / "drops.csv").read_text(encoding="utf-8"))
    db.commit()
    db.close()
    return app


def test_duplicate_run_copies_every_field_into_a_new_row(tmp_path, monkeypatch):
    app = _seeded(tmp_path, monkeypatch)
    db = _db(app)
    before = db.execute("SELECT COUNT(*) FROM runs").fetchone()[0]
    src = dict(db.execute("SELECT * FROM runs WHERE id = 2").fetchone())
    db.close()
    resp = app.test_client().post("/runs/2/duplicate")
    assert resp.status_code == 302
    db = _db(app)
    assert db.execute("SELECT COUNT(*) FROM runs").fetchone()[0] == before + 1
    new = dict(db.execute("SELECT * FROM runs ORDER BY id DESC LIMIT 1").fetchone())
    for k in ("run_date", "partner", "is_guest", "a_pick", "b_pick", "c_pick", "tape_pick", "note"):
        assert new[k] == src[k], k
    assert new["id"] != src["id"]


def test_duplicate_drop_copies_every_field_into_a_new_row(tmp_path, monkeypatch):
    app = _seeded(tmp_path, monkeypatch)
    db = _db(app)
    before = db.execute("SELECT COUNT(*) FROM drops").fetchone()[0]
    src = dict(db.execute("SELECT * FROM drops WHERE id = 1").fetchone())
    db.close()
    resp = app.test_client().post("/drops/1/duplicate")
    assert resp.status_code == 302
    db = _db(app)
    assert db.execute("SELECT COUNT(*) FROM drops").fetchone()[0] == before + 1
    new = dict(db.execute("SELECT * FROM drops ORDER BY id DESC LIMIT 1").fetchone())
    for k in ("item", "member", "market_price", "sale_price", "sold_date", "paid", "paid_date"):
        assert new[k] == src[k], k


def test_duplicate_missing_row_is_404(tmp_path, monkeypatch):
    app = _seeded(tmp_path, monkeypatch)
    client = app.test_client()
    assert client.post("/runs/99999/duplicate").status_code == 404
    assert client.post("/drops/99999/duplicate").status_code == 404
