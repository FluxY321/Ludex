"""Données insérées au premier lancement (base vide) : les jeux suivis et quelques guides.

weight : popularité relative approximative, utilisée UNIQUEMENT pour générer des données
de démonstration quand Steam est injoignable. Les vrais chiffres viennent de Steam.
Aucun avis n'est pré-rempli : les avis doivent venir de vrais joueurs.
"""

# (steam_appid, nom, genres, studio, année, description, weight)
GAMES = [
    (730, "Counter-Strike 2", "FPS,Tactique,Compétitif", "Valve", 2023, "Le FPS tactique en 5 contre 5 : une équipe pose la bombe, l'autre la désamorce.", 90),
    (570, "Dota 2", "MOBA,Stratégie,Compétitif", "Valve", 2013, "Deux équipes de cinq héros s'affrontent pour détruire l'Ancien adverse.", 60),
    (578080, "PUBG: BATTLEGROUNDS", "Battle royale,FPS", "KRAFTON", 2017, "100 joueurs largués sur une île, un seul survivant.", 40),
    (1172470, "Apex Legends", "Battle royale,FPS,Héros", "Respawn", 2020, "Battle royale par escouades avec des légendes aux capacités uniques.", 20),
    (252490, "Rust", "Survie,Multijoueur,Craft", "Facepunch", 2018, "Survivre, construire et défendre sa base face aux autres joueurs.", 15),
    (271590, "Grand Theft Auto V", "Action,Monde ouvert", "Rockstar", 2015, "Trois criminels à Los Santos et le mode en ligne GTA Online.", 12),
    (1086940, "Baldur's Gate 3", "RPG,Tour par tour,Fantasy", "Larian", 2023, "Le RPG adapté de Donjons & Dragons, en solo ou en coop.", 7),
    (1245620, "Elden Ring", "Action-RPG,Monde ouvert,Soulslike", "FromSoftware", 2022, "Un monde ouvert exigeant à explorer dans l'Entre-terre.", 6),
    (1091500, "Cyberpunk 2077", "RPG,Monde ouvert,Science-fiction", "CD PROJEKT RED", 2020, "Mercenaire dans la mégalopole de Night City.", 4),
    (413150, "Stardew Valley", "Simulation,Ferme,Coop", "ConcernedApe", 2016, "Reprendre la ferme de son grand-père et s'installer à Pelican Town.", 5),
    (105600, "Terraria", "Bac à sable,Aventure,Craft", "Re-Logic", 2011, "Creuser, construire et affronter des boss dans un monde en 2D.", 4),
    (440, "Team Fortress 2", "FPS,Classes,Compétitif", "Valve", 2007, "Le FPS par classes en équipes rouge et bleue.", 5),
    (2767030, "Marvel Rivals", "Hero shooter,Compétitif", "NetEase Games", 2024, "Hero shooter en 6 contre 6 avec les super-héros Marvel.", 14),
    (553850, "HELLDIVERS 2", "Coop,TPS,Science-fiction", "Arrowhead", 2024, "Jusqu'à quatre soldats pour défendre la Super-Terre.", 5),
    (1085660, "Destiny 2", "FPS,MMO,Science-fiction", "Bungie", 2019, "Un FPS en ligne avec raids, quêtes et équipement à farmer.", 3),
    (236390, "War Thunder", "Simulation,Véhicules,Multijoueur", "Gaijin", 2013, "Batailles d'avions, de chars et de navires.", 7),
    (230410, "Warframe", "Action,Coop,Science-fiction", "Digital Extremes", 2013, "Ninjas de l'espace en coop, gratuit.", 5),
    (2694490, "Path of Exile 2", "Action-RPG,Hack'n'slash", "Grinding Gear Games", 2024, "Le hack'n'slash aux possibilités de builds immenses.", 6),
    (2246340, "Monster Hunter Wilds", "Action,Coop,Chasse", "Capcom", 2025, "Traquer et chasser des monstres géants, seul ou à quatre.", 5),
    (1203220, "NARAKA: BLADEPOINT", "Battle royale,Combat", "24 Entertainment", 2021, "Battle royale au corps à corps inspiré des arts martiaux.", 6),
    (2357570, "Overwatch 2", "Hero shooter,FPS,Compétitif", "Blizzard", 2022, "Hero shooter en équipes avec des rôles tank, dégâts et soutien.", 4),
    (1174180, "Red Dead Redemption 2", "Action,Monde ouvert,Western", "Rockstar", 2019, "La fin de l'ère des hors-la-loi dans l'Ouest américain.", 3),
    (292030, "The Witcher 3: Wild Hunt", "RPG,Monde ouvert,Fantasy", "CD PROJEKT RED", 2015, "Geralt de Riv à la recherche de Ciri.", 2),
    (367520, "Hollow Knight", "Metroidvania,Plateforme", "Team Cherry", 2017, "Explorer le royaume souterrain d'Hallownest.", 1),
    (1145350, "Hades II", "Roguelike,Action", "Supergiant Games", 2025, "Mélinoé affronte le Titan du Temps.", 1.5),
    (1623730, "Palworld", "Survie,Craft,Créatures", "Pocketpair", 2024, "Capturer des créatures et bâtir sa base.", 3),
    (526870, "Satisfactory", "Simulation,Usine,Coop", "Coffee Stain", 2024, "Construire des usines géantes sur une planète extraterrestre.", 2),
    (289070, "Sid Meier's Civilization VI", "Stratégie,Tour par tour", "Firaxis", 2016, "Bâtir un empire qui traverse les époques.", 3),
    (359550, "Rainbow Six Siege", "FPS,Tactique,Compétitif", "Ubisoft", 2015, "Assaut et défense tactiques avec destruction du décor.", 6),
    (892970, "Valheim", "Survie,Coop,Viking", "Iron Gate", 2021, "Survie viking en coop dans un purgatoire nordique.", 1.5),
    (1172620, "Sea of Thieves", "Aventure,Coop,Pirates", "Rare", 2020, "Pirates en équipage sur une mer partagée.", 2),
    (381210, "Dead by Daylight", "Horreur,Asymétrique,Multijoueur", "Behaviour", 2016, "Un tueur contre quatre survivants.", 3),
    (1938090, "Call of Duty", "FPS,Compétitif,Battle royale", "Activision", 2022, "Le lanceur Call of Duty : multijoueur et Warzone.", 6),
    (252950, "Rocket League", "Sport,Course,Compétitif", "Psyonix", 2015, "Du football avec des voitures propulsées.", 2),
    (2073850, "THE FINALS", "FPS,Compétitif,Destruction", "Embark Studios", 2023, "Jeu de tir en arène avec décor destructible.", 1.5),
]

