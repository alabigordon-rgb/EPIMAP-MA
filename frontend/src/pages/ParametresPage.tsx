import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Loader2, RotateCcw } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import Infographie from '../components/Infographie'
import { useSimulation } from '../state/useSimulation'
import { FICHE_PAR_ID, porteeUtilisable } from '../catalogue'
import { nomPublic } from '../data/modelesAccueil'
import type {
  ContactSet,
  EtatTacheReponse,
  JeuDistanciation,
  Portee,
  ProfilExposition,
  RepartitionInitiale,
  ReponseImmunitaire,
  SimulationRequest,
  Solver,
  SurchargeRegion,
  ViralDynamicsRequest,
} from '../api/types'
import { compact } from '../utils/format'

/**
 * Réglages propres à l'échelle régionale.
 *
 * `surcharges` porte ce que l'utilisateur renseigne région par région. Une
 * valeur `null` veut dire « je ne sais pas » et laisse le modèle national
 * décider : c'est l'inverse d'un zéro, qui serait une affirmation.
 */
interface ReglagesRegionaux {
  mobility_rate: number
  gravity_decay: number
  initial_distribution: RepartitionInitiale
  seed_region: string
  surcharges: Record<string, { beta: number | null; mobility: number | null }>
}

/** Les champs numériques du modèle viral : tous, sauf les deux choix et les dates. */
type CleViral = Exclude<
  keyof ViralDynamicsRequest,
  'reponse_immunitaire' | 'profil_exposition' | 't_e'
>

/** Plafond du serveur : au-delà, la grille des seize scénarios prendrait trop longtemps. */
const VIRAL_MAX_PAS = 100_000

/* ─── petits éléments de formulaire ─────────────────────────────────────── */

function Champ({
  label,
  aide,
  unite,
  children,
}: {
  label: string
  aide?: string
  unite?: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="block text-[14px] font-medium text-encre">{label}</span>
      <div className="mt-1 flex items-center gap-2">
        <div className="flex-1">{children}</div>
        {unite && <span className="font-mono text-[12.5px] text-encre-3">{unite}</span>}
      </div>
      {aide && <span className="mt-1 block text-[12.5px] leading-snug text-encre-3">{aide}</span>}
    </label>
  )
}

const classeSaisie =
  'w-full rounded-md border border-trait bg-surface px-2.5 py-1.5 text-sm text-encre ' +
  'outline-none transition-colors focus:border-accent'

function Nombre({
  valeur,
  onChange,
  min,
  max,
  pas = 'any',
}: {
  valeur: number
  onChange: (v: number) => void
  min?: number
  max?: number
  pas?: number | 'any'
}) {
  return (
    <input
      type="number"
      className={classeSaisie}
      value={Number.isFinite(valeur) ? Number(valeur.toPrecision(8)) : ''}
      required
      min={min}
      max={max}
      step={pas}
      onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
    />
  )
}

