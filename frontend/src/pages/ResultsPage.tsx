import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Download, Loader2 } from 'lucide-react'
import { useSimulation } from '../state/useSimulation'
import { chargerMatriceContacts } from '../api/client'
import type { MatriceContacts } from '../api/types'
import { compact, decimal, nombre, pourcent } from '../utils/format'
import { normaliserRemarques } from '../utils/remarques'
import AppShell from '../components/shell/AppShell'
import StatTile from '../components/results/StatTile'
import LectureGuidee from '../components/results/LectureGuidee'
import {
  BarresRisqueParAge,
  CourbeR,
  CourbeSEIR,
  HeatmapContacts,
  PanneauGraphique,
} from '../components/results/Graphiques'
import BandeauRemarques from '../components/results/BandeauRemarques'
import SortiesCalcul from '../components/results/SortiesCalcul'
import { aUneTrajectoire, FICHE_PAR_ID } from '../catalogue'
import { CarteRegions, TableauRegions } from '../components/results/Regions'
import { SERIE } from '../viz/palette'

/* ─── briques secondaires ───────────────────────────────────────────────── */

function CarteSortie({
  label,
  valeur,
  formule,
  indisponible = false,
}: {
  label: string
  valeur: string
  formule?: string
  indisponible?: boolean
}) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        indisponible
          ? 'border-dashed border-trait bg-fond'
          : 'carte-interactive border-trait bg-surface'
      }`}
    >
      <div className="text-[13px] text-encre-2">{label}</div>

      <div
        className={`mt-1.5 text-[19px] font-semibold ${
          indisponible ? 'text-encre-3' : 'text-encre'
        }`}
      >
        {valeur}
      </div>

      {formule && <div className="mt-1 font-mono text-[11.5px] text-encre-3">{formule}</div>}
    </div>
  )
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-mono text-[12.5px] tracking-[0.12em] text-encre-3 uppercase">
        {titre}
      </h2>

      {children}
    </section>
  )
}

/* ─── la page ───────────────────────────────────────────────────────────── */

export default function ResultsPage({
  onNouvelleSimulation,
}: {
  onNouvelleSimulation: () => void
}) {
  const { id: rawId } = useParams()
  const id = rawId ? Number(rawId) : null
  const { courante, historique, statutHistorique, detail, selectionner } = useSimulation()
  useEffect(() => {
    if (id && Number.isSafeInteger(id) && id > 0) selectionner(id)
  }, [id, selectionner])
  const [matrice, setMatrice] = useState<MatriceContacts | null>(null)

  const contactSet = courante?.resultat.scenario.contact_set
  const contexte = courante?.resultat.scenario.context
  const snapshot =
    courante?.resultat && 'contact_matrix' in courante.resultat
      ? courante.resultat.contact_matrix
      : undefined

  // La heatmap montre la matrice réellement utilisée par la simulation ; elle
  // n'est pas explorable indépendamment, pour ne jamais contredire les courbes.
  useEffect(() => {
    if (!contactSet || !contexte || snapshot) return

    let annule = false

    chargerMatriceContacts(contactSet, contexte)
      .then((m) => {
        if (!annule) setMatrice(m)
      })
      .catch(() => {
        if (!annule) setMatrice(null)
      })

    return () => {
      annule = true
    }
  }, [contactSet, contexte, snapshot])

  // La matrice chargée peut dater du scénario précédent : on la confronte au
  // scénario courant pendant le rendu, plutôt que de la vider dans l'effet.
  const matriceCourante =
    snapshot ??
    (matrice && matrice.contact_set === contactSet && matrice.context === contexte ? matrice : null)

  const resultat = courante?.resultat
  // Rétréci une fois pour toutes : les hooks doivent s'exécuter avant tout
  // retour anticipé, donc avant de savoir si ce résultat porte des courbes.
  const avecCourbes = resultat && aUneTrajectoire(resultat) ? resultat : null
  const sansCourbes = resultat && !aUneTrajectoire(resultat) ? resultat : null

  // Incidence journalière : γE · E(t), le flux de passage E → I.
  const incidence = useMemo(() => {
    if (!avecCourbes) return []

    return avecCourbes.curves.E.map((e) => e * avecCourbes.inputs.gammaE)
  }, [avecCourbes])

  const lignesSEIR = useMemo(() => {
    if (!avecCourbes) return []

    const { curves } = avecCourbes

    return curves.time_days.map((j, i) => ({
      jour: j,
      S: curves.S[i],
      E: curves.E[i],
      I: curves.I[i],
      R: curves.R[i],
    }))
  }, [avecCourbes])

  const lignesR = useMemo(() => {
    if (!avecCourbes?.curves.R_effective_derived?.length) return []

    return avecCourbes.curves.time_days.map((j, i) => ({
      jour: j,
      r: avecCourbes.curves.R_effective_derived[i],
    }))
  }, [avecCourbes])

  const lignesAge = useMemo(() => {
    if (!avecCourbes) return []

    const r = avecCourbes.risk_by_age

    return r.age_labels.map((age, i) => ({
      classe: age,
      taux: r.attack_rate_percent[i],
      pic: r.peak_infectious[i],
      jourPic: r.peak_day[i],
    }))
  }, [avecCourbes])

  const lignesContacts = useMemo(() => {
    if (!matriceCourante) return []

    return matriceCourante.age_labels.map((age, i) => ({
      classe: age,
      total: matriceCourante.matrix[i].reduce((a, b) => a + b, 0),
    }))
  }, [matriceCourante])

  if (id !== null && (!Number.isSafeInteger(id) || id <= 0))
    return <Navigate to="/tableau-de-bord" replace />
  if (id === null && statutHistorique !== 'chargement') {
    const target = courante?.id ?? historique[0]?.id
    return <Navigate to={target ? `/resultats/${target}` : '/tableau-de-bord'} replace />
  }
  if (id && detail?.id === id && detail.statut === 'echec') {
    return (
      <AppShell titre="Résultats" onNouvelleSimulation={onNouvelleSimulation}>
        <div className="mx-auto max-w-lg px-4 py-12">
          <p role="alert">{detail.erreur}</p>
          <button
            className="btn-secondaire mt-4 rounded-lg px-4 py-2"
            onClick={() => selectionner(id)}
          >
            Réessayer
          </button>
          <Link className="ml-4 text-accent underline" to="/tableau-de-bord">
            Retour à l'historique
          </Link>
        </div>
      </AppShell>
    )
  }
  // Un rechargement direct de /resultats arrive avant que l'historique du
  // compte ait répondu : attendre plutôt que rediriger, sinon la page rebondit
  // vers le tableau de bord à chaque F5.
  if (id === null || detail?.id !== id || detail.statut === 'chargement' || courante?.id !== id) {
    return (
      <AppShell titre="Résultats" onNouvelleSimulation={onNouvelleSimulation}>
        <div role="status" className="flex items-center justify-center gap-3 py-16 text-encre-2">
          <Loader2 size={22} className="animate-spin" /> Chargement du résultat…
        </div>
      </AppShell>
    )
  }

  // L'historique a répondu et il n'y a rien à montrer.
  if (!courante || !resultat) {
    return <Navigate to="/tableau-de-bord" replace />
  }

  const exporterResultat = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(resultat, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = `epimap-${id}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const exportAction = (
    <button
      onClick={exporterResultat}
      aria-label="Exporter le résultat JSON"
      title="Exporter"
      className="btn-secondaire inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm"
    >
      <Download size={15} />
      <span className="hidden sm:inline">Exporter</span>
    </button>
  )

  // Les options sans trajectoire ont leur propre page : chercher un pic ou des
  // courbes là où il n'y a pas d'axe temporel n'aurait pas de sens.
  if (sansCourbes) {
    return (
      <AppShell
        titre="Résultats"
        onNouvelleSimulation={onNouvelleSimulation}
        actions={exportAction}
      >
        <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8">
          <div className="mb-4">
            <h2 className="text-[24px] font-semibold tracking-tight">
              {FICHE_PAR_ID[sansCourbes.scenario.scope]?.nom ?? 'Résultats'}
            </h2>
            <p className="mt-1 font-mono text-[12.5px] text-encre-3">
              {[sansCourbes.scenario.contact_set_label, sansCourbes.scenario.context_label]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          <BandeauRemarques remarques={normaliserRemarques(sansCourbes.warnings)} />
          <SortiesCalcul resultat={sansCourbes} />

          <p className="mt-8 max-w-[80ch] font-mono text-[12px] leading-relaxed text-encre-3">
            {FICHE_PAR_ID[sansCourbes.scenario.scope]?.interpretation}
          </p>
        </div>
      </AppShell>
    )
  }

  // `avecCourbes` est non nul ici : le retour ci-dessus a traité l'autre cas,
  // et la garde plus haut a écarté l'absence de résultat.
  const { kpis, scenario, curves, risk_by_age, quality, warnings, inputs, regional } = avecCourbes!

  const remarques = normaliserRemarques(warnings)

  const foyer = regional?.seed_region
    ? regional.regions.find((r) => r.id === regional.seed_region)?.nom
    : null

  const sousTitre = [
    ...(regional
      ? [
          '12 régions',
          `mobilité ${(regional.mobility_rate * 100).toFixed(2).replace('.', ',')} %/j`,
          foyer ? `foyer ${foyer}` : 'amorçage proportionnel',
        ]
      : []),
    scenario.contact_set_label,
    scenario.context_label,
    `${scenario.horizon_days} jours`,
    `solveur ${scenario.solver}`,
    `β = ${inputs.beta}`,
  ].join(' · ')

  return (
    <AppShell titre="Résultats" onNouvelleSimulation={onNouvelleSimulation} actions={exportAction}>
      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6">
          <h2 className="text-[24px] font-semibold tracking-tight">
            Résultats — {FICHE_PAR_ID[scenario.scope]?.nom ?? 'simulation'}
          </h2>

          <p className="mt-1 font-mono text-[12.5px] text-encre-3">{sousTitre}</p>
        </div>

        {/* Remarques du modèle, repliées : à quatre bandeaux empilés, les
            indicateurs passaient sous la ligne de flottaison. */}
        <BandeauRemarques remarques={remarques} />

        {/* ── 4 indicateurs principaux ── */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="R effectif dérivé"
            nature="dérivé"
            accent={SERIE.S}
            valeur={
              kpis.r_effective_final_derived != null ? decimal(kpis.r_effective_final_derived) : '—'
            }
            serie={curves.R_effective_derived}
            sous="Valeur au terme de l'horizon · diagnostic de plateforme."
          />

          <StatTile
            label="Incidence 7 jours"
            nature="simulé"
            accent={SERIE.E}
            valeur={decimal(kpis.incidence_7d_per_100k)}
            unite="/100 000"
            serie={incidence}
            sous="Nouveaux passages E → I sur les 7 derniers jours simulés."
          />

          <StatTile
            label="Pic infectieux"
            nature="simulé"
            accent={SERIE.I}
            valeur={compact(kpis.peak_infectious)}
            serie={curves.I}
            sous={`Atteint au jour ${Math.round(kpis.peak_day)}.`}
          />

          <StatTile
            label="Taux d’attaque 65–79 ans"
            nature="dérivé"
            accent={SERIE.I}
            valeur={pourcent(kpis.attack_rate_65plus_percent / 100, 1)}
            jauge={kpis.attack_rate_65plus_percent / 100}
            sous="Taux d'attaque pondéré des classes 65–79 ans."
          />
        </div>

        {/* Lecture synthétique uniquement pour le modèle à population unique. */}
        {!regional && (
          <LectureGuidee
            rEffectifFinal={kpis.r_effective_final_derived}
            incidence7j={kpis.incidence_7d_per_100k}
            picInfectieux={kpis.peak_infectious}
            jourPic={kpis.peak_day}
            tauxAttaque={kpis.attack_rate_percent}
            risque65Plus={kpis.attack_rate_65plus_percent}
            horizonJours={scenario.horizon_days}
          />
        )}

        {/* ── Où l'épidémie passe, et quand ── */}
        {regional && (
          <Section titre="Répartition régionale">
            <div className="grid gap-5 lg:grid-cols-3">
              <div className="lg:col-span-1">
                <CarteRegions detail={regional} />
              </div>

              <div className="lg:col-span-2">
                <TableauRegions detail={regional} />

                <p className="mt-3 text-[13px] leading-snug text-encre-3">
                  {nombre(regional.daily_movers)} personnes changent de région chaque jour,
                  réparties par un modèle de gravité sur les distances réelles entre centroïdes. Les
                  échanges sont équilibrés : autant de personnes vont de A vers B que l'inverse, si
                  bien que les populations régionales ne se déplacent pas au fil de la simulation.
                </p>
              </div>
            </div>
          </Section>
        )}

        {/* ── Courbes ── */}
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <PanneauGraphique
              titre="Trajectoire nationale"
              sous="S, E, I et R agrégés sur les 16 classes d'âge."
              lignes={lignesSEIR}
              colonnes={[
                {
                  cle: 'jour',
                  entete: 'Jour',
                  format: (v) => String(Math.round(v)),
                },
                {
                  cle: 'S',
                  entete: 'Susceptibles',
                  format: nombre,
                },
                {
                  cle: 'E',
                  entete: 'Exposés',
                  format: nombre,
                },
                {
                  cle: 'I',
                  entete: 'Infectieux',
                  format: nombre,
                },
                {
                  cle: 'R',
                  entete: 'Rétablis',
                  format: nombre,
                },
              ]}
            >
              <CourbeSEIR courbes={curves} />
            </PanneauGraphique>
          </div>

          <PanneauGraphique
            titre="R effectif dérivé"
            sous="Rayon spectral de la matrice de nouvelle génération."
            lignes={lignesR}
            colonnes={[
              {
                cle: 'jour',
                entete: 'Jour',
                format: (v) => String(Math.round(v)),
              },
              {
                cle: 'r',
                entete: 'R effectif',
                format: (v) => v.toFixed(2),
              },
            ]}
          >
            <CourbeR courbes={curves} />
          </PanneauGraphique>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <PanneauGraphique
            titre="Matrice de contacts par âge"
            sous={
              matriceCourante
                ? `${matriceCourante.contact_set_label} · ${matriceCourante.context_label}${snapshot ? '' : ' · Référentiel actuel'}`
                : 'Chargement…'
            }
            lignes={lignesContacts}
            colonnes={[
              {
                cle: 'classe',
                entete: "Classe d'âge",
              },
              {
                cle: 'total',
                entete: 'Contacts / jour',
                format: (v) => v.toFixed(2),
              },
            ]}
          >
            {matriceCourante ? (
              <HeatmapContacts matrice={matriceCourante} />
            ) : (
              <div className="h-[300px] animate-pulse rounded-lg bg-fond" />
            )}
          </PanneauGraphique>

          <PanneauGraphique
            titre="Risque par âge"
            sous="Taux d'attaque à la fin de l'horizon simulé."
            lignes={lignesAge}
            colonnes={[
              {
                cle: 'classe',
                entete: 'Classe',
              },
              {
                cle: 'taux',
                entete: "Taux d'attaque",
                format: (v) => `${v.toFixed(1)} %`,
              },
              {
                cle: 'pic',
                entete: 'Pic infectieux',
                format: compact,
              },
              {
                cle: 'jourPic',
                entete: 'Jour du pic',
                format: (v) => String(Math.round(v)),
              },
            ]}
          >
            <BarresRisqueParAge risque={risk_by_age} />
          </PanneauGraphique>
        </div>

        {/* ── Sorties complémentaires ── */}
        <Section titre="Sorties du modèle">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <CarteSortie
              label="Taux d'attaque national"
              valeur={pourcent(kpis.attack_rate_percent / 100, 1)}
              formule="100 × (N − S(T)) / N"
            />

            <CarteSortie
              label="Incidence cumulée"
              valeur={compact(kpis.cumulative_incidence)}
              formule="∫ γE E(t) dt"
            />

            <CarteSortie
              label="Infectieux à T"
              valeur={compact(kpis.infectious_final)}
              formule="I(T)"
            />

            <CarteSortie
              label="Retrait mortalité cumulé"
              valeur={compact(kpis.cumulative_mortality_removal)}
              formule="∫ Σ αᵢ Iᵢ dt · pas de compartiment D"
            />

            <CarteSortie
              label="Erreur bilan de masse"
              valeur={quality.mass_balance_relative_error.toExponential(1)}
              formule="Contrôle numérique du solveur"
            />

            <CarteSortie
              label="Pression hospitalière"
              valeur="Non disponible"
              indisponible
              formule="Absente du modèle fourni."
            />
          </div>
        </Section>

        {/* ── Diagnostics ── */}
        <Section titre="Diagnostics et limites">
          <div className="rounded-xl border border-trait bg-surface p-5">
            <div className="grid gap-5 sm:grid-cols-3">
              {[
                [
                  'R effectif initial dérivé',
                  kpis.r_effective_initial_derived != null
                    ? decimal(kpis.r_effective_initial_derived)
                    : '—',
                ],
                [
                  'R effectif max dérivé',
                  kpis.r_effective_peak_derived != null
                    ? decimal(kpis.r_effective_peak_derived)
                    : '—',
                ],
                ['Solveur', scenario.solver],
              ].map(([cle, val]) => (
                <div key={cle}>
                  <div className="font-mono text-[11.5px] tracking-[0.12em] text-encre-3 uppercase">
                    {cle}
                  </div>

                  <div className="mt-1.5 text-[21px] font-semibold">{val}</div>
                </div>
              ))}
            </div>
          </div>
        </Section>

        <p className="mt-8 max-w-[80ch] font-mono text-[12px] leading-relaxed text-encre-3">
          Ces courbes sont des projections du modèle, pas des cas observés. Modèle : Lamghari et al.
          (2024), Math. Biosci. Eng. 21(3) — DOI 10.3934/mbe.2024193.
        </p>
      </div>
    </AppShell>
  )
}
