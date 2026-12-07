"""API REST de Ludex (Flask) + service des fichiers du frontend.

Lancement : python app.py   (voir le README)
Toutes les routes de l'API commencent par /api et répondent en JSON.
"""
import json
import os
import time
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, abort, jsonify, request, send_from_directory

load_dotenv(Path(__file__).resolve().parent.parent / ".env")  # lit .env s'il existe (facultatif)

import sensitivity  # noqa: E402
import steam  # noqa: E402
from database import connect, init_db  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR, ASSETS_DIR = ROOT / "frontend", ROOT / "assets"
HOUR = 3_600_000
GUIDE_CATEGORIES = {"debuter", "quetes", "astuces", "builds"}

app = Flask(__name__, static_folder=None)
app.json.ensure_ascii = False


# ---------- Outils ----------
class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


@app.errorhandler(ApiError)
def handle_api_error(e):
    return jsonify({"error": e.message}), e.status


@app.errorhandler(404)
def not_found(_):
    return jsonify({"error": "Ressource introuvable"}), 404


def now_ms():
    return int(time.time() * 1000)


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Le corps de la requête doit être un objet JSON")
    return data


def text(data, key, label, lo=1, hi=200):
    """Lit un champ texte obligatoire et vérifie sa longueur."""
    value = str(data.get(key, "")).strip()
    if not lo <= len(value) <= hi:
        raise ApiError(f"{label} : entre {lo} et {hi} caractères")
    return value


def get_or_404(conn, table, row_id, label):
    row = conn.execute(f"SELECT * FROM {table} WHERE id = ?", (row_id,)).fetchone()
    if row is None:
        raise ApiError(f"{label} introuvable", 404)
    return row


def check_author(row, data):
    """Sans comptes ni mots de passe, on vérifie au moins que le pseudo correspond à l'auteur."""
    if str(data.get("author", "")).strip().lower() != row["author"].lower():
        raise ApiError("Seul l'auteur peut modifier ou supprimer ce contenu", 403)


# ---------- Santé et synchronisation Steam ----------
@app.get("/api/health")
def health():
    with connect() as conn:
        n = conn.execute("SELECT COUNT(*) FROM games").fetchone()[0]
    return {"status": "ok", "games": n, "steam": steam.status()}


@app.get("/api/status")
def sync_status():
    with connect() as conn:
        row = conn.execute("SELECT source, MAX(taken_at) AS t FROM player_snapshots").fetchone()
    return {**steam.status(), "data_source": row["source"], "data_time": row["t"]}


@app.post("/api/sync")
def sync_now():
    """Force une synchronisation avec Steam (bouton « Actualiser » de l'interface)."""
    return steam.sync()


# ---------- Statistiques de fréquentation ----------
def player_stats(conn):
    """Pour chaque jeu : joueurs actuels, pic et moyenne sur 24 h, variation, mini-courbe."""
    t = now_ms()
    latest = {r["game_id"]: r for r in conn.execute(
        "SELECT game_id, MAX(taken_at) AS t, players, source FROM player_snapshots GROUP BY game_id")}
    day = {r["game_id"]: r for r in conn.execute(
        "SELECT game_id, MAX(players) AS peak, AVG(players) AS avg FROM player_snapshots WHERE taken_at >= ? GROUP BY game_id", (t - 24 * HOUR,))}
    before = {r["game_id"]: r["players"] for r in conn.execute(
        "SELECT game_id, MAX(taken_at) AS t, players FROM player_snapshots WHERE taken_at <= ? GROUP BY game_id", (t - 24 * HOUR,))}
    spark = {}
    for r in conn.execute("SELECT game_id, taken_at / ? AS h, AVG(players) AS p FROM player_snapshots WHERE taken_at >= ? GROUP BY game_id, h ORDER BY h",
                          (HOUR, t - 24 * HOUR)):
        spark.setdefault(r["game_id"], []).append(round(r["p"]))
    out = {}
    for gid, r in latest.items():
        prev = before.get(gid)
        out[gid] = {"players": r["players"], "updated_at": r["t"], "source": r["source"],
                    "peak_24h": day[gid]["peak"] if gid in day else None,
                    "avg_24h": round(day[gid]["avg"]) if gid in day else None,
                    "change_24h": (r["players"] / prev - 1) if prev else None,
                    "spark": spark.get(gid, [])}
    return out