function Selection<T extends string>({
  valeur,
  onChange,
  options,
}: {
  valeur: T
  onChange: (v: T) => void
  options: { value: string; label: string }[]
}) {
  return (
    <select
      className={`${classeSaisie} cursor-pointer`}
      value={valeur}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

function TitreGroupe({ label, resume }: { label: string; resume?: string }) {
  return (
    <div className="mb-3 border-b border-trait pb-2">
      <h3 className="font-mono text-[12.5px] tracking-[0.12em] text-encre-2 uppercase">{label}</h3>
      {resume && <p className="mt-1 text-[13px] text-encre-3">{resume}</p>}
    </div>
  )
}

/**
 * Ce que dit le bouton pendant le calcul.
 *
 * Le serveur rapporte où en est la tâche ; le reprendre vaut mieux qu'un
 * sablier muet, parce que « 2e dans la file » et « calcul en cours » ne
 * demandent pas la même patience.
 */
function libelleAvancement(avancement: EtatTacheReponse | null): string {
  if (!avancement) return 'Envoi…'
  if (avancement.status === 'en_cours') return 'Calcul en cours…'
  if (avancement.status === 'en_attente') {
    const rang = avancement.position
    if (rang && rang > 1) return `En file d'attente — ${rang}e position…`
    return "En file d'attente…"
  }
  return 'Finalisation…'
}

/* ─── la page ───────────────────────────────────────────────────────────── */

/**
 * Une page par modèle : son infographie, puis ses paramètres.
 *
 * Elle remplace la modale à deux étapes, devenue trop étroite pour ce qu'un
 * modèle doit montrer avant d'être lancé. Une adresse par modèle a aussi ses
 * avantages : le bouton « précédent » ramène au catalogue, et un lien peut
 * pointer directement vers un modèle.
 */
export default function ParametresPage() {
  const { option } = useParams()
  // Une option inconnue, ou retirée du choix, n'a pas de formulaire.
  if (!option || !porteeUtilisable(option as Portee)) {
    return <Navigate to="/nouvelle-simulation" replace />
  }
  // La clef repart d'un formulaire vierge quand on passe d'un modèle à l'autre.
  return <Formulaire key={option} portee={option as Portee} />
}

function Formulaire({ portee }: { portee: Portee }) {
  const navigate = useNavigate()
  const {
    metadonnees,
    regions,
    erreurMetadonnees,
    etat,
    avancement,
    erreur,
    lancer,
    reinitialiser,
  } = useSimulation()
  const fiche = FICHE_PAR_ID[portee]

  /** Saisies de l'utilisateur ; `null` tant qu'il n'a rien modifié. */
  const [brouillon, setBrouillon] = useState<SimulationRequest | null>(null)
  const [brouillonRegional, setBrouillonRegional] = useState<ReglagesRegionaux | null>(null)
  const [brouillonViral, setBrouillonViral] = useState<ViralDynamicsRequest | null>(null)
  /** Dates des événements, saisies en texte : « 10 ; 30 ». */
  const [dates, setDates] = useState<string | null>(null)
  const [parAge, setParAge] = useState(false)
  /** Iⱼ/Nⱼ pour la force d'infection, saisie en pourcentage. */
  const [prevalencePourcent, setPrevalencePourcent] = useState(1)
  /** Réglages du mode réseau. */
  const [distanciation, setDistanciation] = useState<JeuDistanciation>('sd_200m')
  const [fluxJournalier, setFluxJournalier] = useState(0.25)
  /** Distanciation comparée aux contacts normaux, pour les matrices de foule. */
  const [jeuFoule, setJeuFoule] = useState<JeuDistanciation>('sd_200m')
  const refForm = useRef<HTMLFormElement>(null)
  /** Un calcul qui aboutit après qu'on a quitté la page ne doit pas y ramener. */
  const monte = useRef(true)
  const [erreurSaisie, setErreurSaisie] = useState<string | null>(null)

  useEffect(() => {
    monte.current = true
    // L'erreur d'une tentative précédente ne concerne pas ce formulaire.
    reinitialiser()
    return () => {
      monte.current = false
    }
  }, [reinitialiser])

  // Le formulaire affiché est dérivé pendant le rendu : les valeurs par défaut
  // de l'article tant que rien n'a été touché, le brouillon ensuite.
  const form: SimulationRequest | null = brouillon ?? metadonnees?.defaults ?? null
  const viral: ViralDynamicsRequest | null = brouillonViral ?? metadonnees?.viral_defaults ?? null
  const texteDates = dates ?? viral?.t_e.join(' ; ') ?? ''

  // Même principe pour l'échelle régionale : les valeurs par défaut du serveur
  // tant que rien n'a été touché.
  const reglages: ReglagesRegionaux | null =
    brouillonRegional ??
    (regions
      ? {
          mobility_rate: regions.defaults.mobility_rate,
          gravity_decay: regions.defaults.gravity_decay,
          initial_distribution: regions.defaults.initial_distribution,
          seed_region: regions.defaults.seed_region,
          surcharges: {},
        }
      : null)

  const editerRegional = (transforme: (r: ReglagesRegionaux) => ReglagesRegionaux) =>
    setBrouillonRegional((b) => {
      const base = b ?? reglages
      return base ? transforme({ ...base }) : b
    })

  const majSurcharge = (region: string, cle: 'beta' | 'mobility', valeur: number | null) =>
    editerRegional((r) => ({
      ...r,
      surcharges: {
        ...r.surcharges,
        [region]: { ...(r.surcharges[region] ?? { beta: null, mobility: null }), [cle]: valeur },
      },
    }))

  const majViral = <K extends keyof ViralDynamicsRequest>(
    cle: K,
    valeur: ViralDynamicsRequest[K],
  ) =>
    setBrouillonViral((b) => {
      const base = b ?? metadonnees?.viral_defaults
      return base ? { ...base, [cle]: valeur } : b
    })

  /**
   * Quels réglages montrer, pour l'option choisie.
   *
   * Les options ne consomment pas les mêmes entrées : une matrice de contacts
   * n'a ni horizon ni conditions initiales, et le mode réseau choisit son
   * solveur lui-même. Afficher un champ qu'un calcul ignore ferait croire
   * qu'il le prend en compte.
   */
  const seir = portee === 'national' || portee === 'regional'
  const montre = {
    contacts: seir || portee === 'lambda',
    temps: seir || portee === 'network',
    epidemio: seir || portee === 'network' || portee === 'lambda',
    gamma: seir || portee === 'network',
    initiales: seir,
    solveur: seir,
    prevalence: portee === 'lambda',
    reseau: portee === 'network',
    foule: portee === 'foule',
    viral: portee === 'viral',
  }

  // Même règle à l'intérieur du modèle viral : chaque forme de réponse et
  // d'exposition a ses propres constantes.
  const immunite = viral?.reponse_immunitaire
  const exposition = viral?.profil_exposition
  const montreViral = {
    K: immunite === 'Michaelis-Menten' || immunite === 'Hill-type',
    n: immunite === 'Hill-type',
    seuil: immunite === 'Switch-like',
    fond: exposition === 'Constante' || exposition === 'Adaptative',
    periode: exposition === 'Périodique',
    evenements: exposition === 'Événementielle',
    adaptation: exposition === 'Adaptative',
  }

  const nbSurcharges = reglages
    ? Object.values(reglages.surcharges).filter((v) => v.beta !== null || v.mobility !== null)
        .length
    : 0

  /** Applique une modification en partant de l'état affiché. */
  const editer = (transforme: (f: SimulationRequest) => SimulationRequest) =>
    setBrouillon((b) => {
      const base = b ?? metadonnees?.defaults
      return base ? transforme({ ...base }) : b
    })

  const contextes = useMemo(() => {
    if (!metadonnees || !form) return []
    const famille = form.contact_set === 'polymod' ? 'polymod' : 'sfm'
    return metadonnees.contexts_by_contact_set[famille]
  }, [metadonnees, form])

  const maj = <K extends keyof SimulationRequest>(cle: K, valeur: SimulationRequest[K]) =>
    editer((f) => ({ ...f, [cle]: valeur }))

  /** Changer de jeu de matrices peut invalider le contexte choisi (POLYMOD n'a ni « public » ni « shop »). */
  const majJeuContacts = (jeu: ContactSet) => {
    const famille = jeu === 'polymod' ? 'polymod' : 'sfm'
    const dispo = metadonnees?.contexts_by_contact_set[famille].map((o) => o.value) ?? []
    editer((f) => ({
      ...f,
      contact_set: jeu,
      context: dispo.includes(f.context) ? f.context : 'all',
    }))
  }

  const vecteur = (v: number | number[]): number[] => (Array.isArray(v) ? v : new Array(16).fill(v))

  const basculerParAge = (actif: boolean) => {
    setParAge(actif)
    editer((f) => {
      if (actif) {
        return {
          ...f,
          initial_exposed_per_age: vecteur(f.initial_exposed_per_age),
          initial_infectious_per_age: vecteur(f.initial_infectious_per_age),
          initial_recovered_per_age: vecteur(f.initial_recovered_per_age),
        }
      }
      const premier = (v: number | number[]) => (Array.isArray(v) ? (v[0] ?? 0) : v)
      return {
        ...f,
        initial_exposed_per_age: premier(f.initial_exposed_per_age),
        initial_infectious_per_age: premier(f.initial_infectious_per_age),
        initial_recovered_per_age: premier(f.initial_recovered_per_age),
      }
    })
  }

  const majClasse = (
    cle: 'initial_exposed_per_age' | 'initial_infectious_per_age' | 'initial_recovered_per_age',
    index: number,
    valeur: number,
  ) =>
    editer((f) => {
      const suivant = vecteur(f[cle]).slice()
      suivant[index] = valeur
      return { ...f, [cle]: suivant }
    })

  /** Un champ numérique du modèle viral, aux bornes du schéma du serveur. */
  const champViral = (
    cle: CleViral,
    label: string,
    { unite, aide, min = 0, max }: { unite?: string; aide?: string; min?: number; max?: number },
  ) =>
    viral && (
      <Champ key={cle} label={label} unite={unite} aide={aide}>
        <Nombre valeur={viral[cle]} onChange={(v) => majViral(cle, v)} min={min} max={max} />
      </Champ>
    )

  const onLancer = async () => {
    if (etat === 'calcul' || !form || !refForm.current?.reportValidity()) return
    const maxPoints = portee === 'regional' || portee === 'network' ? 5000 : 20000
    if (montre.temps && form.t_end / form.output_step_days + 2 > maxPoints) {
      setErreurSaisie(`Ce calcul est limité à ${maxPoints} points. Augmentez le pas de sortie.`)
      return
    }
    if (montre.initiales && metadonnees) {
      const e = vecteur(form.initial_exposed_per_age),
        i = vecteur(form.initial_infectious_per_age),
        r = vecteur(form.initial_recovered_per_age)
      const bad = metadonnees.population_by_age.findIndex(
        (population, n) => e[n] + i[n] + r[n] > population,
      )
      if (bad >= 0) {
        setErreurSaisie(
          `Les conditions initiales dépassent la population de la classe ${metadonnees.age_labels[bad]}.`,
        )
        return
      }
    }
    // Les dates s'écrivent comme dans le fichier de paramètres de l'auteur :
    // séparées par « ; », ce qui laisse la virgule au décimal.
    const morceaux = texteDates
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
    const t_e = morceaux.map((d) => Number(d.replace(',', '.')))
    if (montre.viral && viral) {
      if (t_e.length === 0 || t_e.some((d) => !Number.isFinite(d) || d < 0)) {
        setErreurSaisie('Dates des événements : des nombres de jours, séparés par « ; ».')
        return
      }
      if (viral.T_sim / viral.dt > VIRAL_MAX_PAS) {
        setErreurSaisie(
          'Ce calcul est limité à 100 000 pas de temps. Augmentez le pas ou réduisez la durée.',
        )
        return
      }
      if (viral.tau < viral.dt) {
        setErreurSaisie('Le retard immunitaire τ doit couvrir au moins un pas de temps.')
        return
      }
    }
    setErreurSaisie(null)
    let res
    if (portee === 'regional' && reglages) {
      // Seules les régions réellement renseignées partent au serveur : envoyer
      // douze lignes vides ferait croire à un paramétrage qui n'existe pas.
      const surcharges: SurchargeRegion[] = Object.entries(reglages.surcharges)
        .filter(([, v]) => v.beta !== null || v.mobility !== null)
        .map(([region, v]) => ({ region, beta: v.beta, mobility: v.mobility }))

      res = await lancer({
        portee: 'regional',
        payload: {
          ...form,
          mobility_rate: reglages.mobility_rate,
          gravity_attraction: 1,
          gravity_decay: reglages.gravity_decay,
          initial_distribution: reglages.initial_distribution,
          seed_region: reglages.initial_distribution === 'focus' ? reglages.seed_region : null,
          regions: surcharges,
        },
      })
    } else if (portee === 'network') {
      res = await lancer({
        portee: 'network',
        payload: {
          t_end: form.t_end,
          output_step_days: form.output_step_days,
          beta: form.beta,
          gammaE: form.gammaE,
          gammaI: form.gammaI,
          distancing_contact_set: distanciation,
          base_flow_rate: fluxJournalier,
        },
      })
    } else if (portee === 'contacts') {
      res = await lancer({
        portee: 'contacts',
        payload: { contact_set: form.contact_set, context: form.context },
      })
    } else if (portee === 'lambda') {
      res = await lancer({
        portee: 'lambda',
        payload: {
          contact_set: form.contact_set,
          context: form.context,
          beta: form.beta,
          // Saisie en pourcentage, envoyée en fraction : le serveur refuse
          // toute prévalence hors de [0, 1].
          prevalence_per_age: prevalencePourcent / 100,
        },
      })
    } else if (portee === 'foule') {
      res = await lancer({ portee: 'foule', payload: { distancing_contact_set: jeuFoule } })
    } else if (portee === 'viral' && viral) {
      res = await lancer({ portee: 'viral', payload: { ...viral, t_e } })
    } else {
      res = await lancer({ portee: 'national', payload: form })
    }

    if (res && monte.current) navigate('/resultats')
  }

  const enCalcul = etat === 'calcul'

  return (
    <AppShell titre={nomPublic(fiche)} masquerNouvelleSimulation>
      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8">
        <Link
          to="/nouvelle-simulation"
          className="inline-flex items-center gap-1.5 text-[14px] text-encre-2 transition-colors hover:text-accent"
        >
          <ArrowLeft size={14} /> Tous les modèles
        </Link>
        <h1 className="mt-3 text-[26px] leading-tight font-semibold tracking-tight">
          {nomPublic(fiche)}
        </h1>
        <p className="mt-1 max-w-3xl text-[15px] text-encre-2">{fiche.resume}</p>

        <div className="mt-5">
          <Infographie fiche={fiche} />
        </div>

        <form
          id="form-simulation"
          ref={refForm}
          aria-labelledby="titre-parametres"
          className="mt-8 rounded-xl border border-trait bg-surface"
          onSubmit={(e) => {
            e.preventDefault()
            void onLancer()
          }}
        >
          <header className="border-b border-trait px-5 py-4 sm:px-6">
            <h2 id="titre-parametres" className="text-[19px] font-semibold tracking-tight">
              Paramètres
            </h2>
            <p className="mt-0.5 text-[13.5px] text-encre-3">
              Les valeurs de référence de l’article sont pré-remplies, et seuls les champs que le
              calcul consomme apparaissent.
            </p>
          </header>

          <fieldset disabled={enCalcul} className="min-w-0 px-5 py-5 sm:px-6">
            {erreurMetadonnees && (
              <p className="rounded-md border border-or/40 bg-or-pale px-3 py-2 text-[14px] text-encre">
                {erreurMetadonnees}
              </p>
            )}

            {!metadonnees && !erreurMetadonnees && (
              <p className="flex items-center gap-2 py-6 font-mono text-[13.5px] text-encre-3">
                <Loader2 size={14} className="animate-spin" /> Chargement du modèle…
              </p>
            )}

            {metadonnees && form && (
              <div className="space-y-6">
                {portee === 'regional' && regions && reglages && (
                  <>
                    <section>
                      <TitreGroupe
                        label="Régions"
                        resume="Couplage entre les 12 régions et point de départ de l'épidémie."
                      />
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Champ
                          label="Mobilité interrégionale"
                          unite="% / jour"
                          aide={`Part de la population changeant de région chaque jour, soit environ ${compact(
                            reglages.mobility_rate * regions.population_total,
                          )} personnes. 0 isole complètement les régions.`}
                        >
                          <Nombre
                            valeur={Number((reglages.mobility_rate * 100).toFixed(3))}
                            min={0}
                            max={50}
                            pas={0.1}
                            onChange={(v) =>
                              editerRegional((r) => ({
                                ...r,
                                mobility_rate: Number.isFinite(v) ? v / 100 : 0,
                              }))
                            }
                          />
                        </Champ>

                        <Champ
                          label="Décroissance avec la distance"
                          aide="Exposant du modèle de gravité. 2 est la forme classique en carré inverse ; plus bas, l'épidémie franchit les distances plus vite."
                        >
                          <Nombre
                            valeur={reglages.gravity_decay}
                            min={0}
                            max={4}
                            pas={0.1}
                            onChange={(v) =>
                              editerRegional((r) => ({
                                ...r,
                                gravity_decay: Number.isFinite(v) ? v : 2,
                              }))
                            }
                          />
                        </Champ>

                        <Champ
                          label="Répartition initiale"
                          aide="Un foyer unique montre la propagation ; une répartition proportionnelle reproduit la simulation nationale."
                        >
                          <Selection
                            valeur={reglages.initial_distribution}
                            onChange={(v) =>
                              editerRegional((r) => ({
                                ...r,
                                initial_distribution: v as RepartitionInitiale,
                              }))
                            }
                            options={[
                              { value: 'focus', label: 'Foyer unique' },
                              { value: 'proportional', label: 'Proportionnelle à la population' },
                            ]}
                          />
                        </Champ>

                        {reglages.initial_distribution === 'focus' && (
                          <Champ label="Région du foyer initial">
                            <Selection
                              valeur={reglages.seed_region}
                              onChange={(v) => editerRegional((r) => ({ ...r, seed_region: v }))}
                              options={regions.regions.map((r) => ({ value: r.id, label: r.nom }))}
                            />
                          </Champ>
                        )}
                      </div>
                    </section>

                    <section>
                      <TitreGroupe
                        label="Paramètres par région"
                        resume="Facultatif. Le paquet scientifique ne porte aucune estimation régionale : laissé vide, un champ garde la valeur nationale."
                      />

                      {nbSurcharges > 0 && (
                        <button
                          type="button"
                          onClick={() => editerRegional((r) => ({ ...r, surcharges: {} }))}
                          className="mb-3 inline-flex items-center gap-1.5 text-[13.5px] text-encre-2 transition-colors hover:text-rouge"
                        >
                          <RotateCcw size={13} /> Tout remettre aux valeurs nationales (
                          {nbSurcharges} renseignée{nbSurcharges > 1 ? 's' : ''})
                        </button>
                      )}

                      <div className="max-h-72 overflow-y-auto rounded-md border border-trait">
                        <table className="w-full border-collapse text-[14px]">
                          <thead className="sticky top-0 bg-fond-creux text-left">
                            <tr className="font-mono text-[12px] tracking-wide text-encre-2 uppercase">
                              <th className="px-3 py-1.5">Région</th>
                              <th className="px-3 py-1.5">Population</th>
                              <th className="px-2 py-1.5">β local</th>
                              <th className="px-2 py-1.5">Mobilité ×</th>
                            </tr>
                          </thead>
                          <tbody>
                            {regions.regions.map((region) => {
                              const surcharge = reglages.surcharges[region.id]
                              return (
                                <tr key={region.id} className="border-t border-trait">
                                  <td className="px-3 py-1 text-[13.5px]">
                                    {region.nom}
                                    {reglages.initial_distribution === 'focus' &&
                                      reglages.seed_region === region.id && (
                                        <span className="ml-1.5 font-mono text-[11px] text-rouge">
                                          foyer
                                        </span>
                                      )}
                                  </td>
                                  <td className="px-3 py-1 font-mono text-[12.5px] text-encre-3">
                                    {compact(region.population)}
                                  </td>
                                  <td className="px-2 py-1">
                                    <input
                                      type="number"
                                      min={0}
                                      max={1}
                                      step={0.001}
                                      placeholder={String(form.beta)}
                                      className="w-24 rounded border border-trait bg-surface px-1.5 py-0.5 text-[13.5px] outline-none focus:border-accent"
                                      aria-label={`Transmission locale pour ${region.nom}`}
                                      value={surcharge?.beta ?? ''}
                                      onChange={(e) =>
                                        majSurcharge(
                                          region.id,
                                          'beta',
                                          e.target.value === '' ? null : Number(e.target.value),
                                        )
                                      }
                                    />
                                  </td>
                                  <td className="px-2 py-1">
                                    <input
                                      type="number"
                                      min={0}
                                      max={1}
                                      step={0.1}
                                      placeholder="1"
                                      className="w-20 rounded border border-trait bg-surface px-1.5 py-0.5 text-[13.5px] outline-none focus:border-accent"
                                      aria-label={`Mobilité pour ${region.nom}`}
                                      value={surcharge?.mobility ?? ''}
                                      onChange={(e) =>
                                        majSurcharge(
                                          region.id,
                                          'mobility',
                                          e.target.value === '' ? null : Number(e.target.value),
                                        )
                                      }
                                    />
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-2 text-[12.5px] leading-snug text-encre-3">
                        Mobilité ×0 isole une région : c'est ainsi qu'une restriction de déplacement
                        s'exprime. Chaque région reçoit la pyramide des âges nationale, faute de
                        pyramide régionale dans le paquet.
                      </p>
                    </section>
                  </>
                )}

                {montre.foule && (
                  <section>
                    <TitreGroupe
                      label="Distanciation"
                      resume="Les matrices sont celles de l'article : rien n'est recalculé, on choisit la situation comparée aux contacts normaux."
                    />
                    <div className="sm:w-1/2">
                      <Champ
                        label="Distanciation comparée"
                        aide="Les contacts normaux suivent la distance propre à chaque lieu : intime au domicile, personnelle à l'école et au travail, sociale ailleurs."
                      >
                        <Selection
                          valeur={jeuFoule}
                          onChange={setJeuFoule}
                          options={[
                            { value: 'sd_200m', label: '2 m — situation de l’article' },
                            { value: 'pd_122m', label: '1,22 m partout — exploratoire' },
                            { value: 'id_045m', label: '0,45 m partout — exploratoire' },
                          ]}
                        />
                      </Champ>
                    </div>
                  </section>
                )}

                {montre.viral && viral && (
                  <>
                    <section>
                      <TitreGroupe
                        label="Scénario"
                        resume="Une forme de réponse immunitaire et un profil d'exposition : l'un des seize scénarios de l'article."
                      />
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Champ label="Réponse immunitaire" aide="Forme de f(C), Tableau 1.">
                          <Selection
                            valeur={viral.reponse_immunitaire}
                            onChange={(v: ReponseImmunitaire) => majViral('reponse_immunitaire', v)}
                            options={[
                              { value: 'Linéaire', label: 'Linéaire' },
                              { value: 'Michaelis-Menten', label: 'Michaelis-Menten' },
                              { value: 'Hill-type', label: 'Hill' },
                              { value: 'Switch-like', label: 'Switch-like (seuil)' },
                            ]}
                          />
                        </Champ>
                        <Champ label="Profil d'exposition" aide="Forme de Cₐ(t), Tableau 2.">
                          <Selection
                            valeur={viral.profil_exposition}
                            onChange={(v: ProfilExposition) => majViral('profil_exposition', v)}
                            options={[
                              { value: 'Constante', label: 'Constante' },
                              { value: 'Périodique', label: 'Périodique' },
                              { value: 'Événementielle', label: 'Événementielle' },
                              { value: 'Adaptative', label: 'Adaptative' },
                            ]}
                          />
                        </Champ>
                      </div>
                    </section>

                    <section>
                      <TitreGroupe
                        label="Paramètres communs"
                        resume="Valeurs du Tableau 3 de l'article."
                      />
                      <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-5">
                        {champViral('r', 'r — réplication virale', {
                          unite: 'jour⁻¹',
                          min: 1e-6,
                          max: 20,
                        })}
                        {champViral('gamma', 'γ — efficacité immunitaire', {
                          unite: 'jour⁻¹',
                          max: 20,
                        })}
                        {champViral('tau', 'τ — retard immunitaire', {
                          unite: 'jours',
                          min: 1e-6,
                          max: 100,
                        })}
                        {champViral('rho', 'ρ — contribution de l’exposition', {
                          unite: 'jour⁻¹',
                          max: 20,
                        })}
                        {champViral('C0', 'C(0) — charge initiale', {
                          aide: 'Normalisée.',
                          max: 10,
                        })}
                      </div>
                    </section>

                    {(montreViral.K || montreViral.seuil) && (
                      <section>
                        <TitreGroupe
                          label="Réponse immunitaire"
                          resume="Les constantes de la forme choisie (Tableau 3, Annexe A2)."
                        />
                        <div className="grid gap-4 sm:grid-cols-3">
                          {montreViral.K &&
                            champViral('K', 'K — demi-saturation', { min: 1e-6, max: 10 })}
                          {montreViral.n &&
                            champViral('n', 'n — coopérativité de Hill', { min: 1e-6, max: 20 })}
                          {montreViral.seuil &&
                            champViral('kappa', 'κ — pente du switch', { min: 1e-6, max: 200 })}
                          {montreViral.seuil &&
                            champViral('C_etoile', 'C* — seuil du switch', { max: 10 })}
                        </div>
                      </section>
                    )}

                    <section>
                      <TitreGroupe
                        label="Exposition"
                        resume="Les constantes du profil choisi (Annexe A1)."
                      />
                      <div className="grid gap-4 sm:grid-cols-3">
                        {montreViral.fond &&
                          champViral('C0_exp', 'Fond d’exposition', {
                            aide: 'Niveau de référence, normalisé.',
                            max: 10,
                          })}
                        {montreViral.periode &&
                          champViral('T', 'Période du cycle', {
                            unite: 'jours',
                            min: 1e-6,
                            max: 365,
                          })}
                        {montreViral.periode &&
                          champViral('niveau_moy', 'Niveau moyen', {
                            aide: 'Terme constant de Cₐ(t).',
                            max: 10,
                          })}
                        {montreViral.periode &&
                          champViral('amp', 'Amplitude', {
                            aide: 'Coefficient du sinus.',
                            max: 10,
                          })}
                        {montreViral.evenements && (
                          <Champ
                            label="Dates des événements"
                            unite="jours"
                            aide="Centres des impulsions, séparés par « ; »."
                          >
                            <input
                              type="text"
                              inputMode="decimal"
                              required
                              className={classeSaisie}
                              value={texteDates}
                              onChange={(e) => setDates(e.target.value)}
                            />
                          </Champ>
                        )}
                        {montreViral.evenements &&
                          champViral('sigma', 'σ — largeur d’une impulsion', {
                            unite: 'jours',
                            min: 1e-6,
                            max: 100,
                          })}
                        {montreViral.adaptation &&
                          champViral('alpha', 'α — adaptation comportementale', {
                            aide: 'Réduction de l’exposition quand C(t) monte.',
                            max: 100,
                          })}
                      </div>
                    </section>

                    <section>
                      <TitreGroupe
                        label="Calcul numérique"
                        resume="Euler explicite, retard interpolé : le solveur de l'auteur."
                      />
                      <div className="grid gap-4 sm:grid-cols-3">
                        {champViral('T_sim', 'Durée de simulation', {
                          unite: 'jours',
                          min: 1e-6,
                          max: 1000,
                        })}
                        {champViral('dt', 'Pas de temps', {
                          unite: 'jour',
                          aide: 'Réglage expert : un pas plus fin allonge le calcul.',
                          min: 0.001,
                          max: 1,
                        })}
                      </div>
                    </section>
                  </>
                )}

                {montre.prevalence && (
                  <section>
                    <TitreGroupe
                      label="Prévalence"
                      resume="La fraction infectieuse Iⱼ/Nⱼ dont on veut connaître l'effet, appliquée aux 16 classes d'âge."
                    />
                    <div className="sm:w-1/3">
                      <Champ
                        label="Iⱼ/Nⱼ"
                        unite="%"
                        aide="Un pour cent signifie une personne infectieuse sur cent, dans chaque classe."
                      >
                        <Nombre
                          valeur={prevalencePourcent}
                          onChange={(v) => setPrevalencePourcent(Number.isFinite(v) ? v : 0)}
                          min={0}
                          max={100}
                          pas={0.1}
                        />
                      </Champ>
                    </div>
                  </section>
                )}

                {montre.reseau && (
                  <section>
                    <TitreGroupe
                      label="Réseau"
                      resume="Les scénarios de distanciation utilisent le jeu choisi ; le flux dit quelle part de chaque classe d'âge change de contexte par jour."
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Champ label="Jeu de distanciation">
                        <Selection
                          valeur={distanciation}
                          onChange={setDistanciation}
                          options={[
                            { value: 'id_045m', label: 'Distance 0,45 m' },
                            { value: 'pd_122m', label: 'Distance 1,22 m' },
                            { value: 'sd_200m', label: 'Distance 2,00 m' },
                          ]}
                        />
                      </Champ>
                      <Champ
                        label="Flux entre contextes"
                        unite="/ jour"
                        aide="Le solveur n'est pas réglable : les solveurs implicites ne convergent pas sur l'un des huit scénarios."
                      >
                        <Nombre
                          valeur={fluxJournalier}
                          onChange={(v) => setFluxJournalier(Number.isFinite(v) ? v : 0)}
                          min={0}
                          max={1}
                          pas={0.05}
                        />
                      </Champ>
                    </div>
                  </section>
                )}

                {montre.contacts && (
                  <section>
                    <TitreGroupe
                      label="Contacts"
                      resume="Jeu de matrices et contexte social utilisés par la simulation."
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Champ label="Jeu de matrices">
                        <Selection
                          valeur={form.contact_set}
                          onChange={majJeuContacts}
                          options={metadonnees.contact_sets}
                        />
                      </Champ>
                      <Champ
                        label="Contexte social"
                        aide={
                          form.context !== 'all'
                            ? 'Un contexte isolé est un scénario exploratoire.'
                            : undefined
                        }
                      >
                        <Selection
                          valeur={form.context}
                          onChange={(v) => maj('context', v)}
                          options={contextes}
                        />
                      </Champ>
                    </div>
                  </section>
                )}

                {montre.temps && (
                  <section>
                    <TitreGroupe label="Temps" resume="Horizon de projection et pas de sortie." />
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Champ label="Horizon de projection" unite="jours">
                        <Nombre
                          valeur={form.t_end}
                          onChange={(v) => maj('t_end', v)}
                          min={1}
                          max={3650}
                          pas={1}
                        />
                      </Champ>
                      <Champ label="Pas de sortie" unite="jour">
                        <Nombre
                          valeur={form.output_step_days}
                          onChange={(v) => maj('output_step_days', v)}
                          min={0.1}
                          max={30}
                          pas={0.1}
                        />
                      </Champ>
                    </div>
                  </section>
                )}

                {montre.epidemio && (
                  <section>
                    <TitreGroupe
                      label="Épidémiologie"
                      resume={
                        montre.gamma
                          ? 'β, γE et γI contrôlent la transmission et les transitions SEIR.'
                          : "β est la probabilité de transmission par contact. γE et γI n'ont pas de rôle ici : il n'y a pas de transition dans le temps."
                      }
                    />
                    <div className={`grid gap-4 ${montre.gamma ? 'sm:grid-cols-3' : 'sm:w-1/3'}`}>
                      <Champ label="β" aide="Transmission par contact">
                        <Nombre
                          valeur={form.beta}
                          onChange={(v) => maj('beta', v)}
                          min={0}
                          max={1}
                          pas={0.0001}
                        />
                      </Champ>
                      {montre.gamma && (
                        <Champ label="γE" aide="Passage E → I (jour⁻¹)">
                          <Nombre
                            valeur={form.gammaE}
                            onChange={(v) => maj('gammaE', v)}
                            min={0.000001}
                            max={10}
                            pas="any"
                          />
                        </Champ>
                      )}
                      {montre.gamma && (
                        <Champ label="γI" aide="Récupération (jour⁻¹)">
                          <Nombre
                            valeur={form.gammaI}
                            onChange={(v) => maj('gammaI', v)}
                            min={0}
                            max={10}
                            pas="any"
                          />
                        </Champ>
                      )}
                    </div>
                  </section>
                )}

                {montre.initiales && (
                  <section>
                    <TitreGroupe
                      label="Conditions initiales"
                      resume="E₀, I₀ et R₀. S₀ est calculé par le modèle : Nᵢ − E₀ − I₀ − R₀."
                    />
                    <div className="mb-3 inline-flex rounded-md border border-trait p-0.5">
                      {[
                        [false, 'Global'],
                        [true, '16 classes'],
                      ].map(([actif, label]) => (
                        <button
                          type="button"
                          key={String(label)}
                          onClick={() => basculerParAge(actif as boolean)}
                          className={`rounded px-3 py-1 text-[13.5px] transition-colors ${
                            parAge === actif
                              ? 'bg-accent text-white'
                              : 'text-encre-2 hover:text-encre'
                          }`}
                        >
                          {label as string}
                        </button>
                      ))}
                    </div>

                    {!parAge ? (
                      <div className="grid gap-4 sm:grid-cols-3">
                        <Champ label="E₀ par classe">
                          <Nombre
                            valeur={form.initial_exposed_per_age as number}
                            onChange={(v) => maj('initial_exposed_per_age', v)}
                            min={0}
                          />
                        </Champ>
                        <Champ label="I₀ par classe">
                          <Nombre
                            valeur={form.initial_infectious_per_age as number}
                            onChange={(v) => maj('initial_infectious_per_age', v)}
                            min={0}
                          />
                        </Champ>
                        <Champ label="R₀ par classe">
                          <Nombre
                            valeur={form.initial_recovered_per_age as number}
                            onChange={(v) => maj('initial_recovered_per_age', v)}
                            min={0}
                          />
                        </Champ>
                      </div>
                    ) : (
                      <div className="max-h-56 overflow-y-auto rounded-md border border-trait">
                        <table className="w-full text-[13.5px]">
                          <thead className="sticky top-0 bg-fond">
                            <tr className="text-left font-mono text-[11.5px] tracking-wide text-encre-3 uppercase">
                              <th className="px-3 py-1.5">Classe</th>
                              <th className="px-2 py-1.5">E₀</th>
                              <th className="px-2 py-1.5">I₀</th>
                              <th className="px-2 py-1.5">R₀</th>
                            </tr>
                          </thead>
                          <tbody>
                            {metadonnees.age_labels.map((age, i) => (
                              <tr key={age} className="border-t border-trait">
                                <td className="px-3 py-1 font-mono text-[12.5px] text-encre-2">
                                  {age}
                                </td>
                                {(
                                  [
                                    'initial_exposed_per_age',
                                    'initial_infectious_per_age',
                                    'initial_recovered_per_age',
                                  ] as const
                                ).map((cle) => (
                                  <td key={cle} className="px-2 py-1">
                                    <input
                                      type="number"
                                      min={0}
                                      className="w-full rounded border border-trait bg-surface px-1.5 py-0.5 text-[13.5px] outline-none focus:border-accent"
                                      required
                                      aria-label={`${cle} pour ${age} ans`}
                                      value={vecteur(form[cle])[i]}
                                      onChange={(e) => majClasse(cle, i, Number(e.target.value))}
                                    />
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {montre.solveur && (
                  <section>
                    <TitreGroupe label="Numérique" />
                    <div className="sm:w-1/2">
                      <Champ label="Solveur" aide="BDF reproduit ode15s du code MATLAB d'origine.">
                        <Selection
                          valeur={form.solver}
                          onChange={(v) => maj('solver', v as Solver)}
                          options={metadonnees.solvers.map((s) => ({ value: s, label: s }))}
                        />
                      </Champ>
                    </div>
                  </section>
                )}

                {erreur && (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-[14px] whitespace-pre-line text-red-800"
                  >
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    {erreur}
                  </p>
                )}
              </div>
            )}
            {erreurSaisie && (
              <p role="alert" className="mt-4 text-sm text-rouge">
                {erreurSaisie}
              </p>
            )}
          </fieldset>

          <footer className="flex items-center justify-end gap-3 border-t border-trait px-5 py-4 sm:px-6">
            <button
              type="submit"
              disabled={enCalcul || !form || (montre.viral && !viral)}
              className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-[15px] font-medium text-white transition-colors hover:bg-accent-vif disabled:opacity-60"
            >
              {enCalcul ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> {libelleAvancement(avancement)}
                </>
              ) : (
                <>
                  Lancer la simulation <ArrowRight size={15} />
                </>
              )}
            </button>
          </footer>
        </form>
      </div>
    </AppShell>
  )
}
