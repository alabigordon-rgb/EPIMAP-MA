import { requete } from './http'

export interface Publication {
  id: number
  title: string
  authors: string
  /** La revue ou la conférence. */
  venue: string
  year: number
  url: string
}

export type SaisiePublication = Omit<Publication, 'id'>

const enTetesJson = { 'Content-Type': 'application/json' }

/** Publiques : l'accueil les affiche, les plus récentes d'abord. */
export function chargerPublications() {
  return requete<Publication[]>('/api/v1/publications')
}

export function ajouterPublication(saisie: SaisiePublication) {
  return requete<Publication>('/api/v1/admin/publications', {
    method: 'POST',
    authentifie: true,
    headers: enTetesJson,
    body: JSON.stringify(saisie),
  })
}

export function modifierPublication(id: number, saisie: SaisiePublication) {
  return requete<Publication>(`/api/v1/admin/publications/${id}`, {
    method: 'PUT',
    authentifie: true,
    headers: enTetesJson,
    body: JSON.stringify(saisie),
  })
}

export function supprimerPublication(id: number) {
  return requete<void>(`/api/v1/admin/publications/${id}`, {
    method: 'DELETE',
    authentifie: true,
  })
}