def game_json(row, stats=None, extra=None):
    out = {"id": row["id"], "steam_appid": row["steam_appid"], "name": row["name"],
           "genres": [g for g in row["genres"].split(",") if g], "studio": row["studio"], "year": row["year"],
           "description": row["description"]}
    out["stats"] = stats
    if extra:
        out.update(extra)
    return out


@app.get("/api/games")
def list_games():
    """READ : tous les jeux, classés du plus joué au moins joué (joueurs connectés en ce moment)."""
    with connect() as conn:
        rows = conn.execute("SELECT * FROM games").fetchall()
        stats = player_stats(conn)
        rv = {r["game_id"]: r for r in conn.execute("SELECT game_id, AVG(rating) AS avg, COUNT(*) AS n FROM reviews GROUP BY game_id")}
        gd = {r["game_id"]: r["n"] for r in conn.execute("SELECT game_id, COUNT(*) AS n FROM guides GROUP BY game_id")}
    games = [game_json(r, stats.get(r["id"]), {"rating": round(rv[r["id"]]["avg"], 2) if r["id"] in rv else None,
                                               "reviews": rv[r["id"]]["n"] if r["id"] in rv else 0, "guides": gd.get(r["id"], 0)}) for r in rows]
    games.sort(key=lambda g: -(g["stats"]["players"] if g["stats"] else -1))
    for i, g in enumerate(games, 1):
        g["rank"] = i if g["stats"] else None
    return jsonify(games)


@app.get("/api/games/<int:game_id>")
def get_game(game_id):
    with connect() as conn:
        row = get_or_404(conn, "games", game_id, "Jeu")
        stats = player_stats(conn).get(game_id)
        week = conn.execute("SELECT MAX(players) AS peak, AVG(players) AS avg FROM player_snapshots WHERE game_id = ? AND taken_at >= ?",
                            (game_id, now_ms() - 7 * 24 * HOUR)).fetchone()
        rv = conn.execute("SELECT AVG(rating) AS avg, COUNT(*) AS n FROM reviews WHERE game_id = ?", (game_id,)).fetchone()
        ranks = sorted(((v["players"], k) for k, v in player_stats(conn).items()), reverse=True)
    rank = next((i for i, (_, k) in enumerate(ranks, 1) if k == game_id), None)
    if stats:
        stats.update(peak_7d=week["peak"], avg_7d=round(week["avg"]) if week["avg"] else None)
    return game_json(row, stats, {"rank": rank, "rating": round(rv["avg"], 2) if rv["avg"] else None, "reviews": rv["n"]})


@app.get("/api/games/<int:game_id>/history")
def game_history(game_id):
    """Évolution du nombre de joueurs : moyenne et pic par tranche de temps."""
    ranges = {"24H": (24, 1800_000), "7J": (24 * 7, 2 * HOUR), "30J": (24 * 30, 6 * HOUR)}
    rng = request.args.get("range", "24H")
    if rng not in ranges:
        raise ApiError("Période inconnue (24H, 7J ou 30J)")
    hours, bucket = ranges[rng]
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        rows = conn.execute("SELECT taken_at / ? AS b, AVG(players) AS avg, MAX(players) AS peak FROM player_snapshots "
                            "WHERE game_id = ? AND taken_at >= ? GROUP BY b ORDER BY b",
                            (bucket, game_id, now_ms() - hours * HOUR)).fetchall()
    return jsonify([[r["b"] * bucket, round(r["avg"]), r["peak"]] for r in rows])


