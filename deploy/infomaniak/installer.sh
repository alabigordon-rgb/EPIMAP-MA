#!/bin/sh
# À exécuter dans l'environnement du SITE NODE.JS, dépôt hors racine Apache.
set -eu
umask 077

VERSION="3.13.16"
HORODATAGE="20261003"
ARCHIVE="cpython-$VERSION%2B$HORODATAGE-x86_64-unknown-linux-gnu-install_only.tar.gz"
URL="https://github.com/astral-sh/python-build-standalone/releases/download/$HORODATAGE/$ARCHIVE"
SHA256="0a0272910b10417c659a9312fb3f2d7a6d774da7bd510999be7a3ba83273dc1f"
RACINE="$(cd "$(dirname "$0")" && pwd)"
PROJET="$(cd "$RACINE/../.." && pwd)"

if [ "$(uname -s)" != Linux ] || [ "$(uname -m)" != x86_64 ]; then
    echo 'ÉCHEC : cet installateur nécessite Linux x86_64.' >&2
    exit 1
fi
if ! command -v node >/dev/null 2>&1; then
    echo 'ÉCHEC : Node absent. Utiliser le compte SSH de l’environnement Node.js du Manager.' >&2
    exit 1
fi
node -e 'if (Number(process.versions.node.split(".")[0]) < 20) process.exit(1)'
GLIBC="$(getconf GNU_LIBC_VERSION 2>/dev/null | awk '{print $2}')"
if ! printf '%s\n' "$GLIBC" | awk -F. 'NF == 2 && ($1 > 2 || ($1 == 2 && $2 >= 17)) {ok=1} END {exit !ok}'; then
    echo "ÉCHEC : glibc 2.17 minimum ; version détectée : ${GLIBC:-inconnue}." >&2
    exit 1
fi
# Le site Node peut être sur une plateforme plus récente que le SSH Apache.
# Garder les dépendances normales quand les roues récentes sont utilisables.
PROFIL="${EPIMAP_DEPENDENCIES:-auto}"
if [ "$PROFIL" = auto ]; then
    if printf '%s\n' "$GLIBC" | awk -F. '$1 > 2 || ($1 == 2 && $2 >= 28) {ok=1} END {exit !ok}'; then
        PROFIL=standard
    else
        PROFIL=legacy
    fi
fi
case "$PROFIL" in
    standard) DEPENDANCES="$PROJET/requirements.lock" ;;
    legacy) DEPENDANCES="$RACINE/requirements.lock" ;;
    *) echo 'EPIMAP_DEPENDENCIES doit valoir auto, standard ou legacy.' >&2; exit 1 ;;
esac
printf 'Installation : %s\nglibc : %s ; dépendances : %s\n' "$RACINE" "$GLIBC" "$PROFIL"
[ -f "$PROJET/frontend/dist/index.html" ] && [ -d "$PROJET/frontend/dist/assets" ] || {
    echo 'ÉCHEC : frontend/dist absent ou incomplet ; construire et transférer l’interface.' >&2
    exit 1
}

if [ ! -x "$RACINE/python/bin/python3.13" ]; then
    command -v sha256sum >/dev/null 2>&1 || { echo 'sha256sum absent.' >&2; exit 1; }
    TEMPORAIRE="$(mktemp -d "$RACINE/.installation.XXXXXX")"
    trap 'rm -rf "$TEMPORAIRE"' EXIT
    trap 'exit 1' HUP INT TERM
    echo "Téléchargement de Python $VERSION…"
    if command -v curl >/dev/null 2>&1; then
        curl --fail --location --silent --show-error --retry 3 --connect-timeout 20 \
            --max-time 600 -o "$TEMPORAIRE/python.tar.gz" "$URL"
    elif command -v wget >/dev/null 2>&1; then
        wget --timeout=60 --tries=3 -qO "$TEMPORAIRE/python.tar.gz" "$URL"
    else
        echo 'ÉCHEC : ni curl ni wget.' >&2; exit 1
    fi
    printf '%s  %s\n' "$SHA256" "$TEMPORAIRE/python.tar.gz" | sha256sum -c -
    tar xzf "$TEMPORAIRE/python.tar.gz" -C "$TEMPORAIRE"
    [ ! -e "$RACINE/python" ] || { echo 'Dossier python incomplet : le déplacer avant de relancer.' >&2; exit 1; }
    mv "$TEMPORAIRE/python" "$RACINE/python"
fi
"$RACINE/python/bin/python3.13" -c \
    'import ssl, sqlite3, ctypes, sys; print("Python :", sys.version.split()[0])'
if [ ! -x "$RACINE/venv/bin/python" ]; then
    "$RACINE/python/bin/python3.13" -m venv "$RACINE/venv"
fi
# Aucune compilation ni modification du Python système.
"$RACINE/venv/bin/python" -m pip install --only-binary=:all: -r "$DEPENDANCES"
"$RACINE/venv/bin/python" -m pip check
"$RACINE/venv/bin/python" "$RACINE/executer.py" init
printf '\nInstallé. Manager : dossier deploy/infomaniak, commande npm start.\n'
printf 'Port : variable PORT du Manager ; une seule instance du site.\n'
