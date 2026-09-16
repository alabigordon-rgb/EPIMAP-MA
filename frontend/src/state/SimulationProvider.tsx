import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ApiError,
  chargerMetadonnees,
  chargerRegions,
  lancerSimulationNationale,
  lancerSimulationRegionale,
} from '../api/client'
import type { ModelMetadata, ReferenceRegions } from '../api/types'
import {
  Contexte,
  ecrireHistorique,
  lireHistorique,
  MAX_HISTORIQUE,
  type EtatCalcul,
  type Execution,
  type RequeteSimulation,
  type StatutApi,
} from './contexte'

interface SimulationProviderProps {
  /** Compte propriétaire de l'historique ; `null` en visiteur. */
  email: string | null
  children: ReactNode
}

/**
 * Le fournisseur est remonté par App à chaque changement de compte (via `key`).
 * L'historique se lit donc en initialisation paresseuse plutôt que dans un
 * effet : c'est la réponse idiomatique à « réinitialiser un état quand une
 * entrée change », et cela supprime un rendu en cascade.
 */
export function SimulationProvider({ email, children }: SimulationProviderProps) {
  const [metadonnees, setMetadonnees] = useState<ModelMetadata | null>(null)
  const [regions, setRegions] = useState<ReferenceRegions | null>(null)
  const [erreurMetadonnees, setErreurMetadonnees] = useState<string | null>(null)
  const [statutApi, setStatutApi] = useState<StatutApi>('verification')
  const [tentative, setTentative] = useState(0)
  const [etat, setEtat] = useState<EtatCalcul>('inactif')
  const [erreur, setErreur] = useState<string | null>(null)
  const [historique, setHistorique] = useState<Execution[]>(() => lireHistorique(email))
  const [courantId, setCourantId] = useState<string | null>(
    () => lireHistorique(email)[0]?.id ?? null,
  )

  // Seul effet restant : un appel réseau, c'est-à-dire une vraie
  // synchronisation avec un système externe. Les états ne sont posés qu'une
  // fois la promesse résolue, donc jamais pendant le rendu de l'effet.
  useEffect(() => {
    let annule = false
    // Les deux référentiels sont publics et se chargent ensemble : c'est le
    // statut de l'API qui en dépend, et la modale a besoin des deux pour
    // proposer les deux échelles.
    Promise.all([chargerMetadonnees(), chargerRegions()])
      .then(([m, r]) => {
        if (annule) return
        setMetadonnees(m)
        setRegions(r)
        setErreurMetadonnees(null)
        setStatutApi('connecte')
      })
      .catch((e: unknown) => {
        if (annule) return
        setErreurMetadonnees(e instanceof ApiError ? e.message : 'Erreur inattendue.')
        setStatutApi('injoignable')
      })
    return () => {
      annule = true
    }
  }, [tentative])

  // Le passage en « vérification » appartient au geste, pas à l'effet :
  // le poser dans l'effet relancerait un rendu pour rien.
  const reessayer = useCallback(() => {
    setStatutApi('verification')
    setTentative((n) => n + 1)
  }, [])

  const lancer = useCallback(
    async (requete: RequeteSimulation) => {
      setEtat('calcul')
      setErreur(null)
      try {
        const resultat =
          requete.portee === 'regional'
            ? await lancerSimulationRegionale(requete.payload)
            : await lancerSimulationNationale(requete.payload)
        const execution: Execution = {
          id: `sim-${Date.now()}`,
          date: new Date(),
          portee: requete.portee,
          requete: requete.payload,
          resultat,
        }
        setHistorique((h) => {
          const suivant = [execution, ...h].slice(0, MAX_HISTORIQUE)
          if (email) ecrireHistorique(email, suivant)
          return suivant
        })
        setCourantId(execution.id)
        setEtat('pret')
        return resultat
      } catch (e: unknown) {
        setErreur(e instanceof ApiError ? e.message : 'Erreur inattendue pendant la simulation.')
        setEtat('erreur')
        return null
      }
    },
    [email],
  )

  const selectionner = useCallback((id: string) => setCourantId(id), [])

  const reinitialiser = useCallback(() => {
    setEtat('inactif')
    setErreur(null)
  }, [])

  const courante = useMemo(
    () => historique.find((e) => e.id === courantId) ?? null,
    [historique, courantId],
  )

  const valeur = useMemo(
    () => ({
      metadonnees,
      regions,
      erreurMetadonnees,
      statutApi,
      etat,
      erreur,
      courante,
      historique,
      lancer,
      reessayer,
      selectionner,
      reinitialiser,
    }),
    [
      metadonnees,
      regions,
      erreurMetadonnees,
      statutApi,
      etat,
      erreur,
      courante,
      historique,
      lancer,
      reessayer,
      selectionner,
      reinitialiser,
    ],
  )

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>
}
