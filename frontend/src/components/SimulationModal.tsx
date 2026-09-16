import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Loader2, Lock, X } from 'lucide-react'
import { useSimulation } from '../state/useSimulation'
import type { ContactSet, Portee, SimulationRequest, Solver } from '../api/types'

interface SimulationModalProps {
  onClose: () => void
}

type Etape = 'portee' | 'parametres'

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
      value={Number.isFinite(valeur) ? valeur : ''}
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

/* ─── la modale ─────────────────────────────────────────────────────────── */

export default function SimulationModal({ onClose }: SimulationModalProps) {
  const navigate = useNavigate()
  const { metadonnees, erreurMetadonnees, etat, erreur, lancer } = useSimulation()

  const [etape, setEtape] = useState<Etape>('portee')
  const [portee, setPortee] = useState<Portee>('national')
  /** Saisies de l'utilisateur ; `null` tant qu'il n'a rien modifié. */
  const [brouillon, setBrouillon] = useState<SimulationRequest | null>(null)
  const [parAge, setParAge] = useState(false)
  const refFermer = useRef<HTMLButtonElement>(null)

  // Le formulaire affiché est dérivé pendant le rendu : les valeurs par défaut
  // de l'article tant que rien n'a été touché, le brouillon ensuite.
  const form: SimulationRequest | null = brouillon ?? metadonnees?.defaults ?? null

  /** Applique une modification en partant de l'état affiché. */
  const editer = (transforme: (f: SimulationRequest) => SimulationRequest) =>
    setBrouillon((b) => {
      const base = b ?? metadonnees?.defaults
      return base ? transforme({ ...base }) : b
    })

  // Seul effet conservé : écoute clavier et verrouillage du défilement, c'est-à-dire
  // une synchronisation avec le document — pas une pose d'état.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    refFermer.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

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

  const onLancer = async () => {
    if (!form) return
    const res = await lancer(form)
    if (res) {
      onClose()
      navigate('/resultats')
    }
  }

  const enCalcul = etat === 'calcul'

  return (
    <div
      // L'étape 1 est courte : on la centre. L'étape 2 est longue : on l'ancre
      // en haut pour qu'elle défile normalement sur les petits écrans.
      className={`fixed inset-0 z-50 flex justify-center overflow-y-auto bg-encre/35 p-4 backdrop-blur-sm sm:p-8 ${
        etape === 'portee' ? 'items-center' : 'items-start'
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !enCalcul) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titre-simulation"
        className={`w-full rounded-xl border border-trait bg-surface shadow-2xl ${
          etape === 'portee' ? 'max-w-xl' : 'max-w-3xl'
        }`}
      >
        {/* En-tête */}
        <header className="flex items-start justify-between gap-4 border-b border-trait px-6 py-4">
          <div>
            <h2 id="titre-simulation" className="text-[19px] font-semibold tracking-tight">
              Nouvelle simulation
            </h2>
            <p className="mt-0.5 font-mono text-[12.5px] text-encre-3">
              {etape === 'portee' ? 'Étape 1 sur 2 — portée' : 'Étape 2 sur 2 — paramètres'}
            </p>
          </div>
          <button
            ref={refFermer}
            onClick={onClose}
            disabled={enCalcul}
            aria-label="Fermer"
            className="rounded-md border border-trait p-1.5 text-encre-2 transition-colors hover:bg-fond disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </header>

        <div className="px-6 py-5">
          {erreurMetadonnees && (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[14px] text-amber-900">
              {erreurMetadonnees}
            </p>
          )}

          {!metadonnees && !erreurMetadonnees && (
            <p className="flex items-center gap-2 py-6 font-mono text-[13.5px] text-encre-3">
              <Loader2 size={14} className="animate-spin" /> Chargement du modèle…
            </p>
          )}

          {/* ── Étape 1 : portée ── */}
          {metadonnees && etape === 'portee' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                onClick={() => setPortee('national')}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  portee === 'national'
                    ? 'border-accent bg-accent-pale'
                    : 'border-trait hover:border-trait-fort'
                }`}
              >
                <div className="text-[16.5px] font-semibold">Échelle nationale</div>
                <p className="mt-1.5 text-[14px] leading-snug text-encre-2">
                  SEIR structuré par âge — 16 classes,{' '}
                  {(metadonnees.population_total / 1e6).toFixed(1)} millions d'habitants.
                </p>
                <p className="mt-2 font-mono text-[12px] tracking-wide text-accent uppercase">
                  Modèle disponible
                </p>
              </button>

              <div className="rounded-lg border border-dashed border-trait bg-fond p-4">
                <div className="flex items-center gap-1.5 text-[16.5px] font-semibold text-encre-3">
                  <Lock size={13} /> Échelle régionale
                </div>
                <p className="mt-1.5 text-[14px] leading-snug text-encre-3">
                  Les 12 régions du Royaume. En attente du modèle régionalisé : l'article déployé ne
                  porte pas de dimension géographique.
                </p>
                <p className="mt-2 font-mono text-[12px] tracking-wide text-encre-3 uppercase">
                  Bientôt
                </p>
              </div>
            </div>
          )}

          {/* ── Étape 2 : paramètres ── */}
          {metadonnees && form && etape === 'parametres' && (
            <div className="space-y-6">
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

              <section>
                <TitreGroupe
                  label="Épidémiologie"
                  resume="β, γE et γI contrôlent la transmission et les transitions SEIR."
                />
                <div className="grid gap-4 sm:grid-cols-3">
                  <Champ label="β" aide="Transmission par contact">
                    <Nombre
                      valeur={form.beta}
                      onChange={(v) => maj('beta', v)}
                      min={0}
                      max={1}
                      pas={0.0001}
                    />
                  </Champ>
                  <Champ label="γE" aide="Passage E → I (jour⁻¹)">
                    <Nombre
                      valeur={form.gammaE}
                      onChange={(v) => maj('gammaE', v)}
                      min={0.000001}
                      pas={0.000001}
                    />
                  </Champ>
                  <Champ label="γI" aide="Récupération (jour⁻¹)">
                    <Nombre
                      valeur={form.gammaI}
                      onChange={(v) => maj('gammaI', v)}
                      min={0}
                      pas={0.000001}
                    />
                  </Champ>
                </div>
              </section>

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
                      key={String(label)}
                      onClick={() => basculerParAge(actif as boolean)}
                      className={`rounded px-3 py-1 text-[13.5px] transition-colors ${
                        parAge === actif ? 'bg-accent text-white' : 'text-encre-2 hover:text-encre'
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

              {erreur && (
                <p className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-[14px] whitespace-pre-line text-red-800">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  {erreur}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Pied : navigation entre étapes */}
        <footer className="flex items-center justify-between gap-3 border-t border-trait px-6 py-4">
          {etape === 'parametres' ? (
            <button
              onClick={() => setEtape('portee')}
              disabled={enCalcul}
              className="inline-flex items-center gap-1.5 text-[14.5px] text-encre-2 transition-colors hover:text-encre disabled:opacity-40"
            >
              <ArrowLeft size={14} /> Portée
            </button>
          ) : (
            <span className="font-mono text-[12.5px] text-encre-3">
              Choisissez l'étendue de la simulation
            </span>
          )}

          {etape === 'portee' ? (
            <button
              onClick={() => setEtape('parametres')}
              disabled={!metadonnees || portee !== 'national'}
              className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-[15px] font-medium text-white transition-colors hover:bg-accent-vif disabled:opacity-40"
            >
              Continuer <ArrowRight size={15} />
            </button>
          ) : (
            <button
              onClick={onLancer}
              disabled={enCalcul || !form}
              className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-[15px] font-medium text-white transition-colors hover:bg-accent-vif disabled:opacity-60"
            >
              {enCalcul ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Simulation en cours…
                </>
              ) : (
                <>
                  Lancer la simulation <ArrowRight size={15} />
                </>
              )}
            </button>
          )}
        </footer>
      </div>
    </div>
  )
}
