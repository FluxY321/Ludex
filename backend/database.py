"""Accès à la base SQLite : connexion, création des tables et données de départ."""
import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from seed_data import GAMES, GUIDES, WELCOME

BACKEND_DIR = Path(__file__).resolve().parent
SCHEMA_FILE = BACKEND_DIR / "schema.sql"


def db_path():
    """Chemin du fichier de base, configurable avec DATABASE_PATH (voir .env.example)."""
    path = Path(os.getenv("DATABASE_PATH", "data/ludex.db"))
    if not path.is_absolute():
        path = BACKEND_DIR / path
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


@contextmanager
def connect():
    """Ouvre une connexion, valide (commit) si tout s'est bien passé, annule sinon, puis ferme.

    Usage : with connect() as conn: conn.execute(...)
    Les lignes se lisent comme des dictionnaires : row["name"].
    """
    conn = sqlite3.connect(db_path(), timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    """Crée les tables si besoin, puis insère les données de départ si la base est vide."""
    with connect() as conn:
        conn.executescript(SCHEMA_FILE.read_text(encoding="utf-8"))
        if conn.execute("SELECT COUNT(*) FROM games").fetchone()[0] == 0:
            seed(conn)


def seed(conn):
    t = int(time.time() * 1000)
    for appid, name, genres, studio, year, desc, weight in GAMES:
        conn.execute("INSERT INTO games (steam_appid, name, genres, studio, year, description, weight, created_at) VALUES (?,?,?,?,?,?,?,?)",
                     (appid, name, genres, studio, year, desc, weight, t))
    ids = {r["name"]: r["id"] for r in conn.execute("SELECT id, name FROM games")}
    for game, category, title, content in GUIDES:
        conn.execute("INSERT INTO guides (game_id, author, category, title, content, created_at) VALUES (?,?,?,?,?,?)",
                     (ids[game], "Équipe Ludex", category, title, content, t))
    for name, gid in ids.items():
        title, body = WELCOME
        cur = conn.execute("INSERT INTO threads (game_id, author, title, created_at) VALUES (?,?,?,?)",
                           (gid, "Équipe Ludex", title.format(name=name), t))
        conn.execute("INSERT INTO posts (thread_id, author, body, created_at) VALUES (?,?,?,?)",
                     (cur.lastrowid, "Équipe Ludex", body.format(name=name), t))
