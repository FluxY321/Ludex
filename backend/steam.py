"""Récupération du nombre de joueurs connectés via l'API publique de Steam.

L'appel ISteamUserStats/GetNumberOfCurrentPlayers est gratuit et ne demande pas de clé.
Il ne compte que les joueurs connectés à Steam.

Si Steam ne répond pas (pas d'Internet, salle de cours filtrée...), on génère des
données de démonstration, marquées source = 'demo' en base et signalées dans l'interface.
Dès qu'une vraie synchronisation réussit, les données de démonstration sont effacées.
"""
import json
import math
import os
import threading
import time
import urllib.error
import urllib.request
import zlib

from database import connect

STEAM_URL = "https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid={appid}"
HOUR = 3_600_000
KEEP_DAYS = 30

_status = {"last_sync": None, "last_error": None, "mode": "inconnu"}
_lock = threading.Lock()


def now_ms():
    return int(time.time() * 1000)


def status():
    return dict(_status)


def fetch_players(appid, timeout=8):
    """Renvoie le nombre de joueurs actuels d'un jeu Steam, ou None si Steam ne le donne pas."""
    with urllib.request.urlopen(STEAM_URL.format(appid=int(appid)), timeout=timeout) as res:
        data = json.load(res)
    response = data.get("response", {})
    return response.get("player_count") if response.get("result") == 1 else None


def sync():
    """Relève le nombre de joueurs de tous les jeux Steam et l'enregistre. Renvoie un résumé."""
    with _lock:
        with connect() as conn:
            games = conn.execute("SELECT id, steam_appid, weight FROM games").fetchall()
        t = now_ms()
        results, errors = {}, 0
        for g in games:
            if not g["steam_appid"]:
                continue
            try:
                n = fetch_players(g["steam_appid"])
                if n is not None:
                    results[g["id"]] = n
            except (urllib.error.URLError, TimeoutError, OSError, ValueError):
                errors += 1
                if not results and errors >= 3:
                    break  # Steam injoignable : inutile d'insister sur tous les jeux
        with connect() as conn:
            if results:
                conn.execute("DELETE FROM player_snapshots WHERE source = 'demo'")
                conn.executemany("INSERT OR REPLACE INTO player_snapshots VALUES (?,?,?, 'steam')",
                                 [(gid, t, n) for gid, n in results.items()])
                _status.update(mode="steam", last_error=None)
            else:
                _status.update(mode="demo", last_error="Steam injoignable")
                if os.getenv("DEMO_DATA", "auto") != "off":
                    _demo_points(conn, games, t)
            conn.execute("DELETE FROM player_snapshots WHERE taken_at < ?", (t - KEEP_DAYS * 24 * HOUR,))
        _status["last_sync"] = t
        return {"mode": _status["mode"], "games_updated": len(results), "errors": errors}


def _demo_value(game, t):
    """Nombre de joueurs fictif : popularité du jeu x rythme de la journée x léger bruit."""
    seed = zlib.crc32(str(game["id"]).encode())
    hour = (t / HOUR) % 24
    daily = 0.72 + 0.28 * math.sin((hour - 9) / 24 * 2 * math.pi)          # pic vers 15 h UTC
    noise = 1 + 0.06 * math.sin(t / HOUR / 3 + seed % 17) + 0.03 * math.sin(t / HOUR * 1.7 + seed % 7)
    return max(0, int(game["weight"] * 10_000 * daily * noise))


def _demo_points(conn, games, t):
    """Ajoute un point de démonstration, et remplit 7 jours d'historique si la base est vide."""
    has_history = conn.execute("SELECT COUNT(*) FROM player_snapshots").fetchone()[0] > 0
    times = [t] if has_history else [t - i * HOUR for i in range(7 * 24, -1, -1)]
    rows = [(g["id"], ts, _demo_value(g, ts)) for g in games for ts in times]
    conn.executemany("INSERT OR REPLACE INTO player_snapshots VALUES (?,?,?, 'demo')", rows)


def start_background_sync():
    """Lance une synchronisation tout de suite, puis toutes les STEAM_SYNC_MINUTES minutes."""
    minutes = max(1, int(os.getenv("STEAM_SYNC_MINUTES", "10")))

    def loop():
        while True:
            try:
                sync()
            except Exception as e:  # on ne veut jamais que le thread s'arrête
                _status["last_error"] = str(e)
            time.sleep(minutes * 60)

    threading.Thread(target=loop, daemon=True, name="steam-sync").start()
