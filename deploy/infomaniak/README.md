# m2covid sur le site Node.js Infomaniak

La plateforme s’appelle désormais **m2covid**. L’archive `epimap-infomaniak.zip`
et le dossier serveur `epimap/` gardent leur nom pour permettre la mise à jour
de l’installation existante. Les commandes, la base, le fichier `.env` et les
comptes ne nécessitent pas de migration liée au changement de nom.

Cible : **https://m2covid.centrale-casablanca.net**.

Ce profil conserve FastAPI, les modèles scientifiques et React. Node reçoit
les requêtes du site et lance une API Python 3.13 dans un processus enfant.
L'API sert aussi le build React, sous le même domaine. SQLite conserve les
comptes et les résultats ; aucun Docker, PostgreSQL ou Redis n'est nécessaire.

## 1. Utiliser le bon environnement

Le diagnostic `vn551a_mosaic@vn551a.ftp.infomaniak.com` décrit l'ancien
environnement Apache : Debian 8, Python 3.4 et aucun Node. La console du
**nouveau site Node.js m2covid** confirme un environnement distinct :

| Élément | Valeur observée dans la console |
|---|---|
| Répertoire du compte | `/srv/customer` |
| Node.js | `24.15.0` |
| Python système | `3.11.2` |
| glibc | `2.36` |

Conserver Node 24. L'installateur utilisera son Python 3.13 portable et les
dépendances **standard** ; le profil glibc ancien n'est pas nécessaire ici.

Dans le Manager :

1. Ajouter un site → projet avec technologies avancées → Node.js.
2. Lui associer `m2covid.centrale-casablanca.net`. Si le domaine est déjà lié
   au site Apache, modifier son affectation dans le Manager après sauvegarde
   de son contenu ; ne pas supprimer les autres sites de l'hébergement.
3. Créer un accès SSH/SFTP en choisissant l'environnement **Node.js**.
   Utiliser l'hôte et l'utilisateur affichés pour cet accès.
4. Conserver la version Node 24 sélectionnée pour ce site.

