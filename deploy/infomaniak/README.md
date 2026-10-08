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

## Installation

Sur ta machine, construis l'interface — il n'y a pas de Node utilisable sur
l'hôte :

```bash
cd frontend && npm run build
```

Envoie le dépôt par SFTP, `frontend/dist` compris. N'envoie ni `python/` ni
`venv/` : ils s'installent sur place et ne survivraient pas au transfert.

Sur l'hôte :

```bash
cd deploy/infomaniak && sh installer.sh
```

L'installateur télécharge Python 3.13 (~75 Mo), crée l'environnement et installe
les dépendances en refusant toute compilation. Il s'arrête tout de suite si la
glibc est trop ancienne.

Dans le manager Infomaniak, crée un site **Node.js** sur le domaine et déclare
`deploy/infomaniak/app.js` comme fichier de démarrage.

## Configuration

Une seule variable est obligatoire :

```bash
EPIMAP_SECRET_KEY=…    # 48 caractères aléatoires, voir .env.example
```

La base SQLite se crée toute seule dans `data/epimap.db` à la racine du dépôt.
Pour créer le premier administrateur :

```bash
cd ../.. && deploy/infomaniak/venv/bin/python -m tools.admin_account --email toi@exemple.ma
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
