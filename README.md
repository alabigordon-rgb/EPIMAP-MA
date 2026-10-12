# m2covid — simulation scientifique multi-échelle

[![CI](https://github.com/alabigordon-rgb/EPIMAP-MA/actions/workflows/ci.yml/badge.svg)](https://github.com/alabigordon-rgb/EPIMAP-MA/actions/workflows/ci.yml)

Simulateur SEIR structuré par âge pour le Maroc, avec calcul national,
réseau multi-contextes, matrices de contacts par dynamique de foule, force
d'infection et dynamique virale intra-hôte. Chaque modèle a sa page : son
infographie (objectif, entrées, modèle, sorties), puis ses paramètres.
Le moteur régional est présent mais reste désactivé dans l'application. L'interface est une application React ; le calcul scientifique reste
isolé derrière une API FastAPI, et n'est jamais importé par l'interface.

L’accueil présente quatre axes de recherche, dont la transmission aérienne
signalée « À venir ». Le catalogue `/modeles` et les fiches `/modeles/:option`
sont publics ; configurer et lancer une simulation exige toujours un compte.
Le bouton « Demander un accès » conserve le circuit de validation par un
administrateur. Le nom public est **m2covid** ; les variables `EPIMAP_*`, les
clés de session et les chemins de stockage existants restent compatibles.

## Architecture

```text
Navigateur
   │
   ▼
Interface React  —  servie à la racine
   │ JSON
   ▼
FastAPI — /api/v1/...
   │ dépose en file (pool de threads, même processus)
   ▼
Tâche de calcul
   │
   ▼
app/services/  model_adapter · contacts_adapter · viral_adapter · indicators
   │
   ▼
model/  seir16_morocco (national) · seir_regional (12 régions) · viral_dynamics
```

Cette séparation est intentionnelle : les autres membres de l'équipe peuvent ajouter **PINN** ou **Alertes terrain** sans modifier le moteur de simulation, en dépendant de contrats API plutôt que du code du modèle.

## Démarrage avec Docker

Tout la pile — base PostgreSQL, API et interface React construite — en une
commande. Docker Desktop n'est pas nécessaire : Docker Engine et le plugin
Compose suffisent.

```bash
cp .env.example .env
python -c "import secrets; print('EPIMAP_SECRET_KEY=' + secrets.token_urlsafe(48))" >> .env
python -c "import secrets; print('POSTGRES_PASSWORD=' + secrets.token_urlsafe(24))" >> .env
docker compose up --build
```

L'application est alors sur `http://localhost:8000`, la documentation de
l'API sur `http://localhost:8000/docs`.

Les deux variables sont exigées, sans valeur par défaut : la pile refuse de
démarrer plutôt que de tourner sur une clef que tout le monde connaît. Les
comptes et les simulations vivent dans le volume `donnees` et survivent à
`docker compose down` ; `down -v` les efface.

## Démarrage sans Docker

Pour le site Node.js Infomaniak `m2covid.centrale-casablanca.net`, suivre le
[guide de déploiement dédié](deploy/infomaniak/README.md) : il fournit Python
3.13 sans droits root, le relais Node, SQLite et une archive de transfert.
Le Python 3.4 du SSH Apache ne suffit pas ; utiliser l'environnement du site
Node.js indiqué dans le Manager.

```bash
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
export EPIMAP_SECRET_KEY=$(python -c "import secrets; print(secrets.token_urlsafe(48))")
.venv/bin/python -m uvicorn app.main:app --reload
```

Sans `EPIMAP_DB_URL`, les données vont dans `data/epimap.db` (SQLite) : rien
à installer. Le schéma est monté par les migrations au démarrage. Sur Windows / PowerShell, utiliser `.\.venv\Scripts\python.exe`
plutôt que d'activer l'environnement, ce qui évite les problèmes de politique
d'exécution.

Pour travailler sur l'interface, un second terminal :

```bash
cd frontend && npm install && npm run dev
```

L'interface est alors sur `http://localhost:5173`, à la racine — la même
adresse relative que là où FastAPI la sert une fois construite.

Les appels `/api` sont relayés vers le backend, que celui-ci tourne en local
ou dans le conteneur : le proxy lit `EPIMAP_PORT` du même `.env` que
`docker-compose`, il n'y a donc pas deux ports à tenir d'accord. Pour viser
ailleurs ponctuellement :

```bash
EPIMAP_API=http://127.0.0.1:8090 npm run dev
```

**Deux façons de voir l'interface, à ne pas confondre.** L'image Docker
contient déjà le frontend construit, servi sur `http://localhost:8000` : c'est
ce que verra un utilisateur, et il ne bouge qu'après un
`docker compose up --build`. `npm run dev` sert la version rechargée à chaud
sur `http://localhost:5173`, en s'appuyant sur la même API. Lancer le serveur
de développement n'est utile que pour travailler sur l'interface.

### Qui répond à quoi

| Adresse | Sert |
| --- | --- |
| `/` et toute route inconnue | l'interface React |
| `/api/v1/…`, `/health`, `/live`, `/docs` | l'API |
| `/assets/…` | les fichiers du build React |

Les adresses réservées sont exclues explicitement du repli : sans cela,
`/api/v1/inexistant` répondrait `200 text/html` au lieu d'un `404` JSON, et un
client croirait l'endpoint présent.

## Migrations de schéma

Le schéma de la base est décrit par des migrations Alembic, dans `migrations/`.
L'application les applique au démarrage, avant d'accepter la première requête ;
il n'y a donc rien à lancer à la main en usage normal.

Un `create_all` ne suffisait pas : il crée les tables absentes et **ignore
silencieusement** toute colonne ajoutée depuis. Le jour où un modèle change,
l'erreur ne sort qu'à l'exécution, sur une base qui contient déjà des données.

### Faire évoluer le schéma

Après avoir modifié un modèle :

```bash
.venv/bin/alembic revision --autogenerate -m "ce qui change"
```

Relire le fichier produit — l'autogénération propose, elle ne décide pas — puis
redémarrer l'application, qui l'appliquera.

Deux tests veillent sur l'ensemble : l'un vérifie qu'aucune dérive ne subsiste
entre les modèles et la base, l'autre que le schéma vient bien des migrations.
Une colonne ajoutée sans migration fait échouer la suite, pas la production.

SQLite ne sait pas modifier une colonne existante ; le mode « batch » est activé
pour lui, ce qui recrée la table et recopie les données. Sans cela, une migration
passerait en PostgreSQL et échouerait en développement.

### Reprendre une base antérieure aux migrations

Une base créée avant Alembic porte déjà les tables mais pas le marqueur de
version : la première migration essaie de les recréer et échoue. Il faut lui dire
qu'elle est déjà à jour, une seule fois :

```bash
docker compose run --rm --entrypoint alembic api stamp head
```

Sans Docker : `.venv/bin/alembic stamp head`. Aucune donnée n'est touchée —
la commande n'écrit que le numéro de version.

## File de tâches

Les simulations ne sont pas calculées dans la requête HTTP. Elles sont déposées
dans une file et exécutées dans un pool de threads du **même processus** que
l'API — ni Redis, ni worker séparé.

```text
Navigateur ──POST /simulate──▶ API ──▶ pool de threads
     │                          │              │
     │◀────202 {job_id}─────────┘              │ calcule
     │                                         │
     ├──GET /jobs/{id}──▶ « en attente, 2e position »
     ├──GET /jobs/{id}──▶ « en cours »         │ écrit en base
     └──GET /jobs/{id}──▶ « terminée, simulation #42 » ◀──┘
```

### Pourquoi une file

À l'échelle régionale, selon le solveur et l'horizon, un calcul prend de 0,3 à
22 secondes. Le problème n'est pas tant la durée que ce qu'elle consomme : une
requête synchrone occupe un cœur, et plusieurs simultanées ralentissent tout le
reste — connexion, tableau de bord, chargement des pages. `EPIMAP_WORKERS`
plafonne le CPU que les simulations peuvent prendre.

### Pourquoi en mémoire, et ce que ça coûte

Le projet est passé de RQ + Redis à une file en mémoire pour une raison
d'exploitation : la pile doit pouvoir se déployer là où tourne Python, sans
service annexe à installer ni à surveiller. Ce que ce choix coûte, et qu'il faut
savoir avant de le reprendre :

- **les tâches ne survivent pas au processus.** Un redémarrage perd ce qui
  attendait ou calculait ; l'interface reçoit un 404 et affiche un échec. Les
  simulations déjà enregistrées ne sont pas concernées, elles sont en base.
- **une seule instance d'API.** Deux processus auraient deux registres
  distincts, et un sondage tombant sur le mauvais ne trouverait pas sa tâche.
  D'où `uvicorn` sans `--workers` dans le `Dockerfile`, et `replicas: 1`.
- **pas de délai maximum.** On ne peut pas tuer un thread Python : un calcul
  parti en vrille occupe sa place jusqu'à la fin du processus. RQ le tuait au
  bout de cinq minutes. À reprendre avec un pool de *processus* si le cas se
  présente.

Pour encaisser plusieurs instances d'API, il faudrait ressortir la file du
processus — Redis, ou une table de la base. Le contrat HTTP (`202 {job_id}`
puis sondage) ne changerait pas.

### Ce que la tâche reçoit, et ce qu'elle rend

Elle reçoit **un dictionnaire et un identifiant de compte**, jamais un objet
vivant : elle ouvre sa propre session de base de données et la referme. Cette
discipline vient de l'époque du worker séparé ; elle est gardée parce qu'elle
garantit qu'aucune tâche ne s'appuie sur l'état de la requête qui l'a déposée.

Elle rend **l'identifiant de la simulation enregistrée**, pas le résultat :
celui-ci pèse de 70 à 250 ko, il est déjà en base, et le garder aussi dans le
registre le stockerait deux fois avec le risque que les deux copies divergent.
L'interface va le lire sur `/api/v1/simulations/{id}`.

### Échec attendu contre panne

Un refus du modèle — des paramètres qu'il n'accepte pas — est un **résultat**,
pas une panne : la tâche le renvoie avec sa raison, que l'utilisateur peut lire
et corriger. Une exception imprévue fait échouer la tâche, et l'interface reçoit
un message générique : une trace d'exécution n'aide pas l'utilisateur et
renseigne qui ne devrait pas l'être.

Ce qui peut être refusé avant la mise en file l'est avant : faire attendre
quelqu'un dans la file pour lui apprendre ensuite que ses paramètres sont
invalides serait une mauvaise façon de dire non.

### Endpoints

```http
POST /api/v1/national/simulate   → 202 {job_id, status, position}
POST /api/v1/regional/simulate   → 202 {job_id, status, position}
GET  /api/v1/jobs/{job_id}       → {status, position?, simulation_id?, error?}
```

Un identifiant de tâche est un UUID, donc difficile à deviner — mais « difficile
à deviner » n'est pas un contrôle d'accès. Le propriétaire est inscrit au dépôt
et vérifié au suivi ; une tâche qui n'est pas la vôtre répond 404, jamais 403.

### Combien de calculs en parallèle

`EPIMAP_WORKERS` dans `.env`, deux par défaut. C'est **le seul réglage qui
décide combien de CPU les simulations peuvent prendre**.

Ce nombre est **fixe, et c'est voulu** : un pool qui grossirait avec la demande
déferait précisément ce qu'on est venu chercher — dix tâches en attente
donneraient dix calculs simultanés, et la contention que la file devait
empêcher. La mise à l'échelle automatique a du sens quand on peut ajouter des
*machines*, pas quand on se partage la seule qu'on ait.

Le bon nombre se règle sur les cœurs, pas sur la longueur de la file : une
simulation utilise exactement un cœur — SuperLU est mono-thread — et il en faut
un ou deux de libres pour l'API et la base.

Mesuré **à l'époque des workers RQ** sur huit cœurs, six simulations régionales
de ~2,3 s, de bout en bout (sondage compris, donc ce qu'un utilisateur ressent) :

| workers | durée | accélération |
| --- | --- | --- |
| 1 | 37,1 s | 1,0× |
| 2 | 19,2 s | 1,9× |
| 4 | 13,6 s | 2,7× |
| 6 | 9,9 s | 3,7× |

Le rendement décroît : passé quatre, les calculs se disputent les cœurs avec le
reste de la pile. Ces chiffres portent sur des *processus* ; avec des threads,
la part du calcul qui tient le GIL ne se parallélise pas, et l'accélération
réelle est nécessairement moindre. Non remesuré.

### Exploitation

```bash
docker compose logs -f api    # dépôts, exécutions et échecs
```

`/health` répond **200** si la base répond, **503** sinon : la file vivant dans
ce processus, si l'API répond, elle existe. `/live` vérifie seulement que le
processus répond.

Les limites par défaut sont 100 tâches actives globalement, 3 par compte et
20 dépôts par heure et par compte, vérifiées sous un verrou au moment du dépôt.
Les variables `EPIMAP_MAX_ACTIVE_JOBS`, `EPIMAP_MAX_ACCOUNT_JOBS` et
`EPIMAP_SUBMISSIONS_PER_HOUR` les configurent. L'état d'une tâche terminée reste
lisible 900 secondes (`EPIMAP_RESULT_TTL_SECONDS`) ; le résultat persisté en base
reste accessible indéfiniment par `/api/v1/simulations/{id}`.

Les sorties sont plafonnées à 20 000 points au national et 5 000 pour le réseau
et le régional. Une requête dépassant ce budget reçoit une erreur 422 avant dépôt.

Docker et la CI installent les versions figées de `requirements.lock` et
`requirements-dev.lock`, validées sur CPython 3.13 Linux. Les fichiers `.txt`
conservent les plages de versions pour les autres environnements.

### En test

La suite éprouve la chaîne entière — dépôt, quotas, exécution, enregistrement,
suivi — avec une file en mode **synchrone** : le dépôt exécute la tâche sur
place, sans thread en vol, donc de façon déterministe. Le code de production
n'en sait rien, il reçoit sa file par injection de dépendance.

## Historique des simulations

Chaque exécution réussie est conservée côté serveur, rattachée au compte qui
l'a lancée.

```http
GET    /api/v1/simulations/page?limit=20&cursor=… → items et next_cursor
GET    /api/v1/simulations?limit=20    → ancienne liste, sans les payloads
GET    /api/v1/simulations/{id}        → une exécution complète
DELETE /api/v1/simulations/{id}        → la retire définitivement
```

La liste et le détail sont deux appels distincts : un résultat pèse une
soixantaine de kilo-octets, et dessiner six lignes d'historique n'a pas à en
coûter six.

Le résultat est stocké tel qu'il a été calculé, et non recalculé à la demande.
Le modèle, ses données et ses valeurs par défaut évolueront ; une exécution
rouverte doit rester celle qui a été vue, sans quoi l'historique se réécrirait
tout seul.

Un identifiant inconnu et celui d'un autre compte donnent la même réponse —
404, jamais 403 : distinguer les deux reviendrait à dire quelles simulations
existent.

## Ce que fait la version 0.2

### Entrées exposées

- jeu de matrices de contacts : Normal, 0,45 m, 1,22 m, 2,00 m, POLYMOD ;
- contexte social réellement utilisé par la simulation : tous, ménages, écoles, travail, etc. selon le jeu ;
- horizon et pas de sortie ;
- β, γE et γI ;
- E₀, I₀, R₀ en mode global ou par chacune des 16 classes d'âge ;
- solveur numérique : BDF, RK45, Radau ou LSODA.

`S₀` reste calculé par le modèle comme `Nᵢ - E₀ - I₀ - R₀`. L'interface et l'API vérifient que les conditions initiales ne dépassent pas la population de chaque classe.

### Sorties affichées

- courbes nationales S(t), E(t), I(t), R(t) ;
- pic infectieux et jour du pic ;
- incidence simulée sur les 7 derniers jours / 100 000 ;
- incidence cumulée ;
- taux d'attaque national ;
- taux d'attaque pondéré 65–79 ans ;
- risque par âge ;
- matrice de contacts 16 × 16 ;
- retrait mortalité cumulé dérivé ;
- R effectif dérivé (initial, final, maximum) ;
- erreur de bilan de masse du solveur ;
- export JSON du résultat depuis le navigateur.

### Limites rendues explicites

Le package scientifique fourni ne contient pas :

- de données/ géométrie des 12 régions ;
- de pression hospitalière ;
- de données de surveillance observées ;
- de compartiment D explicite.

La page n'invente donc aucun de ces résultats. Des emplacements d'intégration sont laissés pour les modules de l'équipe.

## Interprétation du contexte social

Le champ `context` est maintenant une **vraie entrée de simulation** :

- `all` agrège les contextes disponibles et reproduit le scénario statique du package ;
- `school`, `work`, `home`, etc. isolent un seul environnement de contacts.

Un contexte isolé est un scénario exploratoire et ne doit pas être présenté comme la situation sociale complète.

Le sélecteur situé au-dessus de la heatmap reste indépendant après la simulation : il permet d'explorer visuellement les matrices sans relancer le modèle.

## Contrat API v0.2

### Santé

```http
GET /health
```

### Métadonnées du modèle

```http
GET /api/v1/model/metadata
```

Contient notamment les 16 classes d'âge, populations, jeux de contacts, contextes disponibles, solveurs, valeurs par défaut et capacités de la plateforme.

### Matrice de contacts

```http
GET /api/v1/contacts?contact_set=normal&context=school
```

### Simulation nationale

```http
POST /api/v1/national/simulate
Content-Type: application/json
Authorization: Bearer <jeton>
```

Seul endpoint exigeant un compte (voir « Comptes et authentification »).
`GET /model/metadata` et `GET /contacts` restent publics : ce sont des données
de référence, lues par la page d'accueil publique de l'interface React.

Exemple :

```json
{
  "t_end": 180,
  "output_step_days": 1,
  "beta": 0.0962,
  "gammaE": 0.07142857142857142,
  "gammaI": 0.000619,
  "initial_exposed_per_age": 0,
  "initial_infectious_per_age": 1,
  "initial_recovered_per_age": 0,
  "contact_set": "normal",
  "context": "all",
  "solver": "BDF"
}
```

Une valeur initiale scalaire signifie « même valeur dans chacune des 16 classes ». Un tableau doit contenir exactement 16 valeurs.

## Comptes et authentification

Les comptes vivent dans leur propre paquet, `app/auth/`, indépendant du moteur
scientifique : la simulation ignore tout des utilisateurs, et ce paquet ignore
tout d'épidémiologie.

| Brique | Choix |
| --- | --- |
| Empreinte du mot de passe | Argon2id (`argon2-cffi`, paramètres RFC 9106) |
| Jeton de session | JWT signé HS256 (`PyJWT`), 12 h par défaut |
| Stockage | SQLite via SQLAlchemy — un fichier, `data/epimap.db` |

Le mot de passe n'est jamais conservé en clair en base ni dans les journaux.
Lors de la création ou de la réinitialisation, le nouveau mot de passe est
retourné une seule fois à l'administrateur (réponse `Cache-Control: no-store`). `POST /api/v1/auth/login` renvoie le même
message qu'une adresse soit inconnue ou le mot de passe faux, et prend le même
temps dans les deux cas : autrement, l'endpoint dirait qui est inscrit.

### Demandes d'accès et administration

La page publique propose **Demander un accès** (`/demander-acces`) et
**Connexion** (`/connexion`). Une demande contient le nom, le prénom et
l'adresse e-mail ; elle ne crée pas de compte. L'ancienne inscription libre
`POST /api/v1/auth/signup` est fermée (403).

Les administrateurs consultent les demandes sur `/admin`, créent un compte
utilisateur avec un mot de passe aléatoire, puis ouvrent leur application de
messagerie avec un lien `mailto:` prérempli. Aucun service d'envoi n'est utilisé
et l'application ne considère pas le message comme envoyé au simple clic.
Le bouton de copie fournit une alternative si aucune messagerie n'est configurée.
Les identifiants ne sont gardés qu'en mémoire dans la page admin. Après fermeture,
l'administrateur doit confirmer la génération d'un nouveau mot de passe pour
préparer un nouveau message ; cela remplace le mot de passe précédent.

Dans l’onglet **Demandes d’accès**, **Refuser et supprimer la demande** efface une
demande encore en attente, après confirmation. Aucun compte n’est créé et aucun
e-mail n’est envoyé. La personne peut déposer une nouvelle demande ultérieurement.
Les demandes ayant déjà donné lieu à un compte se gèrent dans l’onglet **Comptes**.

L’onglet **Comptes** liste tous les utilisateurs, y compris les comptes antérieurs
au système de demandes. **Désactiver** révoque les sessions et bloque la connexion
tout en conservant les simulations. **Réactiver** permet une nouvelle connexion
avec le même mot de passe ; les anciens jetons restent invalides.
**Supprimer le compte** efface définitivement le compte, ses simulations et sa
demande associée, après confirmation explicite. Les comptes administrateurs sont
protégés de ces actions, côté serveur également.

Les routes correspondantes sont `GET /api/v1/admin/users`,
`PATCH /api/v1/admin/users/{id}/status` (corps `{"is_active": false}` ou `true`),
`DELETE /api/v1/admin/users/{id}` et `DELETE /api/v1/admin/access-requests/{id}`.
La migration `c7d291a64e80` laisse les comptes existants actifs et rend les
identifiants SQLite non réutilisables : supprimer puis recréer un compte ne peut
pas rendre ses anciens jetons valides pour le nouveau compte.

Dans **Mon compte** (`/compte`), un administrateur peut modifier son nom, son
adresse e-mail de connexion et, facultativement, son mot de passe (12 caractères
minimum). Le mot de passe actuel est requis pour confirmer. L’adresse doit rester
unique. La session courante est renouvelée et les autres sessions sont révoquées ;
les droits et les simulations restent rattachés au même compte.
La page `/admin` et le menu du profil donnent accès à ce formulaire.

Le rôle `admin` est contrôlé en base sur chaque appel API, indépendamment du rôle
affiché dans le navigateur. Les comptes existants restent des utilisateurs et
conservent leurs simulations et leur mot de passe après migration.

Pour créer le premier administrateur ou promouvoir un compte existant, depuis
un environnement connecté à la bonne base :

```sh
python -m tools.admin_account --email administrateur@exemple.ma --name "Administrateur"
```

Cette commande affiche le mot de passe uniquement pour un nouveau compte.
Conserver sa sortie de manière confidentielle. Une promotion ne change pas le
mot de passe existant. Il n'existe pas de route publique pour attribuer ce rôle.

### Plafond des tentatives

Argon2id rend chaque essai coûteux, ce qui ralentit une attaque par force brute
sans la borner : avec assez de temps, un attaquant essaie autant de mots de
passe qu'il veut. Deux compteurs posent la borne, sur une fenêtre glissante —
un compteur remis à zéro périodiquement laisserait passer deux fois le plafond
à cheval sur la remise à zéro.

| Compteur | Défaut | Contre |
| --- | --- | --- |
| Connexions par adresse | 20 / 5 min | beaucoup de comptes depuis un poste |
| Connexions par compte | 8 / 15 min | un compte depuis beaucoup d'adresses |
| Modifications d’identifiants par compte | 8 / 15 min | les essais du mot de passe actuel |
| Demandes d’accès par adresse | 5 / heure | les demandes en masse |

Au-delà, l'API répond `429` avec un en-tête `Retry-After`. Une connexion
réussie efface le compteur du compte : retrouver son mot de passe au quatrième
essai ne pénalise pas. Les seuils se règlent par variables d'environnement
(voir `.env.example`).

Le comptage est en mémoire du processus, ce qui suffit à un déploiement à un
conteneur. Avec plusieurs répliques, chacune compterait de son côté et le
plafond réel serait multiplié par leur nombre ; il faudrait alors un compteur
partagé.

Derrière un reverse proxy, lancer uvicorn avec `--proxy-headers` et
`--forwarded-allow-ips` : sans cela toutes les requêtes portent l'adresse du
proxy et se partagent un seul compteur. L'en-tête `X-Forwarded-For` n'est pas
interprété par l'application — n'importe qui peut le poser, et le faire varier
contournerait le plafond.

### Endpoints

```http
POST /api/v1/auth/signup                              → 403 (inscription publique fermée)
POST /api/v1/auth/login     { email, password }        → 200 { access_token, expires_in, account }
GET  /api/v1/auth/me        Authorization: Bearer …    → 200 { id, name, email, role }
PATCH /api/v1/auth/me       { name, email, current_password, new_password? }
                           Authorization: Bearer …    → 200 { access_token, expires_in, account } (admin)
```

Il n'y a pas de route de déconnexion : un JWT est autoporteur, se déconnecter
revient à jeter le jeton côté navigateur. Chaque compte porte une version de
session (`token_version`), vérifiée sur chaque appel authentifié. Modifier ses
identifiants ou réinitialiser un mot de passe augmente cette version et invalide
les anciens jetons. La migration initialise les comptes existants à zéro :
leurs sessions restent valables jusqu’à une modification ou leur expiration.

Les pages, cartes, menus et accordéons partagent des transitions courtes. Les
animations d’entrée au défilement utilisent les API natives du navigateur, sans
dépendance supplémentaire. La préférence `prefers-reduced-motion` est respectée,
y compris pour les animations JavaScript et les ancres de navigation.

### Configuration

Copier `.env.example` et renseigner au minimum la clef de signature :

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
export EPIMAP_SECRET_KEY=...
```

Aucune clef par défaut n'est codée dans les sources : une constante partagée
dans le dépôt permettrait à quiconque de forger un jeton valide. Sans la
variable, une clef aléatoire est tirée à chaque démarrage et toutes les sessions
sont perdues au redémarrage — un symptôme visible plutôt qu'un trou silencieux.

## Échelle régionale

**Disponibilité :** ce moteur expérimental reste désactivé dans le frontend.
Les paragraphes suivants décrivent son fonctionnement scientifique, pas une
option accessible aux utilisateurs de cette version.

Le paquet scientifique est national. L'échelle régionale reprend **les mêmes
équations** — Eq. (2.1), 16 classes d'âge, aucun compartiment ajouté — répliquées
sur les 12 régions administratives et couplées par les déplacements de personnes :

```text
dS_ri/dt = -lambda_ri S_ri            + transport
lambda_ri = beta_r * somme_j C_ij I_rj / N_rj
```

L'opérateur de transport est celui que `simulate_network` applique déjà aux cinq
contextes sociaux ; les régions y prennent simplement la place des contextes.
C'est aussi ce qui permet de réutiliser `package_result` tel quel, et donc de
garantir qu'une simulation régionale rapporte **exactement les mêmes indicateurs**
qu'une simulation nationale.

### Mobilité

Les échanges suivent un modèle de gravité sur les distances réelles entre
centroïdes de régions :

```text
T[r,s] = k * (N_r * N_s)^attraction / d(r,s)^decay
M[r,s] = T[r,s] / N_r
```

`T` étant symétrique, `N_r M[r,s] = N_s M[s,r]` : autant de personnes vont de r
vers s que l'inverse. Cet équilibre détaillé n'est pas un raffinement — sans lui,
un modèle de gravité vide lentement les petites régions dans les grandes, et au
bout de six mois la carte des populations a changé. `k` est calé pour que
`mobility_rate` de la population nationale change de région chaque jour.

### Ce qui reste une hypothèse, et qui est dit

- **Pyramide des âges** : chaque région reçoit la pyramide nationale, faute de
  pyramide régionale dans le paquet. Un avertissement le rappelle à chaque run.
- **β régional** : aucune estimation régionale n'existe. Le modèle tourne sur le
  β national partout, et laisse renseigner une valeur région par région à qui
  dispose de l'information (`regions[].beta`).
- **Distances** : entre centroïdes de régions, pas entre chefs-lieux.

### Vérifications

Les invariants du moteur sont testés, pas supposés (`tests/test_regional.py`) :
équilibre détaillé exact, populations régionales stationnaires sans épidémie,
conservation de la masse avec mobilité, propagation impossible à mobilité nulle,
et un β régional qui ne touche que sa région.

À mobilité nulle et amorçage proportionnel, le régional redonne le national à
moins d'un dixième de pour cent. L'écart n'est pas du bruit : le mode national
fige N au dénominateur de la force d'infection, alors qu'un modèle où les gens se
déplacent doit suivre la population présente. À convention égale, l'accord est de
3·10⁻⁸.

### Endpoints

```http
GET  /api/v1/regional/regions                      → les 12 régions et leurs sources (public)
POST /api/v1/regional/simulate                     → Authorization: Bearer <jeton>
Content-Type: application/json
```

Le corps reprend tous les champs nationaux, et y ajoute :

```json
{
  "mobility_rate": 0.005,
  "gravity_attraction": 1.0,
  "gravity_decay": 2.0,
  "initial_distribution": "focus",
  "seed_region": "casablanca-settat",
  "regions": [{ "region": "oriental", "beta": 0.12, "mobility": 0.0 }]
}
```

`mobility: 0` sur une région l'isole complètement : c'est ainsi qu'une
restriction de déplacement s'exprime.

La réponse est celle d'une simulation nationale — mêmes `kpis`, `curves`,
`risk_by_age`, `quality` — plus un bloc `regional` portant le détail par région
(pic, jour du pic, taux d'attaque, jour d'arrivée de l'épidémie) et une courbe de
prévalence par région.

## Convention d'intégration recommandée pour l'équipe

Ne pas faire importer `model/seir16_morocco.py` directement par les autres pages. Les pages doivent dépendre de contrats API.

Proposition :

```text
/api/v1/national/...        Vue nationale
/api/v1/regions/...         Analyse régionale
/api/v1/simulations/...     Comparaisons/scénarios
/api/v1/optimization/...    PINN
/api/v1/alerts/...          Alertes terrain
```

Le layout latéral peut ensuite devenir un composant commun aux différentes pages.

## Vérifications

Tout ce qui suit tourne automatiquement sur chaque poussée et chaque pull
request (`.github/workflows/ci.yml`), en trois travaux : backend, frontend,
puis construction de l'image — cette dernière n'étant lancée que si les deux
premiers passent.

En local :

```bash
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m ruff check . && .venv/bin/python -m ruff format --check .
.venv/bin/python -m pytest -q
```

```bash
cd frontend
npm run typecheck && npx oxlint --deny-warnings && npm run format:check
npm test && npm run build
```

Les tests frontend (Vitest) portent sur la logique, pas sur des captures
d'écran : la mise en forme des chiffres affichés, la conservation du jeton — y
compris quand `localStorage` lève, ce qui arrive en navigation privée —, la
correspondance entre une valeur et sa teinte sur la carte régionale, et la
promesse du garde-fou de rendu. Un test de composant par capture coûte cher et
casse au moindre changement de style sans rien prouver.

Le travail sur l'image ne se contente pas de la construire : il démarre le
conteneur et l'interroge. L'interface doit être servie à la racine, les données
de référence rester publiques, et une simulation sans compte être refusée. Une
image qui se construit mais ne sert rien passerait sans cela pour un succès.

## Référence scientifique

Lamghari et al. (2024), *Mathematical Biosciences and Engineering*, 21(3), 4370–4396. DOI : `10.3934/mbe.2024193`.

## Correctifs de l'audit du 5 octobre 2026

Le [rapport de vérification](docs/correctifs-2026-10-05/RAPPORT.md) détaille
les correctifs, les tests et les points restant à traiter. Les résultats possèdent
une URL `/resultats/{id}`, l'historique est paginé et les nouveaux résultats
incluent une empreinte du moteur et des données ainsi que la matrice utilisée.
Les anciennes simulations ne reçoivent pas rétroactivement ces informations.