@app.get("/api/stats")
def global_stats():
    """Vue d'ensemble : total des joueurs suivis et répartition par genre."""
    with connect() as conn:
        rows = conn.execute("SELECT * FROM games").fetchall()
        stats = player_stats(conn)
    total = sum(s["players"] for s in stats.values())
    genres = {}
    for r in rows:
        s = stats.get(r["id"])
        if not s:
            continue
        for g in [g for g in r["genres"].split(",") if g]:
            genres[g] = genres.get(g, 0) + s["players"]
    top_genres = sorted(genres.items(), key=lambda x: -x[1])[:8]
    moves = [(r["name"], r["id"], stats[r["id"]]["change_24h"]) for r in rows if r["id"] in stats and stats[r["id"]]["change_24h"] is not None]
    moves.sort(key=lambda x: -x[2])
    return {"total_players": total, "games_tracked": len(stats), "genres": [{"genre": g, "players": n} for g, n in top_genres],
            "risers": [{"name": n, "id": i, "change_24h": c} for n, i, c in moves[:3]],
            "fallers": [{"name": n, "id": i, "change_24h": c} for n, i, c in moves[-3:][::-1]],
            "source": next(iter(stats.values()))["source"] if stats else None}


# ---------- Jeux : CRUD ----------
def validate_game(data, partial=False):
    out = {}
    if "name" in data or not partial:
        out["name"] = text(data, "name", "Nom du jeu", 1, 80)
    if "steam_appid" in data:
        v = data["steam_appid"]
        if v in (None, ""):
            out["steam_appid"] = None
        else:
            try:
                out["steam_appid"] = int(v)
            except (TypeError, ValueError):
                raise ApiError("L'identifiant Steam doit être un nombre")
    if "genres" in data:
        genres = data["genres"] if isinstance(data["genres"], list) else str(data["genres"]).split(",")
        out["genres"] = ",".join(g.strip()[:30] for g in genres if str(g).strip())[:200]
    for key, hi in (("studio", 60), ("description", 500)):
        if key in data:
            out[key] = str(data[key]).strip()[:hi]
    if "year" in data and data["year"] not in (None, ""):
        try:
            out["year"] = int(data["year"])
        except (TypeError, ValueError):
            raise ApiError("L'année doit être un nombre")
    return out


@app.post("/api/games")
def create_game():
    """CREATE : ajoute un jeu à suivre (avec son identifiant Steam pour récupérer les joueurs)."""
    data = validate_game(body())
    with connect() as conn:
        if conn.execute("SELECT 1 FROM games WHERE name = ?", (data["name"],)).fetchone():
            raise ApiError("Ce jeu existe déjà", 409)
        if data.get("steam_appid") and conn.execute("SELECT 1 FROM games WHERE steam_appid = ?", (data["steam_appid"],)).fetchone():
            raise ApiError("Cet identifiant Steam est déjà utilisé", 409)
        cols = list(data) + ["created_at"]
        cur = conn.execute(f"INSERT INTO games ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})", (*data.values(), now_ms()))
        game_id = cur.lastrowid
    return get_game(game_id), 201


@app.put("/api/games/<int:game_id>")
def update_game(game_id):
    """UPDATE : modifie les informations d'un jeu."""
    data = validate_game(body(), partial=True)
    if not data:
        raise ApiError("Aucun champ à modifier")
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        if "name" in data and conn.execute("SELECT 1 FROM games WHERE name = ? AND id != ?", (data["name"], game_id)).fetchone():
            raise ApiError("Un autre jeu porte déjà ce nom", 409)
        if data.get("steam_appid") and conn.execute("SELECT 1 FROM games WHERE steam_appid = ? AND id != ?", (data["steam_appid"], game_id)).fetchone():
            raise ApiError("Cet identifiant Steam est déjà utilisé", 409)
        conn.execute(f"UPDATE games SET {', '.join(f'{k} = ?' for k in data)} WHERE id = ?", (*data.values(), game_id))
    return get_game(game_id)


