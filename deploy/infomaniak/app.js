/**
 * Relais Node vers l'API Python.
 *
 * Infomaniak sait démarrer un site Node, pas un site Python. Ce fichier est
 * donc le point d'entrée déclaré dans le manager : il lance uvicorn comme
 * processus fils et lui transmet toutes les requêtes.
 *
 * La communication passe par une **socket Unix**, pas par un port TCP : sur un
 * hébergement mutualisé les ports sont rares et parfois filtrés, alors qu'un
 * fichier de socket dans notre propre dossier ne dépend de personne.
 *
 * Aucune dépendance npm : le module `http` de Node sait relayer une requête,
 * et installer un paquet pour trente lignes serait une dette gratuite.
 */

'use strict';

const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const RACINE = __dirname;
// Le dépôt est deux niveaux au-dessus (deploy/infomaniak). Surchargeable si
// l'arborescence déployée diffère.
const PROJET = process.env.EPIMAP_PROJET || path.resolve(RACINE, '..', '..');
const PYTHON = path.join(RACINE, 'venv', 'bin', 'python');
const SOCKET = process.env.EPIMAP_SOCKET || path.join(RACINE, 'epimap.sock');
const PORT = process.env.PORT || 3000;

const INDISPONIBLE = JSON.stringify({
  detail: 'Le service de calcul démarre. Réessayez dans quelques secondes.',
});

let api = null;
let arrets = 0;
let onFerme = false;

function journal(...args) {
  console.log(new Date().toISOString(), ...args);
}

/**
 * Lit un `.env` à la racine du dépôt et le verse dans l'environnement du fils.
 *
 * Sur un mutualisé on ne contrôle pas toujours les variables d'environnement du
 * site, et sans `EPIMAP_SECRET_KEY` l'application en tire une au hasard à chaque
 * démarrage : tout le monde est déconnecté au moindre redémarrage, sans un mot.
 *
 * Les variables réellement présentes dans l'environnement gardent la priorité,
 * comme le veut l'usage : le fichier complète, il n'impose pas.
 */
function lireEnv() {
  const vars = {};
  let texte;
  try {
    texte = fs.readFileSync(path.join(PROJET, '.env'), 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') journal('.env illisible :', err.message);
    return vars;
  }
  for (const ligne of texte.split('\n')) {
    const trouve = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(ligne);
    if (!trouve) continue; // commentaire, ligne vide, ou syntaxe inattendue
    let valeur = trouve[2].trim();
    if (/^(".*"|'.*')$/.test(valeur)) valeur = valeur.slice(1, -1);
    vars[trouve[1]] = valeur;
  }
  return vars;
}

function demarrerApi() {
  if (onFerme) return;

  // Une socket laissée par un processus mort empêcherait uvicorn de se lier.
  try {
    fs.unlinkSync(SOCKET);
  } catch (e) {
    if (e.code !== 'ENOENT') journal('socket résiduelle non supprimée :', e.message);
  }

  const fichier = lireEnv();
  if (!(fichier.EPIMAP_SECRET_KEY || process.env.EPIMAP_SECRET_KEY)) {
    journal(
      'AVERTISSEMENT : EPIMAP_SECRET_KEY absente. Une clef aléatoire sera tirée ' +
        'et toutes les sessions seront perdues à chaque redémarrage. ' +
        'Renseigne-la dans ' + path.join(PROJET, '.env'),
    );
  }

  api = spawn(PYTHON, ['-m', 'uvicorn', 'app.main:app', '--uds', SOCKET], {
    cwd: PROJET,
    // PYTHONPATH : uvicorn est lancé par son module, ce qui n'ajoute pas le
    // répertoire de travail au chemin d'import.
    env: Object.assign({}, fichier, process.env, {
      PYTHONPATH: PROJET,
      PYTHONUNBUFFERED: '1',
    }),
    stdio: ['ignore', 'inherit', 'inherit'],
  });

  api.on('exit', (code, signal) => {
    api = null;
    if (onFerme) return;
    arrets += 1;
    // Un redémarrage immédiat et répété masquerait une erreur de configuration
    // derrière une boucle chaude. On espace, et on abandonne au bout de dix.
    if (arrets > 10) {
      journal(`l'API s'est arrêtée ${arrets} fois — abandon`);
      process.exit(1);
    }
    const attente = Math.min(30000, 1000 * 2 ** (arrets - 1));
    journal(`API arrêtée (code ${code}, signal ${signal}) — relance dans ${attente / 1000}s`);
    setTimeout(demarrerApi, attente);
  });

  api.on('error', (err) => journal('impossible de lancer Python :', err.message));
  journal(`API lancée (pid ${api.pid}) sur ${SOCKET}`);
}

const relais = http.createServer((requete, reponse) => {
  const amont = http.request(
    {
      socketPath: SOCKET,
      path: requete.url,
      method: requete.method,
      headers: requete.headers,
    },
    (amontRep) => {
      reponse.writeHead(amontRep.statusCode, amontRep.headers);
      amontRep.pipe(reponse);
    },
  );

  amont.on('error', (err) => {
    // Arrive pendant les premières secondes, le temps qu'uvicorn se lie à la
    // socket, et pendant une relance. Un 503 avec Retry-After est la réponse
    // juste : le service existe, il n'est pas encore prêt.
    journal('relais impossible :', err.code || err.message);
    if (reponse.headersSent) return reponse.destroy();
    reponse.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '5' });
    reponse.end(INDISPONIBLE);
  });

  requete.pipe(amont);
});

// Les sondages de l'interface sont longs quand un calcul tourne : le délai par
// défaut de Node (deux minutes) les couperait au milieu.
relais.requestTimeout = 0;
relais.headersTimeout = 65000;

function fermer(signal) {
  onFerme = true;
  journal(`${signal} reçu — arrêt`);
  relais.close();
  if (api) api.kill('SIGTERM');
  // Laisse à uvicorn le temps de finir les requêtes en cours avant de rendre
  // la main ; au-delà, on sort quand même.
  setTimeout(() => process.exit(0), 10000).unref();
}

process.on('SIGTERM', () => fermer('SIGTERM'));
process.on('SIGINT', () => fermer('SIGINT'));

demarrerApi();
relais.listen(PORT, () => journal(`relais à l'écoute sur le port ${PORT}`));
