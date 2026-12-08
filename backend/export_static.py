"""Export de Ludex en site statique pour GitHub Pages.

GitHub Pages ne sait servir que des fichiers : il ne peut pas faire tourner Flask ni SQLite.
Ce script est lancé par la GitHub Action .github/workflows/pages.yml :

    1. il ouvre la vraie base SQLite (gardée d'une exécution à l'autre par l'Action) ;
    2. il récupère les vrais chiffres Steam (même code que l'application locale) ;
    3. il interroge la vraie API Flask et enregistre chaque réponse dans un fichier JSON ;
    4. il copie le frontend et les assets à côté.

Le frontend en ligne lit ensuite ces fichiers JSON (voir frontend/js/static-api.js).

Utilisation :  python export_static.py <dossier_de_sortie>
"""
import json
import shutil
import sys
from pathlib import Path

import steam
import sensitivity
from app import app, FRONTEND_DIR, ASSETS_DIR
from database import connect, init_db

RANGES = ("24H", "7J", "30J")


def write(out, rel, data):
    path = out / "api" / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main(out):
    init_db()
    result = steam.sync()
    print(f"Synchronisation Steam : {result}")
    if result["mode"] != "steam":
        sys.exit("Steam ne répond pas : export annulé, le site en ligne garde les chiffres précédents.")

    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(FRONTEND_DIR, out)
    shutil.copytree(ASSETS_DIR, out / "assets")

    client = app.test_client()

    def get(path):
        res = client.get("/api" + path)
        assert res.status_code == 200, f"{path} : {res.status_code}"
        return res.get_json()

    write(out, "status.json", get("/status"))
    write(out, "stats.json", get("/stats"))
    games = get("/games")
    write(out, "games.json", games)
    for g in games:
        write(out, f"games/{g['id']}.json", get(f"/games/{g['id']}"))
        for r in RANGES:
            write(out, f"history/{g['id']}-{r}.json", get(f"/games/{g['id']}/history?range={r}"))

    with connect() as conn:
        content = {t: [dict(r) for r in conn.execute(f"SELECT * FROM {t} ORDER BY id")]
                   for t in ("reviews", "threads", "posts", "guides")}
    content["senslab"] = [dict(zip(("key", "game", "yaw", "decimals", "where", "line"), g)) for g in sensitivity.GAMES]
    write(out, "content.json", content)

    # Le site est servi sous /Ludex/ : les chemins absolus "/assets/..." deviennent relatifs.
    index = out / "index.html"
    html = index.read_text(encoding="utf-8").replace('"/assets/', '"assets/')
    html = html.replace('<script src="js/api.js"></script>',
                        '<script src="js/api.js"></script>\n<script src="js/static-api.js"></script>')
    index.write_text(html, encoding="utf-8")
    (out / ".nojekyll").write_text("")
    print(f"Site exporté dans {out} ({len(games)} jeux)")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "_site").resolve())
