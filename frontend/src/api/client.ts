import type { MatriceContacts, ModelMetadata, SimulationRequest, SimulationResult } from './types'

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

async function requete<T>(url: string, init?: RequestInit): Promise<T> {
  let reponse: Response
  try {
    reponse = await fetch(url, init)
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
    throw new ApiError(messageDErreur(detail, reponse.status), reponse.status)
  }

  return (await reponse.json()) as T
}

export function chargerMetadonnees(): Promise<ModelMetadata> {
  return requete<ModelMetadata>('/api/v1/model/metadata')
}

export function chargerMatriceContacts(
  contactSet: string,
  context: string,
): Promise<MatriceContacts> {
  const params = new URLSearchParams({ contact_set: contactSet, context })
  return requete<MatriceContacts>(`/api/v1/contacts?${params}`)
}

export function lancerSimulationNationale(payload: SimulationRequest): Promise<SimulationResult> {
  return requete<SimulationResult>('/api/v1/national/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}