@app.delete("/api/games/<int:game_id>")
def delete_game(game_id):
    """DELETE : supprime un jeu et tout ce qui lui est rattaché (relevés, avis, forum, guides)."""
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        conn.execute("DELETE FROM games WHERE id = ?", (game_id,))
    return "", 204


# ---------- Avis : CRUD ----------
def review_data(data):
    try:
        rating = int(data.get("rating"))
    except (TypeError, ValueError):
        raise ApiError("La note doit être un nombre de 1 à 5")
    if not 1 <= rating <= 5:
        raise ApiError("La note doit être comprise entre 1 et 5")
    return rating, text(data, "title", "Titre", 2, 100), text(data, "body", "Avis", 10, 3000)


@app.get("/api/games/<int:game_id>/reviews")
def list_reviews(game_id):
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        rows = conn.execute("SELECT * FROM reviews WHERE game_id = ? ORDER BY created_at DESC", (game_id,)).fetchall()
    return jsonify([dict(r) for r in rows])


@app.post("/api/games/<int:game_id>/reviews")
def create_review(game_id):
    data = body()
    author = text(data, "author", "Pseudo", 2, 30)
    rating, title, content = review_data(data)
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        cur = conn.execute("INSERT INTO reviews (game_id, author, rating, title, body, created_at) VALUES (?,?,?,?,?,?)",
                           (game_id, author, rating, title, content, now_ms()))
        row = get_or_404(conn, "reviews", cur.lastrowid, "Avis")
    return dict(row), 201


@app.put("/api/reviews/<int:review_id>")
def update_review(review_id):
    data = body()
    rating, title, content = review_data(data)
    with connect() as conn:
        check_author(get_or_404(conn, "reviews", review_id, "Avis"), data)
        conn.execute("UPDATE reviews SET rating = ?, title = ?, body = ?, updated_at = ? WHERE id = ?", (rating, title, content, now_ms(), review_id))
        row = get_or_404(conn, "reviews", review_id, "Avis")
    return dict(row)


@app.delete("/api/reviews/<int:review_id>")
def delete_review(review_id):
    data = request.get_json(silent=True) or {}
    with connect() as conn:
        check_author(get_or_404(conn, "reviews", review_id, "Avis"), data)
        conn.execute("DELETE FROM reviews WHERE id = ?", (review_id,))
    return "", 204


# ---------- Forum : sujets et messages ----------
@app.get("/api/games/<int:game_id>/threads")
def list_threads(game_id):
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        rows = conn.execute("SELECT t.*, COUNT(p.id) AS posts, MAX(p.created_at) AS last_post FROM threads t "
                            "LEFT JOIN posts p ON p.thread_id = t.id WHERE t.game_id = ? GROUP BY t.id ORDER BY last_post DESC", (game_id,)).fetchall()
    return jsonify([dict(r) for r in rows])


@app.post("/api/games/<int:game_id>/threads")
def create_thread(game_id):
    """CREATE : ouvre un sujet avec son premier message."""
    data = body()
    author, title, content = text(data, "author", "Pseudo", 2, 30), text(data, "title", "Titre", 4, 120), text(data, "body", "Message", 2, 5000)
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        t = now_ms()
        cur = conn.execute("INSERT INTO threads (game_id, author, title, created_at) VALUES (?,?,?,?)", (game_id, author, title, t))
        conn.execute("INSERT INTO posts (thread_id, author, body, created_at) VALUES (?,?,?,?)", (cur.lastrowid, author, content, t))
        thread_id = cur.lastrowid
    return get_thread(thread_id), 201


@app.get("/api/threads/<int:thread_id>")
def get_thread(thread_id):
    with connect() as conn:
        t = get_or_404(conn, "threads", thread_id, "Sujet")
        posts = conn.execute("SELECT * FROM posts WHERE thread_id = ? ORDER BY created_at, id", (thread_id,)).fetchall()
    return {**dict(t), "posts": [dict(p) for p in posts]}


