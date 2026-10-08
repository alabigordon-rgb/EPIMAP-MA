# Déploiement sur hébergement mutualisé Infomaniak

Ce dossier fait tourner EPIMAP·MA sur un hébergement **mutualisé**, c'est-à-dire
sans Docker, sans PostgreSQL, sans Redis et sans droits root.

C'est un contournement, pas la voie normale. Lis « Ce que ça coûte » avant de
t'engager dessus.

## Pourquoi un relais Node

Infomaniak sait démarrer un site **Node.js**, pas un site Python. `app.js` est
donc le point d'entrée déclaré dans le manager : il lance `uvicorn` comme
processus fils et lui transmet les requêtes par une socket Unix.

```
visiteur ──▶ Apache/Infomaniak ──▶ app.js (Node) ──socket──▶ uvicorn (Python)
```

Aucune dépendance npm : le module `http` de Node suffit.

## Contraintes de l'hôte, et ce qu'on en a fait

| Contrainte | Réponse |
|---|---|
| Python système 3.4 | Python 3.13 portable installé dans ce dossier |
| glibc 2.19 (Debian 8) | `requirements.lock` local, 4 paquets rétrogradés |
| Pas de PostgreSQL | SQLite, qui est déjà le défaut de l'application |
| Pas de Redis | Plus nécessaire : la file de tâches vit dans le processus |
| Pas de Node sur l'hôte | L'interface est construite sur ta machine et envoyée |

Les quatre paquets rétrogradés et la raison de chacun sont documentés en tête de
`requirements.lock`. **Les résultats scientifiques ont été vérifiés identiques** :
les huit scénarios réseau au bit près, et 6e-16 d'écart maximum sur le SEIR
national — un bit de flottant.

## Où placer les fichiers

**Le dépôt ne doit pas être dans la racine web.** Sinon Apache sert le code
source, le `.env` et la base SQLite comme de simples fichiers, à qui les
demande. Seul un chargeur d'une ligne est exposé :

```
~/epimap/                                  ← le dépôt, HORS racine web
    app/  model/  frontend/dist/  migrations/
    data/epimap.db                         ← la base, inaccessible du web
    deploy/infomaniak/
        app.js  installer.sh  requirements.lock
        python/  venv/                     ← installés sur place

~/sites/m2covid.centrale-casablanca.net/   ← la racine web
    index.js                               ← le chargeur, rien d'autre
```

Le chargeur tient en une ligne :

```js
require('/home/<compte>/epimap/deploy/infomaniak/app.js');
```

`app.js` résout tous ses chemins depuis son propre dossier, donc être appelé
depuis ailleurs ne change rien. Vérifié.

## Installation

Sur ta machine, construis l'interface — il n'y a pas de Node utilisable sur
l'hôte :

```bash
cd frontend && npm run build
```

Envoie le dépôt dans `~/epimap/`. Seize mégaoctets suffisent si tu exclus ce
qui s'installe sur place ou ne sert pas :

```bash
rsync -az --delete \
  --exclude='.git/' --exclude='.venv/' --exclude='node_modules/' \
  --exclude='deploy/infomaniak/python/' --exclude='deploy/infomaniak/venv/' \
  --exclude='frontend/src/' --exclude='frontend/public/' \
  --exclude='data/' --exclude='docs/' --exclude='tests/' \
  --exclude='__pycache__/' --exclude='.env' --exclude='*.pyc' \
  ./ <compte>@<hote>:epimap/
```

Sur l'hôte :

```bash
cd ~/epimap/deploy/infomaniak && sh installer.sh
```

L'installateur télécharge Python 3.13 (~75 Mo), crée l'environnement et installe
les dépendances en refusant toute compilation. Il s'arrête tout de suite si la
glibc est trop ancienne. Compter une minute.

Dans le manager Infomaniak, crée un site **Node.js** sur le domaine et déclare
`index.js` comme fichier de démarrage.

## Configuration

`app.js` lit un `.env` à la racine du dépôt et le passe à Python. Sur un
mutualisé on ne contrôle pas forcément les variables d'environnement du site ;
ce fichier est donc la voie normale. Les variables réellement présentes dans
l'environnement gardent la priorité.

Une seule est obligatoire :

```bash
cd ~/epimap
# Le python3 du système est un 3.4 : le module secrets n'y existe pas encore.
# On utilise celui que l'installateur vient de poser.
deploy/infomaniak/python/bin/python3.13 -c \
  "import secrets; print('EPIMAP_SECRET_KEY=' + secrets.token_urlsafe(48))" > .env
chmod 600 .env
```

**Sans elle, l'application tire une clef au hasard à chaque démarrage** et
déconnecte tout le monde à chaque redémarrage du processus — ce que le mutualisé
fait quand il veut. `app.js` le signale dans son journal au lieu de laisser le
symptôme inexpliqué. Vérifié : avec la clef, un jeton survit à un `kill -9` de
l'API.

Le `chmod 600` n'est pas décoratif : sur un mutualisé, d'autres comptes
cohabitent sur la machine.

La base SQLite se crée toute seule dans `data/epimap.db`, hors racine web. Pour
créer le premier administrateur :

```bash
cd ~/epimap && deploy/infomaniak/venv/bin/python -m tools.admin_account --email toi@exemple.ma
```

## Ce que ça coûte

À savoir avant de présenter cette installation à qui que ce soit.

- **`argon2-cffi-bindings` 21.2.0 date de 2021** et embarque une version plus
  ancienne de libargon2. C'est la bibliothèque qui hache les mots de passe.
  C'est le point le plus discutable de ce déploiement.
- **Debian 8 n'est plus maintenu depuis 2020.** Aucun correctif de sécurité
  système n'arrive plus, et ça ne dépend pas de nous.
- **Les processus permanents ne sont peut-être pas autorisés** par les
  conditions d'utilisation du mutualisé. Non vérifié. Si Infomaniak arrête le
  processus, l'interface affichera son bandeau d'indisponibilité.
- **SQLite au lieu de PostgreSQL** : un seul écrivain à la fois. Suffisant pour
  une poignée d'utilisateurs, pas pour une mise en service large.
- **Les tâches en cours sont perdues** à chaque redémarrage du processus, et un
  mutualisé en redémarre quand il veut.

Sur une machine qui accepte Docker, `docker compose up` donne la même
application sans aucun de ces compromis. C'est à préférer dès que c'est possible.
