import { useEffect, useState } from 'react'
import { requete } from './http'
import type { Portee } from './types'

/** Pour chaque modèle : peut-il être lancé ? L'administration en décide. */
export type Disponibilite = Partial<Record<Portee, boolean>>

export function chargerDisponibilite() {
  return requete<Disponibilite>('/api/v1/models/availability')
}

export function changerDisponibilite(portee: Portee, ouvert: boolean) {
  return requete<Disponibilite>(`/api/v1/admin/models/${portee}`, {
    method: 'PUT',
    authentifie: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled: ouvert }),
  })
}

/**
 * La disponibilité, ou `null` tant qu'elle n'est pas connue. Un échec de lecture
 * laisse tout ouvert : le serveur refusera de toute façon un modèle fermé.
 */
export function useDisponibilite(): Disponibilite | null {
  const [disponibilite, setDisponibilite] = useState<Disponibilite | null>(null)
  useEffect(() => {
    let actif = true
    chargerDisponibilite()
      .then((d) => {
        if (actif) setDisponibilite(d)
      })
      .catch(() => {})
    return () => {
      actif = false
    }
  }, [])
  return disponibilite
}
