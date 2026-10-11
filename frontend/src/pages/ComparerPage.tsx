import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Loader2 } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import { CourbesComparees, PanneauGraphique } from '../components/results/Graphiques'
import { useSimulation } from '../state/useSimulation'
import { chargerSimulation } from '../api/simulations'
import type { Execution, ResumeExecution } from '../state/contexte'
import type { Portee, SimulationResult } from '../api/types'
import { FICHE_PAR_ID } from '../catalogue'
import { nomPublic } from '../data/modelesAccueil'
import { compact, decimal, horodatage } from '../utils/format'
import { lignesComparees } from '../utils/comparaison'
import { SCENARIOS } from '../viz/palette'

const LETTRES = ['A', 'B', 'C', 'D'] as const

/** Les libellés du formulaire de paramètres ; une clé inconnue s'affiche telle quelle. */
const LIBELLES: Record<string, string> = {
  t_end: 'Horizon de projection (jours)',
  output_step_days: 'Pas de sortie (jours)',
  beta: 'β — transmission par contact',
  gammaE: 'γE — passage E → I',
  gammaI: 'γI — récupération',
  initial_exposed_per_age: 'E₀ par classe',
  initial_infectious_per_age: 'I₀ par classe',
  initial_recovered_per_age: 'R₀ par classe',
  contact_set: 'Jeu de matrices',
  context: 'Contexte social',
  solver: 'Solveur',
  mobility_rate: 'Mobilité interrégionale',
  gravity_attraction: 'Attraction gravitaire',
  gravity_decay: 'Décroissance avec la distance',
  initial_distribution: 'Répartition initiale',
  seed_region: 'Région du foyer initial',
  regions: 'Paramètres par région',
  distancing_contact_set: 'Jeu de distanciation',
  base_flow_rate: 'Flux entre contextes',
  prevalence_per_age: 'Prévalence par classe',
  reponse_immunitaire: 'Réponse immunitaire',
  profil_exposition: 'Profil d’exposition',
  r: 'r — réplication virale',
  gamma: 'γ — efficacité immunitaire',
  tau: 'τ — retard immunitaire',
  rho: 'ρ — contribution de l’exposition',
  C0: 'C(0) — charge initiale',
  K: 'K — demi-saturation',
  n: 'n — coopérativité de Hill',
  kappa: 'κ — pente du switch',
  C_etoile: 'C* — seuil du switch',
  C0_exp: 'Fond d’exposition',
  T: 'Période du cycle',
  niveau_moy: 'Niveau moyen',
  amp: 'Amplitude',
  t_e: 'Dates des événements',
  sigma: 'σ — largeur d’une impulsion',
  alpha: 'α — adaptation comportementale',
  T_sim: 'Durée de simulation',
  dt: 'Pas de temps',
}

function lisible(valeur: unknown): string {
  if (valeur == null) return '—'
  if (typeof valeur === 'number') return decimal(valeur)
  if (typeof valeur === 'boolean') return valeur ? 'oui' : 'non'
  if (typeof valeur === 'string') return valeur
  if (Array.isArray(valeur)) {
    if (valeur.length === 0) return 'aucun'
    if (valeur.every((v) => typeof v === 'number')) {
      return valeur.every((v) => v === valeur[0])
        ? `${decimal(valeur[0])} pour chacune des ${valeur.length}`
        : valeur.map((v) => decimal(v)).join(' · ')
    }
    return valeur.map(lisible).join(' ; ')
  }
  if (typeof valeur === 'object') {
    return Object.entries(valeur)
      .filter(([, v]) => v != null)
      .map(([cle, v]) => `${LIBELLES[cle] ?? cle} ${lisible(v)}`)
      .join(', ')
  }
  return String(valeur)
}

/** La valeur d'un paramètre ; le jeu de contacts et le contexte, par leur nom plutôt que leur code. */
function parametre(execution: Execution, cle: string): string {
  if (cle === 'contact_set') return execution.contactSetLabel
  if (cle === 'context') return execution.contexteLabel
  return lisible((execution.requete as Record<string, unknown>)[cle])
}

function nomModele(portee: Portee) {
  const fiche = FICHE_PAR_ID[portee]
  return fiche ? nomPublic(fiche) : portee
}

