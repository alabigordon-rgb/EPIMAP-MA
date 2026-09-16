import type { MatriceContacts, ModelMetadata, SimulationRequest, SimulationResult } from './types'
import { requete } from './http'

export { ApiError } from './http'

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

/** Seul appel exigeant un compte : c'est celui qui consomme du calcul. */
export function lancerSimulationNationale(payload: SimulationRequest): Promise<SimulationResult> {
  return requete<SimulationResult>('/api/v1/national/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    authentifie: true,
  })
}
