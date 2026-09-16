import type {
  MatriceContacts,
  ModelMetadata,
  ReferenceRegions,
  RegionalSimulationRequest,
  SimulationRequest,
  SimulationResult,
} from './types'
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

/** Les 12 régions et leurs sources. Public, comme les matrices de contacts. */
export function chargerRegions(): Promise<ReferenceRegions> {
  return requete<ReferenceRegions>('/api/v1/regional/regions')
}

export function lancerSimulationRegionale(
  payload: RegionalSimulationRequest,
): Promise<SimulationResult> {
  return requete<SimulationResult>('/api/v1/regional/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    authentifie: true,
  })
}
