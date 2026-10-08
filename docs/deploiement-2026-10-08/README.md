# Déploiement Railway du 8 octobre 2026

Application : https://api-production-a864.up.railway.app

Projet Railway : https://railway.com/project/5a771096-3378-4a09-b66a-e44bf7cbef44

Environnement : `production`. Services : `api`, `worker`, `Postgres`, `Redis`.
Le Dockerfile compile React puis sert l'interface et l'API FastAPI sur le port
8000. Le worker utilise le même code avec cette commande Railway :

```sh
sh -c 'exec rq worker-pool --url "$EPIMAP_REDIS_URL" -n 2 simulations'
```

Les deux services utilisent la base PostgreSQL et Redis via le réseau privé
Railway et partagent une clé de signature générée pour ce déploiement.
La sonde de démarrage de l'API est `/live` ; `/health` vérifie aussi PostgreSQL,
Redis et la présence des workers.

Le code local, incluant le correctif « Continuer », a été envoyé avec Railway
CLI. Aucun déploiement automatique depuis GitHub n'a été configuré.
Pour publier de nouvelles modifications depuis cette copie liée :

```sh
railway up --service worker --detach
railway up --service api --detach
```

Vérifications : 133 tests backend, 78 tests frontend, TypeScript, lint et build.
Le test Chrome sur le site public confirme que « Continuer » ne soumet aucune
simulation, permet de modifier l'horizon, et que le clic sur « Lancer la
simulation » produit un résultat enregistré. La simulation de test a été
supprimée après contrôle, ainsi que le compte temporaire. Résultat technique : `verification.json`.

## Ancien projet spheralis

Sa base a été exportée dans le dossier local ignoré
`backups/spheralis-2026-10-08/`. Le dump applicatif de 13 752 707 octets a été
restauré avec succès sur PostgreSQL 18 : 66 tables publiques.
Les empreintes et instructions sont dans ce dossier ; aucune sauvegarde
n'est versionnée ni incluse dans les images ou archives de déploiement.

Railway a accepté la suppression de spheralis le 8 octobre et a programmé
sa suppression définitive le 10 octobre 2026 à 11:51:24 UTC (délai de grâce).

## Demandes d'accès et administration

Le parcours d'accès a ensuite été déployé sur les mêmes services :

- API : `54d6ef07-4254-4667-9dba-e7a8d5ea8377`.
- Worker : `e1f09cb8-5ba0-4db5-ac92-cfecd14aba54`.
- Migration : `a842b905e671` (rôle utilisateur et demandes d'accès).
- Pages : `/demander-acces`, `/connexion`, `/admin`.
- Sauvegarde préalable locale : `backups/epimap-before-access-2026-10-08.dump`.

142 tests backend et 82 tests frontend passent, ainsi que les contrôles de
format, Ruff, TypeScript, lint et compilation. Un contrôle Chrome sur le site
public, en dimensions mobile et ordinateur, a vérifié le dépôt de demande,
la création admin, le lien `mailto:` (sans ouvrir ni envoyer de courriel),
la connexion du nouveau compte et les refus 403 pour l'inscription libre et
l'accès admin d'un utilisateur. Les données temporaires de ce contrôle ont
été supprimées. Résultats : `verification-acces.json`.

Les identifiants du premier administrateur sont conservés uniquement dans
`data/administrateur-epimap.txt`, fichier local confidentiel exclu de Git et
des déploiements.
