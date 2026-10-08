#!/bin/sh
# Installe le Python 3.13 et les dépendances dans ce dossier, sur un hôte dont
# le Python système est trop ancien et où l'on n'a pas les droits root.
#
# À lancer depuis deploy/infomaniak :  sh installer.sh
# Ne touche rien en dehors de ce dossier.

set -e

VERSION="3.13.16"
HORODATAGE="20261003"
ARCHIVE="cpython-$VERSION+$HORODATAGE-x86_64-unknown-linux-gnu-install_only.tar.gz"
URL="https://github.com/astral-sh/python-build-standalone/releases/download/$HORODATAGE/$(echo "$ARCHIVE" | sed 's/+/%2B/')"
RACINE="$(cd "$(dirname "$0")" && pwd)"
PROJET="$(cd "$RACINE/../.." && pwd)"

echo "dossier d'installation : $RACINE"
echo "dépôt                  : $PROJET"

# ── La glibc est-elle assez récente ? ────────────────────────────────────────
# Les roues utilisées exigent 2.17. Autant le dire ici plutôt que de laisser
# pip échouer sur un message obscur après 200 Mo de téléchargement.
GLIBC="$(ldd --version 2>&1 | head -1 | grep -o '[0-9]\+\.[0-9]\+$' || echo inconnue)"
echo "glibc de l'hôte        : $GLIBC (2.17 minimum)"
case "$GLIBC" in
  2.1[7-9]|2.[2-9][0-9]|[3-9].*) ;;
  inconnue) echo "AVERTISSEMENT : version de glibc indéterminée, on continue." ;;
  *) echo "ÉCHEC : glibc $GLIBC trop ancienne, il faut au moins 2.17."; exit 1 ;;
esac

# ── Python portable ──────────────────────────────────────────────────────────
if [ -x "$RACINE/python/bin/python3.13" ]; then
  echo "python                 : déjà présent, téléchargement ignoré"
else
  echo "téléchargement de Python $VERSION (~75 Mo)…"
  if command -v curl >/dev/null; then curl -sSL -o "$RACINE/py.tar.gz" "$URL"
  elif command -v wget >/dev/null; then wget -qO "$RACINE/py.tar.gz" "$URL"
  else echo "ÉCHEC : ni curl ni wget."; exit 1; fi
  tar xzf "$RACINE/py.tar.gz" -C "$RACINE"
  rm -f "$RACINE/py.tar.gz"
fi
"$RACINE/python/bin/python3.13" -c "import ssl, sqlite3, ctypes; print('python                 :', __import__('sys').version.split()[0], '— ssl et sqlite3 fonctionnels')"

# ── Dépendances ──────────────────────────────────────────────────────────────
# --only-binary : refuser toute compilation. Sur cet hôte il n'y a pas de
# compilateur utilisable, et un paquet qui tente de se compiler doit échouer
# tout de suite, pas après dix minutes.
[ -d "$RACINE/venv" ] || "$RACINE/python/bin/python3.13" -m venv "$RACINE/venv"
echo "installation des dépendances…"
"$RACINE/venv/bin/pip" install -q --upgrade pip
"$RACINE/venv/bin/pip" install -q --only-binary=:all: -r "$RACINE/requirements.lock"

# ── Contrôles ────────────────────────────────────────────────────────────────
echo
echo "— contrôles —"
"$RACINE/venv/bin/python" -c "
import numpy, scipy, fastapi, sqlalchemy
print('numpy      ', numpy.__version__)
print('scipy      ', scipy.__version__)
print('fastapi    ', fastapi.__version__)
print('sqlalchemy ', sqlalchemy.__version__)
"
if [ -d "$PROJET/frontend/dist" ]; then
  echo "interface   présente ($(find "$PROJET/frontend/dist" -type f | wc -l) fichiers)"
else
  echo "interface   ABSENTE — construis-la sur ta machine (npm run build) et"
  echo "            envoie frontend/dist, il n'y a pas de Node utilisable ici"
fi
echo
echo "Installé. Déclare deploy/infomaniak/app.js comme fichier de démarrage"
echo "du site Node.js dans le manager Infomaniak."
