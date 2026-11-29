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
    app = create_app(tmp_path / "above.db")
    db = _db(app)
    import_runs(db, (SAMPLE / "runs.csv").read_text(encoding="utf-8"))
    import_drops(db, (SAMPLE / "drops.csv").read_text(encoding="utf-8"))
    db.commit()
    db.close()
    return app


def test_copy_above_overwrites_this_run_with_the_row_above(tmp_path, monkeypatch):
    app = _seeded(tmp_path, monkeypatch)
    db = _db(app)
    above = dict(db.execute("SELECT * FROM runs WHERE id = 2").fetchone())
    db.close()
    resp = app.test_client().post("/runs/3/copy-above")
    assert resp.status_code == 302
    db = _db(app)
    row = dict(db.execute("SELECT * FROM runs WHERE id = 3").fetchone())
    db.close()
    for k in ("run_date", "partner", "is_guest", "a_pick", "b_pick", "c_pick", "tape_pick", "note"):
        assert row[k] == above[k], k


def test_copy_above_drop_overwrites_with_row_above(tmp_path, monkeypatch):
    app = _seeded(tmp_path, monkeypatch)
    db = _db(app)
    above = dict(db.execute("SELECT * FROM drops WHERE id = 1").fetchone())
    db.close()
    app.test_client().post("/drops/2/copy-above")
    db = _db(app)
    row = dict(db.execute("SELECT * FROM drops WHERE id = 2").fetchone())
    db.close()
    for k in ("item", "member", "market_price", "sale_price", "sold_date", "paid", "paid_date"):
        assert row[k] == above[k], k


def test_first_row_has_no_row_above(tmp_path, monkeypatch):
    app = _seeded(tmp_path, monkeypatch)
    client = app.test_client()
    resp = client.post("/runs/1/copy-above", follow_redirects=True)
    assert "上面沒有可以抄的列喵" in resp.get_data(as_text=True)
    assert client.post("/runs/99999/copy-above").status_code == 404
