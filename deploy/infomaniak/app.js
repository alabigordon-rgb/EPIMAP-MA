/** Relais HTTP du site Node.js Infomaniak vers une unique API Python privée. */
'use strict';

const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, spawnSync } = require('child_process');

const RACINE = __dirname;
const PROJET = path.resolve(RACINE, '..', '..');
const PYTHON = path.join(RACINE, 'venv', 'bin', 'python');
const EXECUTER = path.join(RACINE, 'executer.py');
const PORT = Number(process.env.PORT || 3000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT doit être un entier entre 1 et 65535.');
}

// Arrêter immédiatement une installation incomplète, sans boucle de relance.
const controle = spawnSync(PYTHON, [EXECUTER, 'check'], {
  cwd: PROJET,
  stdio: 'inherit',
  timeout: 30000,
});
if (controle.error || controle.status !== 0) {
  console.error('Installation invalide. Exécuter sh deploy/infomaniak/installer.sh.',
    controle.error ? controle.error.message : 'Consulter le message ci-dessus.');
  process.exit(1);
}

// Un chemin sous /home/clients/<id>/sites/... dépasse facilement la limite
// Linux de 107 octets. Le répertoire temporaire est privé et propre au relais.
process.umask(0o077);
const TEMPORAIRE = fs.mkdtempSync(path.join(os.tmpdir(), 'epimap-'));
fs.chmodSync(TEMPORAIRE, 0o700);
const SOCKET = path.join(TEMPORAIRE, 'api.sock');
if (Buffer.byteLength(SOCKET) > 107) {
  fs.rmdirSync(TEMPORAIRE);
  throw new Error('TMPDIR trop long pour une socket Unix ; utiliser /tmp.');
}
const INDISPONIBLE = JSON.stringify({
  detail: 'Le service de calcul démarre. Réessayez dans quelques secondes.',
});
let api = null;
let arrets = 0;
let onFerme = false;
let relance = null;
let codeSortie = 0;

function journal(...args) {
  console.log(new Date().toISOString(), ...args);
}

function nettoyer() {
  try { fs.unlinkSync(SOCKET); } catch (err) {
    if (err.code !== 'ENOENT') journal('Nettoyage socket :', err.message);
  }
  try { fs.rmdirSync(TEMPORAIRE); } catch (err) {
    if (err.code !== 'ENOENT') journal('Nettoyage temporaire :', err.message);
  }
}
process.on('exit', nettoyer);

function demarrerApi() {
  if (onFerme) return;
  try { fs.unlinkSync(SOCKET); } catch (err) {
    if (err.code !== 'ENOENT') return fermer('socket inaccessible', 1);
  }
  const debut = Date.now();
  api = spawn(PYTHON, [EXECUTER, 'uvicorn', 'app.main:app',
    '--uds', SOCKET, '--workers', '1', '--loop', 'asyncio', '--http', 'h11',
    '--proxy-headers', '--forwarded-allow-ips', '*',
    '--timeout-graceful-shutdown', '5'], {
    cwd: PROJET,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  api.on('error', (err) => journal('Impossible de lancer Python :', err.message));
  // close est aussi émis si spawn échoue, contrairement à exit.
  api.on('close', (code, signal) => {
    api = null;
    if (onFerme) return process.exit(codeSortie);
    if (Date.now() - debut > 60000) arrets = 0;
    arrets += 1;
    if (arrets > 10) return fermer('Trop de pannes consécutives de Python', 1);
    const attente = Math.min(30000, 1000 * 2 ** (arrets - 1));
    journal(`API arrêtée (${code || signal}) ; relance dans ${attente / 1000}s`);
    relance = setTimeout(demarrerApi, attente);
  });
  journal(`API lancée (pid ${api.pid})`);
}

const relais = http.createServer((requete, reponse) => {
  const headers = { ...requete.headers };
  // Uvicorn ne reçoit que le trafic de cette socket privée. Ne lui transmettre
  // des en-têtes clients fiables que si le proxy Infomaniak les réécrit.
  const confiance = process.env.EPIMAP_TRUST_PROXY === '1';
  if (!confiance || !headers['x-forwarded-for']) {
    headers['x-forwarded-for'] = requete.socket.remoteAddress || '127.0.0.1';
  }
  if (!confiance || !headers['x-forwarded-proto']) headers['x-forwarded-proto'] = 'http';
  const amont = http.request({
    socketPath: SOCKET,
    path: requete.url,
    method: requete.method,
    headers,
  }, (amontRep) => {
    reponse.writeHead(amontRep.statusCode, amontRep.headers);
    amontRep.on('error', () => reponse.destroy());
    amontRep.pipe(reponse);
  });
  amont.on('error', (err) => {
    if (reponse.destroyed) return;
    journal('Relais impossible :', err.code || err.message);
    if (reponse.headersSent) return reponse.destroy();
    reponse.writeHead(503, {
      'Content-Type': 'application/json', 'Retry-After': '5', 'Cache-Control': 'no-store',
    });
    reponse.end(INDISPONIBLE);
  });
  requete.on('aborted', () => amont.destroy());
  requete.on('error', () => amont.destroy());
  reponse.on('close', () => { if (!reponse.writableFinished) amont.destroy(); });
  requete.pipe(amont);
});
relais.requestTimeout = 120000;
relais.headersTimeout = 65000;

function fermer(raison, code = 0) {
  if (onFerme) return;
  onFerme = true;
  codeSortie = code;
  clearTimeout(relance);
  journal(`${raison} : arrêt`);
  relais.close();
  if (!api) return process.exit(codeSortie);
  api.kill('SIGTERM');
  // Les calculs dans un thread peuvent retarder la sortie Python : ne jamais
  // laisser le fils orphelin après l'arrêt normal du relais.
  setTimeout(() => {
    if (api) api.kill('SIGKILL');
    relais.closeAllConnections();
  }, 10000).unref();
}
process.on('SIGTERM', () => fermer('SIGTERM'));
process.on('SIGINT', () => fermer('SIGINT'));
relais.on('error', (err) => fermer(err.message, 1));
// Ne lancer Python qu'une fois le port obtenu (pas d'orphelin sur EADDRINUSE).
relais.listen(PORT, '0.0.0.0', () => {
  journal(`Relais à l'écoute sur le port ${PORT}`);
  demarrerApi();
});