# Guides de départ : conseils généraux et vérifiables, rédigés par l'équipe Ludex.
GUIDES = [
    ("Counter-Strike 2", "debuter", "Bien débuter : économie, placement du viseur et contre-strafe", """## L'économie de l'équipe
Chaque manche rapporte de l'argent, même perdue. On achète ensemble : soit toute l'équipe s'équipe (achat complet), soit tout le monde économise (eco) pour s'équiper à la manche suivante. Un achat isolé laisse souvent l'équipe sans moyens la manche d'après.

## Le placement du viseur
Garde ton viseur à hauteur de tête et vers les angles où un ennemi peut apparaître. Tu n'auras presque plus besoin de déplacer la souris au moment de tirer.

## Le contre-strafe
Les armes sont imprécises en mouvement. Pour t'arrêter net, appuie brièvement sur la touche opposée à ta direction (D si tu allais à gauche) juste avant de tirer.

## Les grenades
Apprends trois ou quatre fumigènes utiles sur une seule carte avant d'en apprendre d'autres. Un bon fumigène vaut souvent mieux qu'un bon tir.

## Régler sa sensibilité
La plupart des joueurs compétitifs jouent avec une sensibilité assez basse. Utilise l'onglet SensLab pour trouver la tienne.""" ),
    ("Elden Ring", "debuter", "Premiers pas dans l'Entre-terre", """## Les sites de grâce
Les sites de grâce servent de points de sauvegarde. S'y reposer remplit tes fioles et ta vie, mais fait réapparaître la plupart des ennemis. On peut s'y téléporter depuis la carte.

## Les runes
Les runes servent à monter de niveau et à acheter. Si tu meurs, tu les laisses sur place : retourne les chercher sans mourir à nouveau, sinon elles sont perdues.

## Torrent, ta monture
Après quelques sites de grâce visités au début de l'aventure, Melina te propose de monter de niveau et te confie Torrent. Il permet d'explorer bien plus vite et de faire des doubles sauts.

## Explorer avant de forcer
Si un boss te bloque, va explorer ailleurs : de nouvelles armes, des cendres d'esprit et quelques niveaux changent tout. C'est l'un des principes du jeu.

## Les cendres d'esprit
Les cendres invoquent des alliés pendant les combats de boss. Elles rendent beaucoup de combats plus abordables, n'hésite pas à t'en servir.""" ),
    ("Baldur's Gate 3", "debuter", "Les bases du combat au tour par tour", """## Action, action bonus et mouvement
À chaque tour, un personnage dispose d'une action, d'une action bonus et d'une réserve de mouvement. Pense à utiliser l'action bonus : boire une potion, sauter ou pousser se font souvent avec elle.

## La hauteur et la position
Attaquer depuis une position en hauteur donne un avantage, alors que tirer depuis le bas pénalise. Place tes archers et tes lanceurs de sorts en hauteur dès que possible.

## Le repos
Un repos court restaure une partie de la vie et certaines capacités. Un repos long au campement restaure tout, y compris les emplacements de sorts, et fait avancer certaines discussions avec tes compagnons.

## Les dialogues comptent
Les jets de dés en dialogue peuvent éviter un combat ou ouvrir une nouvelle piste. Tes compagnons réagissent à tes choix : leur approbation change la suite.

## Sauvegarder souvent
Le jeu propose des choix lourds de conséquences. Une sauvegarde manuelle avant chaque décision importante évite les mauvaises surprises.""" ),
    ("Stardew Valley", "quetes", "Ton premier printemps : les objectifs à viser", """## Jour 1
Commence par planter les graines de panais que tu reçois en arrivant et arrose-les chaque jour. Défriche petit à petit autour de la maison, sans vider ta barre d'énergie.

## Gagner ses premières pièces
Vends les récoltes en les plaçant dans le coffre d'expédition près de la maison : il est vidé chaque nuit. Le magasin de Pierre vend d'autres graines de saison.

## Le centre communautaire
Le vieux bâtiment près de la place cache des « paquets » à compléter avec des objets de chaque saison. Les terminer débloque des améliorations pour toute la vallée.

## La pêche et la mine
Willy, au bord de la plage, te confie une canne à pêche. La mine au nord de la ville s'ouvre au bout de quelques jours : elle fournit minerais et pierres précieuses.

## Ne pas tout faire en même temps
Le jeu n'a pas de date limite stricte pour la plupart des objectifs. Concentre-toi sur deux ou trois choses par saison.""" ),
    ("Terraria", "debuter", "Survivre à tes premières nuits", """## Une maison avant la nuit
Coupe du bois et construis une petite maison avec un mur de fond, une porte, une table, une chaise et une source de lumière. La nuit, les monstres sont plus nombreux.

## Le Guide
Le premier personnage non joueur, le Guide, te dit ce que tu peux fabriquer avec les objets en ta possession. Montre-lui un objet pour voir ses recettes.

## L'établi et le fourneau
L'établi permet de fabriquer la plupart des objets de base. Le fourneau transforme les minerais en lingots pour de meilleures armes et armures.

## Creuser avec prudence
Pose des torches en descendant pour retrouver ton chemin et voir les dangers. Garde des plateformes ou une corde pour remonter.

## Les premiers boss
Chaque boss vaincu débloque de nouveaux objets et fait avancer le monde. Prépare une arène dégagée avant d'en invoquer un.""" ),
]

WELCOME = ("Bienvenue sur le forum de {name}", "Ce sujet sert à se présenter et à poser les premières questions sur {name}. Restez courtois, et pensez à regarder les guides avant de demander de l'aide !")
