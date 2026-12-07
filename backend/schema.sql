-- Schéma de la base SQLite de Ludex.
-- Exécuté à chaque démarrage : CREATE TABLE IF NOT EXISTS ne touche pas aux tables déjà créées.

PRAGMA foreign_keys = ON;

-- Les jeux suivis
CREATE TABLE IF NOT EXISTS games (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    steam_appid  INTEGER UNIQUE,                 -- identifiant Steam (NULL si le jeu n'est pas sur Steam)
    name         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    genres       TEXT NOT NULL DEFAULT '',       -- genres séparés par des virgules
    studio       TEXT NOT NULL DEFAULT '',
    year         INTEGER,
    description  TEXT NOT NULL DEFAULT '',
    weight       REAL NOT NULL DEFAULT 1,        -- popularité relative, sert seulement aux données de démonstration
    created_at   INTEGER NOT NULL
);

-- Relevés du nombre de joueurs connectés (un point toutes les X minutes)
CREATE TABLE IF NOT EXISTS player_snapshots (
    game_id   INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    taken_at  INTEGER NOT NULL,                  -- horodatage en millisecondes
    players   INTEGER NOT NULL,
    source    TEXT NOT NULL CHECK (source IN ('steam', 'demo')),
    PRIMARY KEY (game_id, taken_at)
);

-- Avis des joueurs (note de 1 à 5)
CREATE TABLE IF NOT EXISTS reviews (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id     INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    author      TEXT NOT NULL,
    rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    title       TEXT NOT NULL,
    body        TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER
);

-- Forum : un sujet par jeu, puis des messages dans chaque sujet
CREATE TABLE IF NOT EXISTS threads (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id     INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    author      TEXT NOT NULL,
    title       TEXT NOT NULL,
    created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS posts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id   INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    author      TEXT NOT NULL,
    body        TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER
);

-- Guides : comment jouer, quêtes, astuces, builds
CREATE TABLE IF NOT EXISTS guides (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id     INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    author      TEXT NOT NULL,
    category    TEXT NOT NULL CHECK (category IN ('debuter', 'quetes', 'astuces', 'builds')),
    title       TEXT NOT NULL,
    content     TEXT NOT NULL,                   -- texte avec des sections "## Titre"
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER
);

-- Résultats de la SensLab (calibrage de sensibilité)
CREATE TABLE IF NOT EXISTS sens_results (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    pseudo      TEXT NOT NULL,
    dpi         INTEGER NOT NULL,
    cm360       REAL NOT NULL,                   -- centimètres de souris pour un tour complet
    rounds      TEXT NOT NULL,                   -- détail des 4 rounds au format JSON
    created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_snap_time ON player_snapshots(taken_at);
CREATE INDEX IF NOT EXISTS idx_posts_thread ON posts(thread_id, created_at);
