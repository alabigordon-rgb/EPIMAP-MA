import { enTeteAuth, signalerSessionExpiree } from '../auth/jeton'

/** Erreur d'API porteuse du code HTTP, pour distinguer 422 (saisie) de 500 (modèle). */
export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/**
 * FastAPI renvoie `detail` soit en texte, soit — pour les erreurs de validation
 * Pydantic — en tableau d'objets. On ramène les deux à un message lisible,
 * plutôt que d'afficher « [object Object] » à l'utilisateur.
 */
function messageDErreur(detail: unknown, status: number): string {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const lignes = detail.map((item) => {
      if (typeof item !== 'object' || item === null) return String(item)
      const e = item as { loc?: unknown[]; msg?: string }
      const champ = Array.isArray(e.loc) ? e.loc.filter((p) => p !== 'body').join('.') : ''
      return champ ? `${champ} : ${e.msg ?? 'valeur invalide'}` : (e.msg ?? 'valeur invalide')
    })
    return lignes.join('\n')
  }
  return `Le serveur a répondu ${status}.`
}

interface Options extends RequestInit {
  /** Joint le jeton de session ; un 401 en réponse met fin à la session locale. */
  authentifie?: boolean
}

export async function requete<T>(url: string, options: Options = {}): Promise<T> {
  const { authentifie = false, headers, ...init } = options

  let reponse: Response
  try {
    reponse = await fetch(url, {
      ...init,
      headers: { ...headers, ...(authentifie ? enTeteAuth() : {}) },
    })
  } catch {
    throw new ApiError(
      "Impossible de joindre le serveur. Vérifiez que l'API est démarrée (uvicorn app.main:app).",
      0,
    )
  }

  if (!reponse.ok) {
    let detail: unknown = null
    try {
      detail = (await reponse.json())?.detail
    } catch {
      /* corps non JSON : on garde le message générique */
    }
    // Un 401 sur un appel authentifié signifie que le jeton conservé ne vaut
    // plus rien : on repasse en visiteur sans attendre le prochain chargement.
    if (reponse.status === 401 && authentifie) signalerSessionExpiree()
    throw new ApiError(messageDErreur(detail, reponse.status), reponse.status)
  }

  // Un 204 n'a pas de corps : appeler .json() dessus lèverait. C'est la
  // réponse normale d'une suppression réussie.
  if (reponse.status === 204) return undefined as T

  return (await reponse.json()) as T
}
