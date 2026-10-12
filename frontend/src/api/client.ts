import type { MatriceContacts, ModelMetadata, ReferenceRegions, ResultatsAeriens } from './types'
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

/** Les 12 régions et leurs sources. Public, comme les matrices de contacts. */
export function chargerRegions(): Promise<ReferenceRegions> {
  return requete<ReferenceRegions>('/api/v1/regional/regions')
}

export function chargerResultatsAeriens(): Promise<ResultatsAeriens> {
  return requete<ResultatsAeriens>('/api/v1/airborne-transmission/results')
}
