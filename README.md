<p align="center">
  <img src="assets/logo.png" alt="Logo Ludex" width="140">
</p>

<h1 align="center">Ludex</h1>
<p align="center"><b>Classements, guides et communauté des jeux vidéo, avec la SensLab pour trouver sa sensibilité idéale</b></p>

<p align="center"><a href="https://fluxy321.github.io/Ludex/"><b>Voir la démo en ligne</b></a> (version sans serveur, données de démonstration)</p>

---

## 1. Identité du projet

**Ludex** classe les jeux vidéo du plus joué au moins joué, d'après le nombre de joueurs connectés en direct sur Steam. Chaque jeu a sa fiche avec :
- ses statistiques de fréquentation (joueurs connectés, pic, moyenne, variation sur 24 h, courbe sur 24 h, 7 jours ou 30 jours) ;
- des **guides** écrits par la communauté : comment débuter, les quêtes, des astuces, des builds ;
- des **avis** notés de 1 à 5 ;
- un **forum** avec sujets et réponses.

L'onglet **SensLab** est un calibreur de sensibilité « par l'action ». Les convertisseurs classiques font une simple règle de trois entre deux jeux. Ici, le joueur suit une cible mouvante dans un mini-jeu de précision qui verrouille le pointeur de la souris. La SensLab mesure s'il dépasse la cible (overshoot) ou s'il reste derrière (undershoot), et resserre la sensibilité en 4 rounds. Elle donne ensuite la valeur exacte à copier dans CS2, Valorant, Apex Legends, Overwatch 2 et Fortnite.

| Classement | Fiche d'un jeu (guides) | SensLab |
|---|---|---|
| ![Classement](assets/capture-classement.png) | ![Fiche jeu](assets/capture-fiche-jeu.png) | ![SensLab](assets/capture-senslab.png) |

**Le CRUD en base de données couvre :**

| Élément | Ajouter | Afficher | Modifier | Supprimer |
|---|---|---|---|---|
| Jeux (page Gestion) | ✓ | ✓ | ✓ | ✓ |
| Guides | ✓ | ✓ | ✓ | ✓ |
| Avis | ✓ | ✓ | ✓ | ✓ |
| Sujets et messages du forum | ✓ | ✓ | ✓ (messages) | ✓ |
| Résultats de la SensLab | ✓ | ✓ | – | ✓ |

---

## 2. Installation et lancement

### Prérequis
- **Python 3.10 ou plus récent** (`python --version` ou `python3 --version`)
- **Git**
- Un navigateur récent. Pour la SensLab : Chrome ou Edge conseillés, car ils donnent les mouvements bruts de la souris.
- Une connexion Internet pour récupérer les vrais chiffres de Steam. Sans Internet, l'application fonctionne avec des données de démonstration, clairement signalées.

### Lancement pas à pas

**macOS / Linux**
```bash
git clone https://github.com/FluxY321/Ludex.git
cd Ludex
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cd backend
python app.py
```

**Windows (PowerShell)**
```powershell
git clone https://github.com/FluxY321/Ludex.git
cd Ludex
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
cd backend
python app.py
```

Ouvrir ensuite **http://localhost:5000**.

Au premier lancement :
- la base `backend/data/ludex.db` est créée et remplie avec 35 jeux, 5 guides de départ et un sujet de bienvenue par jeu ;
- une première synchronisation avec Steam démarre, puis se répète toutes les 10 minutes.

Arrêter le serveur avec `Ctrl + C`.

### Configuration (facultative)
Copier `.env.example` en `.env` à la racine pour modifier :

| Variable | Rôle | Défaut |
|---|---|---|
| `PORT` | Port du serveur | `5000` |
| `DATABASE_PATH` | Fichier SQLite (relatif à `backend/`) | `data/ludex.db` |
| `STEAM_SYNC_MINUTES` | Fréquence de synchronisation avec Steam | `10` |
| `DEMO_DATA` | Données de démonstration si Steam est injoignable (`auto` ou `off`) | `auto` |
| `FLASK_DEBUG` | Mode debug de Flask | `0` |

### Vérifier la persistance
1. Choisir un pseudo, puis publier un avis, un guide ou un message, ou ajouter un jeu dans **Gestion des jeux**.
2. Arrêter le serveur (`Ctrl + C`), puis le relancer avec `python app.py`.
3. Recharger la page : tout est toujours là, car c'est enregistré dans `backend/data/ludex.db`. L'historique des joueurs aussi, puisque chaque relevé Steam est stocké.

Pour repartir de zéro, supprimer ce fichier : il est recréé au lancement suivant.

---

## 3. Architecture et explication du code