@app.delete("/api/threads/<int:thread_id>")
def delete_thread(thread_id):
    data = request.get_json(silent=True) or {}
    with connect() as conn:
        check_author(get_or_404(conn, "threads", thread_id, "Sujet"), data)
        conn.execute("DELETE FROM threads WHERE id = ?", (thread_id,))
    return "", 204


@app.post("/api/threads/<int:thread_id>/posts")
def create_post(thread_id):
    data = body()
    author, content = text(data, "author", "Pseudo", 2, 30), text(data, "body", "Message", 2, 5000)
    with connect() as conn:
        get_or_404(conn, "threads", thread_id, "Sujet")
        conn.execute("INSERT INTO posts (thread_id, author, body, created_at) VALUES (?,?,?,?)", (thread_id, author, content, now_ms()))
    return get_thread(thread_id), 201


@app.put("/api/posts/<int:post_id>")
def update_post(post_id):
    data = body()
    content = text(data, "body", "Message", 2, 5000)
    with connect() as conn:
        post = get_or_404(conn, "posts", post_id, "Message")
        check_author(post, data)
        conn.execute("UPDATE posts SET body = ?, updated_at = ? WHERE id = ?", (content, now_ms(), post_id))
    return get_thread(post["thread_id"])


@app.delete("/api/posts/<int:post_id>")
def delete_post(post_id):
    data = request.get_json(silent=True) or {}
    with connect() as conn:
        post = get_or_404(conn, "posts", post_id, "Message")
        check_author(post, data)
        conn.execute("DELETE FROM posts WHERE id = ?", (post_id,))
    return "", 204


# ---------- Guides : CRUD ----------
def guide_data(data):
    category = data.get("category")
    if category not in GUIDE_CATEGORIES:
        raise ApiError("Catégorie : debuter, quetes, astuces ou builds")
    return category, text(data, "title", "Titre", 4, 140), text(data, "content", "Contenu", 20, 20000)


@app.get("/api/games/<int:game_id>/guides")
def list_guides(game_id):
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        rows = conn.execute("SELECT id, game_id, author, category, title, created_at, updated_at, LENGTH(content) AS length FROM guides "
                            "WHERE game_id = ? ORDER BY category, created_at", (game_id,)).fetchall()
    return jsonify([dict(r) for r in rows])


@app.get("/api/guides/<int:guide_id>")
def get_guide(guide_id):
    with connect() as conn:
        return dict(get_or_404(conn, "guides", guide_id, "Guide"))


@app.post("/api/games/<int:game_id>/guides")
def create_guide(game_id):
    data = body()
    author = text(data, "author", "Pseudo", 2, 30)
    category, title, content = guide_data(data)
    with connect() as conn:
        get_or_404(conn, "games", game_id, "Jeu")
        cur = conn.execute("INSERT INTO guides (game_id, author, category, title, content, created_at) VALUES (?,?,?,?,?,?)",
                           (game_id, author, category, title, content, now_ms()))
        guide_id = cur.lastrowid
    return get_guide(guide_id), 201


@app.put("/api/guides/<int:guide_id>")
def update_guide(guide_id):
    data = body()
    category, title, content = guide_data(data)
    with connect() as conn:
        check_author(get_or_404(conn, "guides", guide_id, "Guide"), data)
        conn.execute("UPDATE guides SET category = ?, title = ?, content = ?, updated_at = ? WHERE id = ?", (category, title, content, now_ms(), guide_id))
    return get_guide(guide_id)


@app.delete("/api/guides/<int:guide_id>")
def delete_guide(guide_id):
    data = request.get_json(silent=True) or {}
    with connect() as conn:
        check_author(get_or_404(conn, "guides", guide_id, "Guide"), data)
        conn.execute("DELETE FROM guides WHERE id = ?", (guide_id,))
    return "", 204


