import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ApiError, chargerMetadonnees, chargerRegions } from '../api/client'
import { attendreLaTache, deposerSimulation } from '../api/taches'
import { chargerSimulation, listerSimulations, supprimerSimulation } from '../api/simulations'
import type { EtatTacheReponse, ModelMetadata, ReferenceRegions } from '../api/types'
import {
  Contexte,
  type EtatCalcul,
  type Execution,
  type RequeteSimulation,
  type ResumeExecution,
  type StatutApi,
  type StatutHistorique,
} from './contexte'

interface SimulationProviderProps {
  /** Compte propriétaire de l'historique ; `null` en visiteur. */
  email: string | null
  children: ReactNode
}

/**
 * Le fournisseur est remonté par App à chaque changement de compte (via `key`),
 * ce qui garantit qu'aucun résultat ne survit à une déconnexion.
 *
 * L'historique vient du serveur. Il ne peut donc plus être connu au premier
 * rendu : `statutHistorique` distingue « en route », « prêt » et « échec »,
 * trois situations qui mènent à trois écrans différents.
 */
export function SimulationProvider({ email, children }: SimulationProviderProps) {
  const [metadonnees, setMetadonnees] = useState<ModelMetadata | null>(null)
  const [regions, setRegions] = useState<ReferenceRegions | null>(null)
  const [erreurMetadonnees, setErreurMetadonnees] = useState<string | null>(null)
  const [statutApi, setStatutApi] = useState<StatutApi>('verification')
  const [tentative, setTentative] = useState(0)
  const [etat, setEtat] = useState<EtatCalcul>('inactif')
  const [erreur, setErreur] = useState<string | null>(null)
  const [avancement, setAvancement] = useState<EtatTacheReponse | null>(null)
  const [historique, setHistorique] = useState<ResumeExecution[]>([])
  const [courante, setCourante] = useState<Execution | null>(null)
  // Un visiteur sans compte n'a pas d'historique à attendre.
  const [statutHistorique, setStatutHistorique] = useState<StatutHistorique>(
    email ? 'chargement' : 'pret',
  )

  // Référentiels publics : la modale a besoin des deux pour proposer les deux
  // échelles, et c'est leur réponse qui dit si l'API est joignable.
  useEffect(() => {
    let annule = false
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

  // Historique du compte, puis le détail de la plus récente : le tableau de
  // bord ouvre directement sur la dernière simulation, courbes comprises.
  useEffect(() => {
    if (!email) return
    let annule = false
    listerSimulations()
      .then(async (liste) => {
        if (annule) return
        setHistorique(liste)
        const detail = liste.length ? await chargerSimulation(liste[0].id) : null
        if (annule) return
        setCourante(detail)
        setStatutHistorique('pret')
      })
      .catch(() => {
        // La panne elle-même est déjà signalée par la bannière ; ce qui compte
        // ici est de ne pas faire passer un historique injoignable pour vide.
        if (!annule) setStatutHistorique('echec')
      })
    return () => {
      annule = true
    }
  }, [email, tentative])

  const reessayer = useCallback(() => {
    // Le passage en « vérification » appartient au geste, pas à l'effet :
    // le poser dans l'effet relancerait un rendu pour rien.
    setStatutApi('verification')
    setTentative((n) => n + 1)
  }, [])

  const lancer = useCallback(async (requete: RequeteSimulation) => {
    setEtat('calcul')
    setErreur(null)
    setAvancement(null)

    try {
      // Le serveur inscrit la simulation dans une file et rend un identifiant :
      // il n'y a plus d'attente dans la requête, mais un sondage.
      const depot = await deposerSimulation(requete.portee, requete.payload)
      const final = await attendreLaTache(depot.job_id, setAvancement)

      if (final.status !== 'terminee' || final.simulation_id === null) {
        setErreur(final.error ?? "La simulation n'a pas abouti.")
        setEtat('erreur')
        return null
      }

      // Le résultat ne transite pas par la file : il est en base, sous
      // l'identifiant que la tâche renvoie.
      const execution = await chargerSimulation(final.simulation_id)
      setCourante(execution)
      setHistorique((h) => [execution, ...h])
      setEtat('pret')
      return execution.resultat
    } catch (e: unknown) {
      setErreur(e instanceof ApiError ? e.message : 'Erreur inattendue pendant la simulation.')
      setEtat('erreur')
      return null
    } finally {
      setAvancement(null)
    }
  }, [])

  const selectionner = useCallback(
    (id: number) => {
      if (courante?.id === id) return
      chargerSimulation(id)
        .then(setCourante)
        .catch((e: unknown) => {
          setErreur(
            e instanceof ApiError ? e.message : "Cette simulation n'a pas pu être rouverte.",
          )
        })
    },
    [courante?.id],
  )

  const supprimer = useCallback(
    async (id: number) => {
      try {
        await supprimerSimulation(id)
      } catch (e: unknown) {
        setErreur(e instanceof ApiError ? e.message : "La suppression n'a pas abouti.")
        return
      }
      const restant = historique.filter((e) => e.id !== id)
      setHistorique(restant)
      if (courante?.id !== id) return
      // La simulation affichée vient de disparaître : on ouvre la suivante,
      // plutôt que de laisser la page de résultats sur un vide.
      if (restant.length === 0) {
        setCourante(null)
        return
      }
      chargerSimulation(restant[0].id)
        .then(setCourante)
        .catch(() => setCourante(null))
    },
    [historique, courante?.id],
  )

  const reinitialiser = useCallback(() => {
    setEtat('inactif')
    setErreur(null)
    setAvancement(null)
  }, [])

  const valeur = useMemo(
    () => ({
      metadonnees,
      regions,
      erreurMetadonnees,
      statutApi,
      etat,
      avancement,
      erreur,
      courante,
      historique,
      statutHistorique,
      lancer,
      reessayer,
      selectionner,
      supprimer,
      reinitialiser,
    }),
    [
      metadonnees,
      regions,
      erreurMetadonnees,
      statutApi,
      etat,
      avancement,
      erreur,
      courante,
      historique,
      statutHistorique,
      lancer,
      reessayer,
      selectionner,
      supprimer,
      reinitialiser,
    ],
  )

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>
}
