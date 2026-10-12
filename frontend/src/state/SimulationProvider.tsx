import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ApiError, chargerMetadonnees, chargerRegions } from '../api/client'
import { requete } from '../api/http'
import { attendreLaTache, deposerSimulation } from '../api/taches'
import { chargerSimulation, chargerPageSimulations, supprimerSimulation } from '../api/simulations'
import type { EtatTacheReponse, ModelMetadata, ReferenceRegions } from '../api/types'
import {
  Contexte,
  type ContexteSimulation,
  type EtatCalcul,
  type Execution,
  type RequeteSimulation,
  type ResumeExecution,
  type StatutApi,
  type StatutHistorique,
} from './contexte'

const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Une erreur est survenue. Réessayez.'

export function SimulationProvider({
  email,
  children,
}: {
  email: string | null
  children: ReactNode
}) {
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
  const [statutHistorique, setStatutHistorique] = useState<StatutHistorique>(
    email ? 'chargement' : 'pret',
  )
  const [detail, setDetail] = useState<ContexteSimulation['detail']>(null)
  const [suiteHistorique, setSuiteHistorique] = useState<string | null>(null)
  const [chargementSuite, setChargementSuite] = useState(false)
  const [erreurHistorique, setErreurHistorique] = useState<string | null>(null)
  const detailController = useRef<AbortController | null>(null)
  const calculController = useRef<AbortController | null>(null)
  const suiteController = useRef<AbortController | null>(null)
  const pendingKey = `epimap.tache.${email ?? 'visiteur'}`

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([chargerMetadonnees(), chargerRegions()])
      .then(([m, r]) => {
        if (!controller.signal.aborted) {
          setMetadonnees(m)
          setRegions(r)
          setErreurMetadonnees(null)
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setErreurMetadonnees(message(e))
      })
    const verifier = () =>
      // Rester sous /api évite les anciennes redirections de l'hébergement
      // sur /health. Une sonde doit toujours interroger l'état courant.
      requete('/api/v1/health', { signal: controller.signal, cache: 'no-store' })
        .then(() => {
          if (!controller.signal.aborted) setStatutApi('connecte')
        })
        .catch(() => {
          if (!controller.signal.aborted) setStatutApi('injoignable')
        })
    void verifier()
    const interval = setInterval(verifier, 30000)
    return () => {
      controller.abort()
      clearInterval(interval)
    }
  }, [tentative])

  useEffect(() => {
    if (!email) return
    const controller = new AbortController()
    chargerPageSimulations(undefined, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return
        setHistorique(page.items)
        setSuiteHistorique(page.nextCursor)
        setErreurHistorique(null)
        setStatutHistorique('pret')
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setStatutHistorique('echec')
          setErreurHistorique(message(e))
        }
      })
    return () => controller.abort()
  }, [email, tentative])

  const reessayer = useCallback(() => {
    setStatutApi('verification')
    setTentative((n) => n + 1)
  }, [])

  const chargerSuite = useCallback(async () => {
    if (!suiteHistorique || suiteController.current) return
    const controller = new AbortController()
    suiteController.current = controller
    setChargementSuite(true)
    try {
      const page = await chargerPageSimulations(suiteHistorique, controller.signal)
      if (controller.signal.aborted) return
      setHistorique((h) => [...h, ...page.items.filter((e) => !h.some((old) => old.id === e.id))])
      setSuiteHistorique(page.nextCursor)
      setErreurHistorique(null)
    } catch (e) {
      if (!controller.signal.aborted) setErreurHistorique(message(e))
    } finally {
      suiteController.current = null
      if (!controller.signal.aborted) setChargementSuite(false)
    }
  }, [suiteHistorique])

  const suivre = useCallback(
    async (jobId: string, controller: AbortController) => {
      try {
        const final = await attendreLaTache(jobId, setAvancement, controller.signal)
        controller.signal.throwIfAborted()
        if (final.status !== 'terminee' || final.simulation_id == null) {
          try {
            localStorage.removeItem(pendingKey)
          } catch {
            /* stockage indisponible */
          }
          throw new Error(final.error ?? "Le calcul n'a pas abouti.")
        }
        const execution = await chargerSimulation(final.simulation_id, controller.signal)
        controller.signal.throwIfAborted()
        setCourante(execution)
        setDetail({ id: execution.id, statut: 'pret' })
        setHistorique((h) => [execution, ...h.filter((e) => e.id !== execution.id)])
        setEtat('pret')
        try {
          localStorage.removeItem(pendingKey)
        } catch {
          /* stockage indisponible */
        }
        return execution.resultat
      } catch (e) {
        if (controller.signal.aborted) return null
        if (e instanceof ApiError && e.status === 404) {
          try {
            localStorage.removeItem(pendingKey)
          } catch {
            /* stockage indisponible */
          }
        }
        setErreur(message(e))
        setEtat('erreur')
        return null
      } finally {
        if (calculController.current === controller) calculController.current = null
        if (!controller.signal.aborted) setAvancement(null)
      }
    },
    [pendingKey],
  )

  const lancer = useCallback(
    async (request: RequeteSimulation) => {
      if (calculController.current) return null
      const controller = new AbortController()
      calculController.current = controller
      setEtat('calcul')
      setErreur(null)
      setAvancement(null)
      try {
        const depot = await deposerSimulation(request.portee, request.payload, controller.signal)
        try {
          localStorage.setItem(
            pendingKey,
            JSON.stringify({ jobId: depot.job_id, created: Date.now() }),
          )
        } catch {
          /* stockage indisponible */
        }
        return await suivre(depot.job_id, controller)
      } catch (e) {
        if (!controller.signal.aborted) {
          setErreur(message(e))
          setEtat('erreur')
        }
        calculController.current = null
        return null
      }
    },
    [pendingKey, suivre],
  )

  useEffect(() => {
    if (!email || calculController.current) return
    try {
      const pending = JSON.parse(localStorage.getItem(pendingKey) ?? 'null') as {
        jobId: string
        created: number
      } | null
      if (
        pending &&
        typeof pending.jobId === 'string' &&
        Date.now() - pending.created < 16 * 60 * 1000
      ) {
        const controller = new AbortController()
        calculController.current = controller
        queueMicrotask(() => {
          if (controller.signal.aborted) return
          setEtat('calcul')
          setErreur(null)
          void suivre(pending.jobId, controller)
        })
      } else {
        localStorage.removeItem(pendingKey)
      }
    } catch {
      /* stockage indisponible */
    }
  }, [email, pendingKey, suivre, tentative])

  const selectionner = useCallback((id: number) => {
    detailController.current?.abort()
    const controller = new AbortController()
    detailController.current = controller
    setDetail({ id, statut: 'chargement' })
    chargerSimulation(id, controller.signal)
      .then((execution) => {
        if (controller.signal.aborted) return
        setCourante(execution)
        setDetail({ id, statut: 'pret' })
      })
      .catch((e) => {
        if (!controller.signal.aborted) setDetail({ id, statut: 'echec', erreur: message(e) })
      })
  }, [])

  const supprimer = useCallback(
    async (id: number) => {
      try {
        await supprimerSimulation(id)
        setHistorique((h) => h.filter((e) => e.id !== id))
        if (courante?.id === id) {
          detailController.current?.abort()
          setCourante(null)
          setDetail(null)
        }
        setErreurHistorique(null)
      } catch (e) {
        setErreurHistorique(message(e))
      }
    },
    [courante],
  )

  const reinitialiser = useCallback(() => {
    if (calculController.current) return
    setEtat('inactif')
    setErreur(null)
    setAvancement(null)
  }, [])
  useEffect(
    () => () => {
      detailController.current?.abort()
      calculController.current?.abort()
      suiteController.current?.abort()
      detailController.current = null
      calculController.current = null
      suiteController.current = null
    },
    [],
  )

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
      detail,
      suiteHistorique,
      chargementSuite,
      erreurHistorique,
      lancer,
      reessayer,
      selectionner,
      supprimer,
      reinitialiser,
      chargerSuite,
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
      detail,
      suiteHistorique,
      chargementSuite,
      erreurHistorique,
      lancer,
      reessayer,
      selectionner,
      supprimer,
      reinitialiser,
      chargerSuite,
    ],
  )
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>
}