/** Les indicateurs des modèles SEIR, les seuls qui partagent une même trajectoire. */
const INDICATEURS: { label: string; lire: (r: SimulationResult) => string }[] = [
  { label: 'Pic infectieux', lire: (r) => compact(r.kpis.peak_infectious) },
  { label: 'Jour du pic', lire: (r) => `J${Math.round(r.kpis.peak_day)}` },
  { label: 'Incidence cumulée', lire: (r) => compact(r.kpis.cumulative_incidence) },
  {
    label: 'Taux d’attaque',
    lire: (r) => `${r.kpis.attack_rate_percent.toFixed(1).replace('.', ',')} %`,
  },
]

const avecTrajectoire = (e: Execution): e is Execution & { resultat: SimulationResult } =>
  'kpis' in e.resultat && 'curves' in e.resultat

const cellule = 'px-3 py-2 text-left align-top'

/** Deux à quatre simulations d'un même modèle, côte à côte : ce qui change, et ce que ça change. */
export default function ComparerPage() {
  const {
    historique,
    statutHistorique,
    suiteHistorique,
    chargementSuite,
    chargerSuite,
    reessayer,
  } = useSimulation()
  const [modele, setModele] = useState<Portee | null>(null)
  const [choix, setChoix] = useState<number[]>([])
  const [details, setDetails] = useState<Record<number, Execution>>({})
  const [erreurs, setErreurs] = useState<Record<number, string>>({})
  const [tousLesParametres, setTousLesParametres] = useState(false)
  const enVol = useRef(new Set<number>())

  // Les modèles de l'historique, dans l'ordre où ils y apparaissent.
  const parModele = new Map<Portee, ResumeExecution[]>()
  for (const e of historique) parModele.set(e.portee, [...(parModele.get(e.portee) ?? []), e])
  // Par défaut, le plus récent des modèles qui offrent de quoi comparer.
  const actif = modele ?? [...parModele].find(([, liste]) => liste.length >= 2)?.[0] ?? null
  const candidats = actif ? (parModele.get(actif) ?? []) : []

  useEffect(() => {
    for (const id of choix) {
      if (details[id] || erreurs[id] || enVol.current.has(id)) continue
      enVol.current.add(id)
      chargerSimulation(id)
        .then((e) => setDetails((d) => ({ ...d, [id]: e })))
        .catch((e: Error) => setErreurs((x) => ({ ...x, [id]: e.message })))
        .finally(() => enVol.current.delete(id))
    }
  }, [choix, details, erreurs])

  function basculer(id: number) {
    setChoix((c) =>
      c.includes(id) ? c.filter((x) => x !== id) : c.length < LETTRES.length ? [...c, id] : c,
    )
  }

  const scenarios = choix.map((id, i) => ({ id, lettre: LETTRES[i], execution: details[id] }))
  const prets = scenarios.every((s) => s.execution) ? scenarios.map((s) => s.execution) : null

  const cles = prets
    ? [...new Set(prets.flatMap((e) => Object.keys((e.requete as object) ?? {})))]
    : []
  // Comparées sur leur valeur brute : deux listes de même longueur peuvent différer.
  const differentes = prets
    ? cles.filter(
        (cle) =>
          new Set(prets.map((e) => JSON.stringify((e.requete as Record<string, unknown>)[cle])))
            .size > 1,
      )
    : []
  const affichees = tousLesParametres ? cles : differentes

  const trajectoires = prets?.every(avecTrajectoire) ? prets : null
  const series = trajectoires?.map((e, i) => ({
    nom: `Scénario ${LETTRES[i]}`,
    jours: e.resultat.curves.time_days,
    valeurs: e.resultat.curves.I,
  }))

  return (
    <AppShell titre="Comparer les scénarios">
      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight">
          Comparer les scénarios
        </h1>
        <p className="mt-1 max-w-2xl text-[14.5px] text-encre-2">
          Choisissez un modèle, puis deux à quatre de vos simulations : leurs paramètres et leurs
          résultats s’affichent côte à côte.
        </p>

        {statutHistorique === 'chargement' && (
          <div className="flex flex-col items-center gap-3 py-24 text-encre-3">
            <Loader2 size={22} className="animate-spin" />
            <p className="text-[14.5px]">Chargement de vos simulations…</p>
          </div>
        )}
        {statutHistorique === 'echec' && (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <p className="max-w-md text-[14.5px] text-encre-2">
              Vos simulations enregistrées n'ont pas pu être chargées. Réessayez une fois le service
              rétabli.
            </p>
            <button onClick={reessayer} className="btn-secondaire rounded-lg px-4 py-2">
              Réessayer
            </button>
          </div>
        )}

        {statutHistorique === 'pret' && !actif && (
          <p className="mt-6 rounded-xl border border-trait bg-surface p-6 text-[14.5px] text-encre-2">
            Il faut au moins deux simulations d’un même modèle pour les comparer.{' '}
            <Link to="/nouvelle-simulation" className="font-medium text-accent underline">
              Lancer une simulation
            </Link>
          </p>
        )}

        {statutHistorique === 'pret' && actif && (
          <>
            <fieldset className="mt-6">
              <legend className="font-mono text-[11px] tracking-[0.1em] text-encre-3 uppercase">
                Modèle
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {[...parModele].map(([portee, liste]) => (
                  <button
                    key={portee}
                    onClick={() => {
                      setModele(portee)
                      setChoix([])
                    }}
                    disabled={liste.length < 2}
                    aria-pressed={portee === actif}
                    className={`rounded-full border px-3.5 py-1.5 text-[14px] disabled:opacity-50 ${
                      portee === actif
                        ? 'border-accent bg-accent-pale font-medium text-accent'
                        : 'border-trait bg-surface text-encre-2 hover:border-trait-fort'
                    }`}
                  >
                    {nomModele(portee)} <span className="text-encre-3">({liste.length})</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-6">
              <legend className="font-mono text-[11px] tracking-[0.1em] text-encre-3 uppercase">
                Simulations — {choix.length} sur {LETTRES.length} au plus
              </legend>
              <ul className="mt-2 divide-y divide-trait overflow-hidden rounded-xl border border-trait bg-surface">
                {candidats.map((e) => {
                  const rang = choix.indexOf(e.id)
                  return (
                    <li key={e.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-fond">
                        <input
                          type="checkbox"
                          checked={rang >= 0}
                          disabled={rang < 0 && choix.length >= LETTRES.length}
                          onChange={() => basculer(e.id)}
                          className="h-4 w-4 accent-accent"
                        />
                        <span
                          aria-hidden
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[12px] font-semibold ${
                            rang >= 0 ? 'text-white' : 'invisible'
                          }`}
                          style={rang >= 0 ? { background: SCENARIOS[rang].couleur } : undefined}
                        >
                          {rang >= 0 ? LETTRES[rang] : ''}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14.5px] font-medium">
                            {e.contactSetLabel} · {e.contexteLabel}
                          </span>
                          <span className="font-mono text-[12px] text-encre-3">
                            {horodatage.format(e.date)}
                            {e.horizonJours != null ? ` · ${e.horizonJours} jours` : ''}
                          </span>
                        </span>
                        {e.picInfectieux != null && (
                          <span className="shrink-0 text-right">
                            <span className="block font-mono text-[11px] text-encre-3 uppercase">
                              Pic
                            </span>
                            <span className="text-[14.5px] font-semibold">
                              {compact(e.picInfectieux)}
                            </span>
                          </span>
                        )}
                      </label>
                    </li>
                  )
                })}
              </ul>
              {suiteHistorique && (
                <button
                  onClick={chargerSuite}
                  disabled={chargementSuite}
                  className="btn-secondaire mt-3 rounded-lg px-4 py-2"
                >
                  {chargementSuite ? 'Chargement…' : 'Afficher les simulations précédentes'}
                </button>
              )}
            </fieldset>

            {choix.length === 1 && (
              <p className="mt-6 text-[14.5px] text-encre-2">
                Choisissez au moins une autre simulation.
              </p>
            )}
            {scenarios.map(
              (s) =>
                erreurs[s.id] && (
                  <p key={s.id} role="alert" className="mt-4 text-rouge">
                    Scénario {s.lettre} : {erreurs[s.id]}
                  </p>
                ),
            )}
            {choix.length >= 2 && !prets && Object.keys(erreurs).length === 0 && (
              <p role="status" className="mt-6 text-[14.5px] text-encre-3">
                Chargement des résultats…
              </p>
            )}

            {choix.length >= 2 && prets && (
              <section className="mt-8 space-y-6">
                <div className="overflow-x-auto rounded-xl border border-trait bg-surface">
                  <table className="w-full min-w-[36rem] table-fixed text-[14px]">
                    <caption className="px-4 pt-4 pb-2 text-left">
                      <span className="block text-[16.5px] font-semibold tracking-tight">
                        Paramètres
                      </span>
                      <span className="text-[13.5px] text-encre-3">
                        {differentes.length === 0
                          ? 'Les scénarios ont les mêmes paramètres.'
                          : tousLesParametres
                            ? 'Tous les paramètres ; ceux qui diffèrent sont en gras.'
                            : 'Seuls les paramètres qui diffèrent.'}
                      </span>
                    </caption>
                    <thead className="bg-fond">
                      <tr>
                        <th className={`${cellule} w-1/3 font-normal text-encre-3`}>
                          <span className="sr-only">Paramètre</span>
                        </th>
                        {prets.map((e, i) => (
                          <th key={e.id} scope="col" className={cellule}>
                            <span className="flex items-center gap-2">
                              <span
                                aria-hidden
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ background: SCENARIOS[i].couleur }}
                              />
                              Scénario {LETTRES[i]}
                            </span>
                            <Link
                              to={`/resultats/${e.id}`}
                              className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] font-normal text-accent hover:underline"
                            >
                              {horodatage.format(e.date)} <ArrowRight size={12} aria-hidden />
                            </Link>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {affichees.map((cle) => (
                        <tr key={cle} className="border-t border-trait">
                          <th scope="row" className={`${cellule} font-normal text-encre-2`}>
                            {LIBELLES[cle] ?? <span className="font-mono">{cle}</span>}
                          </th>
                          {prets.map((e) => (
                            <td
                              key={e.id}
                              className={`${cellule} tabular-nums ${
                                differentes.includes(cle) ? 'font-semibold' : ''
                              }`}
                            >
                              {parametre(e, cle)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {cles.length > differentes.length && (
                    <div className="border-t border-trait px-4 py-3">
                      <button
                        onClick={() => setTousLesParametres(!tousLesParametres)}
                        aria-pressed={tousLesParametres}
                        className="text-[13.5px] font-medium text-accent hover:underline"
                      >
                        {tousLesParametres
                          ? 'N’afficher que les différences'
                          : `Afficher aussi les ${cles.length - differentes.length} paramètres identiques`}
                      </button>
                    </div>
                  )}
                </div>

                {trajectoires && series && (
                  <>
                    <div className="overflow-x-auto rounded-xl border border-trait bg-surface">
                      <table className="w-full min-w-[36rem] table-fixed text-[14px]">
                        <caption className="px-4 pt-4 pb-2 text-left text-[16.5px] font-semibold tracking-tight">
                          Indicateurs
                        </caption>
                        <thead className="bg-fond">
                          <tr>
                            <th className={`${cellule} w-1/3`}>
                              <span className="sr-only">Indicateur</span>
                            </th>
                            {trajectoires.map((e, i) => (
                              <th key={e.id} scope="col" className={cellule}>
                                Scénario {LETTRES[i]}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {INDICATEURS.map((indicateur) => (
                            <tr key={indicateur.label} className="border-t border-trait">
                              <th scope="row" className={`${cellule} font-normal text-encre-2`}>
                                {indicateur.label}
                              </th>
                              {trajectoires.map((e) => (
                                <td key={e.id} className={`${cellule} font-medium tabular-nums`}>
                                  {indicateur.lire(e.resultat)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <PanneauGraphique
                      titre="Infectieux au fil du temps"
                      sous="Une courbe par scénario, sur leurs horizons respectifs."
                      lignes={lignesComparees(series)}
                      colonnes={[
                        { cle: 'jour', entete: 'Jour' },
                        ...series.map((s) => ({ cle: s.nom, entete: s.nom, format: compact })),
                      ]}
                    >
                      <CourbesComparees series={series} />
                    </PanneauGraphique>
                  </>
                )}

                {!trajectoires && (
                  <p className="text-[14px] text-encre-2">
                    Ce modèle ne déroule pas de trajectoire SEIR commune : ses résultats se lisent
                    sur la page de chaque simulation, ouverte depuis l’en-tête du tableau.
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  )
}