Sources Infomaniak : [création du site](https://www.infomaniak.com/fr/support/faq/2537/creer-un-site-nodejs-chez-infomaniak),
[compte SSH associé à l'environnement](https://www.infomaniak.com/fr/support/faq/1982/gerer-les-comptes-ftp-ssh),
[paramètres de lancement et PORT](https://www.infomaniak.com/fr/support/faq/2535/modifier-la-configuration-dun-site-nodejs-infomaniak).

L'hébergement Python par un processus enfant est une adaptation de ce projet,
non une fonctionnalité Python garantie par ces guides. Le contrôle final doit
confirmer l'exécution du binaire, le maintien du processus et le stockage
persistant dans l'environnement Node attribué.

## 2. Construire l'archive sur votre machine

Depuis la racine du dépôt, avec les dépendances frontend déjà installées :

```sh
npm --prefix frontend run build
python3 tools/package_infomaniak.py
```

Le script de préparation demande Python 3.10+ **sur votre machine**. Il produit
`dist/epimap-infomaniak.zip` avec un dossier `epimap/` contenant uniquement le
code nécessaire, les matrices scientifiques, les migrations et le build React.
Il exclut notamment `.env`, les comptes, les bases, les sauvegardes, `.git`,
les environnements Python et `node_modules`.

Transférer cette archive par SFTP ou SCP avec les coordonnées **du site Node** :

```sh
scp dist/epimap-infomaniak.zip UTILISATEUR_NODE@HOTE_NODE:/srv/customer/
```

## 3. Installer sur le site Node.js

Transférer l'archive dans `/srv/customer` avec le compte SFTP de l'environnement
Node.js. Dans sa console SSH, extraire avec le Python système disponible :

```sh
cd /srv/customer
python3 -m zipfile -e epimap-infomaniak.zip .
cd epimap
sh deploy/infomaniak/diagnostic.sh
```

Le projet est alors dans `/srv/customer/epimap`. La console indique que les
ressources SSH sont limitées et recommande le **Builder Node.js** pour les
opérations longues. Renseigner les paramètres de la section suivante, puis
cliquer sur **Build** pour exécuter notre `installer.sh`.
Une fois le build réussi, démarrer l'application depuis le Manager.

**Ne pas placer le dépôt dans une racine statique Apache/PHP** : le code,
`.env` et `data/` doivent rester privés. Le serveur Node ne sert que les
routes de FastAPI et `frontend/dist`.

L'installateur :

- vérifie Linux x86_64, Node 20+ et glibc 2.17+ ;
- télécharge Python 3.13.16 portable avec contrôle SHA-256 ;
- installe les dépendances figées, sans compilation ni droits root ;
- utilise `requirements.lock` normal sur glibc 2.28+, ou le profil compatible
  de ce dossier pour glibc 2.17–2.27 ;
- crée une clé persistante dans `.env` (mode 600) si ce fichier est absent ;
- conserve un `.env` existant et refuse une clé absente ou inférieure à 32 octets ;
- vérifie les extensions natives et la présence du frontend.

Une relance conserve `.env` et `data/`. Ne pas déplacer le dossier ensuite :
les environnements virtuels Python contiennent des chemins absolus. Pour
imposer le profil ancien lors d'une vérification :

```sh
EPIMAP_DEPENDENCIES=legacy sh deploy/infomaniak/installer.sh
```

Si `.env` existe mais est incomplet, y renseigner `EPIMAP_SECRET_KEY` (clé
aléatoire de 32 octets minimum) sans écraser les autres paramètres. Les variables
configurées dans le Manager ont priorité sur celles du fichier.

## 4. Réglages du Manager

| Paramètre | Valeur |
|---|---|
| Domaine | `m2covid.centrale-casablanca.net` |
| Commande d'exécution | `node /srv/customer/epimap/deploy/infomaniak/app.js` |
| Commande de build | `sh /srv/customer/epimap/deploy/infomaniak/installer.sh` |
| Port | `3000`, valeur configurée pour m2covid et transmise dans `PORT` |
| Instances | **1** |
| HTTPS | activer le certificat dans le Manager |

Il n'y a aucune dépendance npm dans ce dossier. Le build React a déjà été
inclus dans l'archive : ne pas lancer le build du frontend sur l'ancien SSH.
L'écran du Manager utilisé pour m2covid n'a pas de champ « dossier d'exécution ».
Les chemins absolus ci-dessus rendent les commandes indépendantes de ce dossier.

Le relais écoute sur `0.0.0.0`. Il transmet les requêtes à Python par une
socket Unix dans un dossier temporaire privé, ce qui évite d'ouvrir un second
port. Il relance Python après une panne et termine le fils à son arrêt normal.
Une installation incomplète fait échouer le lancement avec un message explicite.

**Une seule instance du relais et un seul processus Uvicorn sont nécessaires** :
le suivi des tâches et les quotas vivent en mémoire. Ne pas utiliser de mode
cluster PM2 ni plusieurs répliques. `EPIMAP_WORKERS=1`, initialisé dans `.env`,
limite les calculs simultanés ; les threads BLAS valent également 1 par défaut.
Les ressources affichées par `free`/`df` décrivent l'hôte, pas les quotas du site.

### Adresse IP des visiteurs

Par défaut le relais ignore les en-têtes `X-Forwarded-*` reçus et utilise l'IP
de sa connexion entrante. Derrière le proxy Infomaniak, plusieurs visiteurs
peuvent donc partager le plafond par IP ; le plafond par compte reste actif.
Si Infomaniak confirme que son proxy réécrit ces en-têtes et que Node n'est pas
accessible directement, définir **dans l'environnement du Manager**
`EPIMAP_TRUST_PROXY=1` pour conserver l'IP visiteur et le protocole HTTPS.
Cette option Node ne se lit pas dans le `.env` Python.

## 5. Créer l'administrateur et vérifier

Depuis le dossier `epimap` sur le serveur :

```sh
deploy/infomaniak/venv/bin/python deploy/infomaniak/executer.py \
  tools.admin_account --email votre-adresse@centrale-casablanca.ma
```

Cette commande charge **le même `.env` que l'API**, notamment `EPIMAP_DB_URL`
si vous avez changé de base. Elle affiche le mot de passe du nouveau compte :
le conserver en privé. Si le compte existe, elle conserve son mot de passe.

Une fois connecté, ouvrir **Mon compte → Modifier mes identifiants** pour changer
le nom, l’adresse e-mail ou le mot de passe administrateur. Le mot de passe actuel
est demandé. Les autres sessions du compte sont déconnectées après enregistrement.
La migration `af348b7921cd`, exécutée automatiquement au démarrage de l’API,
ajoute la version des sessions sans supprimer les comptes ni leurs simulations.
La migration `c7d291a64e80` ajoute la désactivation des comptes et protège les
identifiants contre leur réutilisation après suppression. Les comptes existants
restent actifs et leurs données sont conservées. Dans **Administration → Comptes**,
vous pouvez désactiver, réactiver ou supprimer un utilisateur ; dans **Demandes
d’accès**, vous pouvez refuser et supprimer une demande encore en attente.

Démarrer le site dans le Manager, puis vérifier :

```sh
curl --fail https://m2covid.centrale-casablanca.net/health
curl --fail https://m2covid.centrale-casablanca.net/live
```

Vérifier aussi `/connexion`, la connexion admin, une simulation nationale et
son résultat. Redémarrer depuis le Manager : le compte et le résultat enregistré
doivent toujours être accessibles. Cela confirme la persistance de `data/`.

## Mise à jour et données existantes

1. Sur votre ordinateur, reconstruire l'interface puis créer l'archive depuis
   la racine du dépôt. N'exécuter la commande suivante que si la précédente
   a réussi :

   ```sh
   npm --prefix frontend run build
   python3 tools/package_infomaniak.py
   ```

   Si les dépendances frontend ont changé, exécuter auparavant
   `npm --prefix frontend ci`.

2. Transférer `dist/epimap-infomaniak.zip` dans `/srv/customer/` via le compte
   Node.js, en remplaçant seulement l'ancienne archive ZIP :

   ```sh
   scp dist/epimap-infomaniak.zip UTILISATEUR_NODE@HOTE_NODE:/srv/customer/
   ```

3. Attendre la fin des calculs en cours, puis cliquer sur **Arrêter** dans
   le tableau de bord m2covid. Une interruption du site est prévue pendant
   les étapes suivantes.

4. Dans la console SSH Node.js, sauvegarder le code, la configuration et les
   données, en excluant les environnements Python volumineux :

   ```sh
   cd /srv/customer
   umask 077
   mkdir -p sauvegardes
   tar -czf "sauvegardes/epimap-$(date +%Y%m%d-%H%M%S).tar.gz" \
     --exclude='epimap/deploy/infomaniak/python' \
     --exclude='epimap/deploy/infomaniak/venv' \
     --exclude='*/__pycache__' \
     epimap
   ```

   Attendre la réussite de cette sauvegarde avant de continuer. Elle contient
   les comptes, les simulations et `.env` ; en conserver également une copie
   privée hors du serveur. Cette procédure couvre la base SQLite par défaut
   dans `epimap/data/`. Si `EPIMAP_DB_URL` vise une autre base, la sauvegarder
   séparément avec l'outil adapté.

5. Extraire la nouvelle archive **au même emplacement** :

   ```sh
   cd /srv/customer
   python3 -m zipfile -e epimap-infomaniak.zip .
   ```

   Les fichiers du paquet sont remplacés. `.env`, `data/`, Python et le venv
   sont exclus du paquet et conservés. Le compte administrateur reste en base.
   L'extraction ne supprime pas les anciens fichiers absents de la nouvelle
   archive ; si une évolution impose leur retrait, le traiter explicitement.

6. Dans le Manager, cliquer sur **Build** avec la commande absolue indiquée
   plus haut. L'installateur met à jour les dépendances en conservant `.env`.
   Après réussite, cliquer sur **Démarrer**. Le code applique les migrations
   au démarrage.

7. Vérifier `/health`, se connecter avec le compte existant, consulter une
   ancienne simulation et tester les nouveaux modèles. En cas d'échec du Build
   ou du démarrage, consulter les journaux avant de poursuivre.

Conserver la sauvegarde pour un retour arrière. Restaurer du code ancien seul
ne défait pas une migration SQL ; les dépendances de la version restaurée
doivent également être réinstallées avec son installateur.

## Bandeau d'indisponibilité malgré des réponses HTTP 200

Le 11 octobre 2026, un contrôle du site public a confirmé que `/health` répondait
en JSON avec une base disponible, mais que `/health/` répondait avec la page
HTML React et un statut 200. Les journaux seuls ne permettaient pas de voir
cette différence. L'interface attendait du JSON et signalait une indisponibilité
lorsqu'elle recevait le HTML.

Le correctif déclare explicitement `/health/` et `/live/`, exclut les variantes
des chemins réservés du repli React, et désactive le cache des sondes. L'interface
interroge désormais `/api/v1/health` avec `cache: no-store`. Les routes de santé
conservent leur réponse 503 si la base est réellement inaccessible.

Après transfert de l'archive corrigée et redémarrage, vérifier les corps JSON :

```sh
curl --fail https://m2covid.centrale-casablanca.net/api/v1/health
curl --fail https://m2covid.centrale-casablanca.net/health/
```

Les deux doivent répondre `{"status":"ok","database":"ok"}` lorsque la base
est accessible. Recharger ensuite la page pour charger le nouveau frontend.
Validation locale du correctif : 25 tests backend/de déploiement, 5 tests du
contexte de simulation frontend, contrôles de style et compilation React.

Une première installation crée une **nouvelle base SQLite**. Elle ne transfère
pas les comptes ou simulations d'un ancien déploiement Railway/PostgreSQL.
Pour les conserver, prévoir un export/import contrôlé avant le basculement.

## Limites

- Un redémarrage perd les calculs en cours et les tâches en attente, mais pas
  les résultats déjà enregistrés en base.
- SQLite et le stockage persistant doivent être accessibles par l'instance
  unique. Un système de fichiers sans verrouillage SQLite fiable ne convient pas.
- Le profil glibc ancien conserve quatre versions de dépendances abaissées,
  dont `argon2-cffi-bindings` 21.2.0. Sur un environnement récent, l'installation
  sélectionne le profil standard pour éviter ces anciennes versions.
- La présence du bouton Node.js ne confirme pas à elle seule l'exécution d'un
  processus Python enfant. En cas d'interdiction, il faudra un service Python
  autorisé (par exemple un Serveur Cloud) ; `screen` et `tmux` ne remplacent
  pas la supervision du site.

## Validation locale du 8 octobre 2026

- 148 tests Python passent, avec le parcours HTTP du paquet extrait : création
  admin, connexion, calcul, résultat enregistré, arrêt forcé de Python,
  relance et conservation de la session et du résultat.
- Les 5 tests de déploiement passent aussi avec le Python portable 3.13.16
  et les dépendances du profil ancien déjà installés localement.
- Compilation React, Ruff et vérifications de syntaxe Python/Node/shell passent.
- L'installateur a été exercé sur une archive extraite avec Python et les
  dépendances déjà présents. La branche de téléchargement et l'exécution sur
  Debian 8 n'ont pas été rejouées ; l'empreinte Python provient de la publication
  GitHub officielle `astral-sh/python-build-standalone`, version `20261003`.
- Aucun transfert ni déploiement sur Infomaniak n'a été effectué lors de ces
  vérifications. Les contrôles du domaine public restent à faire après installation.

La CI construit désormais l'archive et teste son démarrage avec Node 22 et
Python 3.13. Le workflow modifié n'a pas encore été exécuté sur GitHub.