```
Ludex/
├── assets/                 # Logo (logo.png, logo.svg) + captures d'écran
├── backend/                # Serveur Python (Membre A)
│   ├── app.py              # Application Flask : routes de l'API + service du frontend
│   ├── database.py         # Connexion SQLite, création des tables, données de départ
│   ├── schema.sql          # Structure de la base
│   ├── steam.py            # Synchronisation avec l'API Steam + mode démonstration
│   ├── sensitivity.py      # Conversions de sensibilité entre jeux (valeurs de yaw)
│   ├── seed_data.py        # Jeux suivis, guides de départ
│   └── requirements.txt    # Dépendances (Flask, python-dotenv)
├── frontend/               # Interface web (Membre B)
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── api.js          # Toutes les requêtes vers l'API
│       ├── app.js          # Classement, fiche jeu (guides, avis, forum), gestion
│       └── senslab.js      # Mini-jeu de calibrage de sensibilité
├── .env.example            # Modèle de configuration, sans secret
├── .gitignore
└── README.md
```

### Base de données (SQLite)

| Table | Contenu |
|---|---|
| `games` | Jeux suivis : identifiant Steam (`steam_appid`), nom, genres, studio, année, description |
| `player_snapshots` | Un relevé du nombre de joueurs par jeu et par synchronisation (`source` = `steam` ou `demo`) |
| `reviews` | Avis : auteur, note de 1 à 5, titre, texte |
| `threads` / `posts` | Forum : un sujet par ligne de `threads`, ses messages dans `posts` |
| `guides` | Guides : catégorie (`debuter`, `quetes`, `astuces`, `builds`), titre, contenu |
| `sens_results` | Résultats de la SensLab : pseudo, DPI, cm/360, détail des rounds en JSON |

Toutes les tables liées à un jeu utilisent `ON DELETE CASCADE` : supprimer un jeu supprime aussi ses relevés, avis, sujets et guides. Les relevés de plus de 30 jours sont effacés automatiquement.

### Les données Steam
`steam.py` appelle l'API publique `ISteamUserStats/GetNumberOfCurrentPlayers`, gratuite et sans clé. L'appel se fait pour chaque jeu qui a un identifiant Steam, au démarrage puis toutes les 10 minutes, dans un fil d'exécution en arrière-plan. Les classements et les statistiques sont calculés en SQL à partir de ces relevés : dernier relevé, `MAX` et `AVG` sur 24 h, comparaison avec le relevé d'il y a 24 h.

Steam ne compte que les joueurs connectés à Steam. Les jeux hors Steam (Valorant, Fortnite…) n'ont donc pas de chiffres.

**Si Steam est injoignable**, par exemple dans un réseau filtré, des données de démonstration sont générées. Elles sont marquées `demo` en base, et un bandeau le signale dans l'interface. Elles sont effacées dès qu'une vraie synchronisation réussit.

### La SensLab
- La sensibilité est mesurée en **cm/360** : la distance de souris pour faire un tour complet. C'est la seule mesure qui ne dépend d'aucun jeu.
- Le mini-jeu verrouille le pointeur (`requestPointerLock`, avec les mouvements bruts quand le navigateur le permet). Chaque mouvement de souris tourne la vue de `360 / (cm360 / 2,54 × DPI)` degrés.
- **4 rounds**. À chaque round, deux essais de 7 secondes : une sensibilité haute puis une basse, prises dans l'intervalle en cours. Chaque essai comporte 4,5 s de suivi d'une cible qui fait des allers-retours, puis 2,5 s de micro-ajustements où la cible saute de quelques degrés.
- **Les mesures** :
  - le temps passé sur la cible ;
  - l'**overshoot**, c'est-à-dire le temps passé devant la cible dans son sens de déplacement, ou une cible dépassée après un saut ;
  - l'**undershoot**, c'est-à-dire le temps passé derrière, ou une cible jamais rattrapée ;
  - le temps pour reprendre la cible après chaque saut.
- **La décision** : on élimine le côté le moins bon de l'intervalle. Si la sensibilité haute fait dépasser et que la basse fait traîner, on garde l'entre-deux.
- **La conversion** se fait côté serveur avec les « yaw » de chaque jeu : CS2 et Apex 0,022 ; Valorant 0,07 ; Overwatch 2 0,0066 ; Fortnite 0,005555 par pourcent.

### Communication frontend ↔ backend
Flask sert l'interface sur `http://localhost:5000/`. `frontend/js/api.js` envoie ensuite des requêtes `fetch` en JSON vers `/api/...`.

