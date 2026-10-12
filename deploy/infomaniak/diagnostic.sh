#!/bin/sh
# À lancer dans l'environnement SSH du SITE NODE.JS. Ne modifie aucun fichier.
set -eu
printf 'Système : '
uname -srm
printf 'Bibliothèque C : '
getconf GNU_LIBC_VERSION 2>/dev/null || true
printf 'Répertoire : '
pwd
printf '\nOutils disponibles :\n'
for outil in node npm python3 curl wget sha256sum tar getconf; do
    printf '%-12s ' "$outil"
    command -v "$outil" || true
done
if command -v node >/dev/null 2>&1; then
    node -e 'console.log("Node :", process.version); console.log("Architecture :", process.arch)'
else
    printf '\nNode absent : vérifier le compte SSH et l’environnement sélectionné dans le Manager.\n'
fi
printf '\nPort du Manager : %s\n' "${PORT:-non défini dans cette session SSH}"
printf 'Quota de processus : '
ulimit -u 2>/dev/null || true
printf '\nCe diagnostic ne confirme ni les quotas du site ni la supervision de Python.\n'