# ---------- SensLab ----------
@app.get("/api/senslab/games")
def sens_games():
    return jsonify([{"key": k, "game": n, "yaw": y} for k, n, y, *_ in sensitivity.GAMES])


@app.get("/api/senslab/convert")
def sens_convert():
    """Sensibilité à mettre dans chaque jeu pour un cm/360 et un DPI donnés."""
    try:
        cm360, dpi = float(request.args["cm360"]), int(request.args["dpi"])
    except (KeyError, ValueError):
        raise ApiError("Paramètres attendus : cm360 et dpi")
    if not (5 <= cm360 <= 200 and 100 <= dpi <= 32000):
        raise ApiError("Valeurs hors limites (cm360 entre 5 et 200, dpi entre 100 et 32000)")
    return {"cm360": cm360, "dpi": dpi, "games": sensitivity.convert(cm360, dpi)}


@app.get("/api/senslab/current")
def sens_current():
    """cm/360 actuel d'un joueur à partir de sa sensibilité dans un jeu (point de départ du test)."""
    try:
        game, sens, dpi = request.args["game"], float(request.args["sens"]), int(request.args["dpi"])
        return {"cm360": round(sensitivity.cm360_from(game, sens, dpi), 2)}
    except (KeyError, ValueError, StopIteration, ZeroDivisionError):
        raise ApiError("Paramètres attendus : game, sens (> 0) et dpi")


@app.get("/api/senslab/results")
def sens_results():
    pseudo = request.args.get("pseudo", "").strip()
    with connect() as conn:
        rows = conn.execute("SELECT * FROM sens_results WHERE (? = '' OR pseudo = ? COLLATE NOCASE) ORDER BY created_at DESC LIMIT 50", (pseudo, pseudo)).fetchall()
    return jsonify([{**dict(r), "rounds": json.loads(r["rounds"])} for r in rows])


@app.post("/api/senslab/results")
def save_sens_result():
    """CREATE : enregistre le résultat d'un calibrage."""
    data = body()
    pseudo = text(data, "pseudo", "Pseudo", 2, 30)
    try:
        dpi, cm360 = int(data["dpi"]), float(data["cm360"])
    except (KeyError, TypeError, ValueError):
        raise ApiError("dpi et cm360 sont obligatoires")
    rounds = data.get("rounds") if isinstance(data.get("rounds"), list) else []
    with connect() as conn:
        cur = conn.execute("INSERT INTO sens_results (pseudo, dpi, cm360, rounds, created_at) VALUES (?,?,?,?,?)",
                           (pseudo, dpi, round(cm360, 2), json.dumps(rounds[:8]), now_ms()))
        row = get_or_404(conn, "sens_results", cur.lastrowid, "Résultat")
    return {**dict(row), "rounds": json.loads(row["rounds"])}, 201


@app.delete("/api/senslab/results/<int:result_id>")
def delete_sens_result(result_id):
    data = request.get_json(silent=True) or {}
    with connect() as conn:
        row = get_or_404(conn, "sens_results", result_id, "Résultat")
        if str(data.get("pseudo", "")).strip().lower() != row["pseudo"].lower():
            raise ApiError("Seul l'auteur peut supprimer ce résultat", 403)
        conn.execute("DELETE FROM sens_results WHERE id = ?", (result_id,))
    return "", 204


# ---------- Frontend ----------
@app.get("/")
def index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.get("/assets/<path:name>")
def static_assets(name):
    return send_from_directory(ASSETS_DIR, name)


@app.get("/<path:name>")
def frontend_files(name):
    if name.startswith("api/"):
        abort(404)
    return send_from_directory(FRONTEND_DIR, name)


if __name__ == "__main__":
    init_db()
    steam.start_background_sync()
    port = int(os.getenv("PORT", "5000"))
    print(f"Ludex tourne sur http://localhost:{port}")
    app.run(host="127.0.0.1", port=port, debug=os.getenv("FLASK_DEBUG", "0") == "1", use_reloader=False)