**Pas de comptes ni de mots de passe.** Le pseudo choisi est mémorisé dans le navigateur, et le serveur vérifie que le pseudo envoyé correspond à l'auteur avant une modification ou une suppression. C'est une protection simple, pas une vraie authentification.

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/health`, `/api/status` | État du serveur et de la synchronisation Steam |
| POST | `/api/sync` | Forcer une synchronisation avec Steam |
| GET | `/api/games` | Classement (joueurs, pic 24 h, variation, courbe, note) |
| GET | `/api/stats` | Total des joueurs, répartition par genre, tendances |
| GET | `/api/games/<id>` · `/api/games/<id>/history?range=24H` | Fiche et historique (`24H`, `7J`, `30J`) |
| POST · PUT · DELETE | `/api/games` · `/api/games/<id>` | CRUD des jeux |
| GET · POST | `/api/games/<id>/reviews` | Avis d'un jeu |
| PUT · DELETE | `/api/reviews/<id>` | Modifier, supprimer un avis (auteur uniquement) |
| GET · POST | `/api/games/<id>/threads` | Sujets du forum, nouveau sujet |
| GET · DELETE | `/api/threads/<id>` | Lire, supprimer un sujet |
| POST | `/api/threads/<id>/posts` | Répondre |
| PUT · DELETE | `/api/posts/<id>` | Modifier, supprimer un message |
| GET · POST | `/api/games/<id>/guides` | Guides d'un jeu, nouveau guide |
| GET · PUT · DELETE | `/api/guides/<id>` | Lire, modifier, supprimer un guide |
| GET | `/api/senslab/convert?cm360=40&dpi=800` | Sensibilité équivalente dans chaque jeu |
| GET | `/api/senslab/current?game=valorant&sens=0.35&dpi=800` | cm/360 actuel d'un joueur |
| GET · POST | `/api/senslab/results` | Historique et enregistrement des calibrages |
| DELETE | `/api/senslab/results/<id>` | Supprimer un calibrage |

---

## 4. Organisation du travail sur GitHub

**Binôme :** Membre A (Back & Data) : _Prénom Nom (@compte)_ · Membre B (Front, Visuel & Doc) : _Prénom Nom (@compte)_

| Rôle | Branche | Fichiers attribués |
|---|---|---|
| Membre A (Back & Data) | `back` | `backend/`, `.env.example` |
| Membre B (Front, Visuel & Doc) | `front` | `frontend/`, `assets/`, `README.md` |

**Contrat d'API :** les routes de la section 3 ont été fixées au démarrage. Le Membre B a codé `api.js` d'après ce contrat pendant que le Membre A développait le backend.

**Issues :**
1. Base de données et données de départ (A)
2. Synchronisation Steam et statistiques (A)
3. API CRUD : jeux, avis, forum, guides (A)
4. Conversions de sensibilité et résultats de la SensLab (A)
5. Logo et interface du classement et des fiches (B)
6. Mini-jeu SensLab (B)
7. README et captures (B)

**Fonctionnement :**
- Chacun a fait des commits réguliers sur sa branche.
- Chaque fonctionnalité terminée a donné lieu à une Pull Request vers `main`, relue par l'autre membre.
- L'issue correspondante était fermée ensuite, avec `Closes #n`.

_Pull Requests : #… (à compléter)_

---

## 5. Retour d'expérience sur l'utilisation de Claude

**Comment nous avons utilisé l'IA :**
- Claude a servi à affiner le concept, à générer le code et à le corriger.
- Nous lui donnions l'arborescence imposée (`/backend`, `/frontend`) et le contrat d'API, et lui demandions d'expliquer chaque fichier.
- Chaque étape a été testée :
  - appels `curl` sur chaque route ;
  - essais dans le navigateur ;
  - redémarrage du serveur pour vérifier la persistance ;
  - test complet de la SensLab.

**Deux exemples de prompts utiles**
1. La description de la SensLab : le problème des convertisseurs basés sur l'eDPI, le mini-jeu avec verrouillage du pointeur, la cible mouvante, l'overshoot et l'undershoot, la dichotomie en 4 rounds et les jeux cibles. Claude en a tiré l'algorithme de `senslab.js` et les conversions de `sensitivity.py`.
2. « Avec l'API Steam, je peux avoir quoi comme données gratuites ? ». La réponse a orienté le projet vers le nombre de joueurs connectés, disponible sans clé.

**Erreurs ou difficultés générées par Claude, et corrigées**
- **Steam injoignable depuis l'environnement de développement.** Sans plan B, l'application serait restée vide. Nous avons ajouté un mode « données de démonstration », signalé dans l'interface et effacé dès que Steam répond.
- **Conflit de nom CSS.** La classe `.top`, utilisée pour colorer les trois premiers du classement, était déjà celle de l'en-tête. Les rangs 1 à 3 s'affichaient dans des rectangles noirs. Renommée en `.podium`.
- **Police manquante.** Un style `font-family: Sora` écrit sans police de secours affichait les noms de jeux en police à empattements quand Sora ne se chargeait pas. Une police de secours a été ajoutée.
- **Égalités dans la dichotomie de la SensLab.** Avec deux scores égaux, l'algorithme gardait toujours la sensibilité haute. Les égalités sont maintenant départagées par la tendance (dépassement ou retard).

_À compléter : ce que vous avez vérifié ou corrigé vous-mêmes pendant la séance._
