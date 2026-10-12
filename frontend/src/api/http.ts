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
  timeoutMs?: number
}

export async function requete<T>(url: string, options: Options = {}): Promise<T> {
  const { authentifie = false, headers, timeoutMs = 15000, signal, ...init } = options
  const auth = authentifie ? enTeteAuth() : {}
  const controller = new AbortController()
  const onAbort = () => controller.abort(signal?.reason)
  if (signal?.aborted) onAbort()
  else signal?.addEventListener('abort', onAbort, { once: true })
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const reponse = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { ...headers, ...auth },
    })
    if (!reponse.ok) {
      let detail: unknown = null
      try {
        detail = (await reponse.json())?.detail
      } catch {
        /* réponse non JSON */
      }
      // Un appel parti avant le renouvellement du jeton ne doit pas effacer
      // la nouvelle session lorsqu’il reçoit une réponse tardive.
      if (
        reponse.status === 401 &&
        authentifie &&
        auth.Authorization === enTeteAuth().Authorization
      )
        signalerSessionExpiree()
      throw new ApiError(messageDErreur(detail, reponse.status), reponse.status)
    }
    if (reponse.status === 204) return undefined as T
    return (await reponse.json()) as T
  } catch (e) {
    if (signal?.aborted) throw new DOMException('Requête interrompue', 'AbortError')
    if (e instanceof ApiError) throw e
    throw new ApiError(
      controller.signal.aborted
        ? 'Le serveur met trop de temps à répondre. Réessayez.'
        : 'Impossible de lire la réponse du serveur. Vérifiez votre connexion et réessayez.',
      0,
    )
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', onAbort)
  }
}
