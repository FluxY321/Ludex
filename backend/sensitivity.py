"""Conversions de sensibilité pour la SensLab.

Chaque jeu tourne la caméra d'un certain nombre de degrés par « count » de souris à la
sensibilité 1 : c'est le « yaw ». À partir de la distance physique pour faire un tour
complet (cm/360) et du DPI de la souris, on retrouve la sensibilité à mettre dans chaque jeu :

    counts pour 360° = cm360 / 2,54 x DPI
    sensibilité      = 360 / (yaw x counts pour 360°)
"""

GAMES = [
    # (clé, nom, yaw en degrés par count, décimales acceptées, où saisir la valeur, ligne à copier)
    ("cs2", "Counter-Strike 2", 0.022, 3, "Console ou fichier autoexec.cfg", 'sensitivity "{v}"'),
    ("valorant", "Valorant", 0.07, 3, "Paramètres > Général > Sensibilité", "{v}"),
    ("apex", "Apex Legends", 0.022, 3, "Fichier settings.cfg (ou Paramètres > Souris)", 'mouse_sensitivity "{v}"'),
    ("overwatch", "Overwatch 2", 0.0066, 2, "Options > Commandes > Sensibilité", "{v}"),
    ("fortnite", "Fortnite", 0.005555, 1, "Paramètres > Souris et clavier > Sensibilité X et Y (en %)", "{v} %"),
]


def counts_per_360(cm360, dpi):
    return cm360 / 2.54 * dpi


def convert(cm360, dpi):
    """Renvoie la sensibilité équivalente dans chaque jeu pour un cm/360 et un DPI donnés."""
    counts = counts_per_360(cm360, dpi)
    out = []
    for key, name, yaw, decimals, where, line in GAMES:
        value = round(360 / (yaw * counts), decimals)
        text = f"{value:.{decimals}f}"
        item = {"key": key, "game": name, "value": value, "text": text, "where": where, "copy": line.format(v=text),
                "edpi": round(value * dpi, 1)}
        if key == "fortnite":
            item["file_value"] = round(value / 100, 4)   # Fortnite écrit 6,4 % comme 0.064 dans son fichier
        out.append(item)
    return out


def cm360_from(game_key, sens, dpi):
    """Calcule le cm/360 actuel d'un joueur à partir de sa sensibilité dans un jeu."""
    yaw = next(g[2] for g in GAMES if g[0] == game_key)
    return 360 / (yaw * sens) / dpi * 2.54
