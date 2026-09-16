/**
 * Conservation du jeton de session.
 *
 * Le jeton est gardé dans `localStorage`. Le choix se paie : un script injecté
 * dans la page pourrait le lire, ce qu'un cookie `HttpOnly` empêcherait. Il est
 * retenu ici parce qu'il se comporte de façon identique en développement
 * (Vite sur 5173, proxy vers 8000) et en production (build servi par FastAPI
 * sous /app/), sans domaine de cookie à accorder ni jeton anti-CSRF à gérer.
 * Le jour où la plateforme manipulera des données nominatives, la bascule vers
 * un cookie `HttpOnly; Secure; SameSite=Lax` se fait dans ce seul fichier plus
 * la route de connexion côté API.
 *
 * La copie en mémoire évite un accès au stockage à chaque requête et garde la
 * valeur utilisable en navigation privée, où l'écriture peut échouer.
 */

const CLE = 'epimap.jeton'

function lireStockage(): string | null {
  try {
    return localStorage.getItem(CLE)
  } catch {
    return null
  }
}

let enMemoire: string | null = lireStockage()

/** Prévenus quand le serveur refuse le jeton : l'interface doit se remettre en visiteur. */
const abonnes = new Set<() => void>()

export function lireJeton(): string | null {
  return enMemoire
}

export function poserJeton(jeton: string | null): void {
  enMemoire = jeton
  try {
    if (jeton) localStorage.setItem(CLE, jeton)
    else localStorage.removeItem(CLE)
  } catch {
    /* navigation privée : la session ne survivra pas au rechargement */
  }
}

/** En-tête d'autorisation, vide s'il n'y a pas de session. */
export function enTeteAuth(): Record<string, string> {
  return enMemoire ? { Authorization: `Bearer ${enMemoire}` } : {}
}

export function surSessionExpiree(rappel: () => void): () => void {
  abonnes.add(rappel)
  return () => abonnes.delete(rappel)
}

/**
 * Appelé lorsque l'API répond 401 à une requête authentifiée : le jeton est
 * expiré ou révoqué. On l'efface tout de suite pour ne pas laisser
 * l'application dans un état « connecté » que le serveur ne reconnaît plus.
 */
export function signalerSessionExpiree(): void {
  poserJeton(null)
  abonnes.forEach((rappel) => rappel())
}
