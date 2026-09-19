import { Link } from 'react-router-dom'
import { ArrowRight, Clock, Loader2, MapPin, Trash2 } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import Etoile from '../components/Etoile'
import { useAuth } from '../auth/useAuth'
import { useSimulation } from '../state/useSimulation'
import type { Portee } from '../api/types'
import { aUneTrajectoire, FICHE_PAR_ID } from '../catalogue'
import { compact, nombre, pourcent } from '../utils/format'
import StatTile from '../components/results/StatTile'
import { SERIE } from '../viz/palette'

const horodatage = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/** Gros bouton en relief, aux couleurs du drapeau. */
function BoutonSimuler({ onClick, libelle }: { onClick: () => void; libelle: string }) {
  return (
    <button
      onClick={onClick}
      className="bouton-relief group inline-flex items-center gap-3 rounded-2xl px-9 py-5 text-[19px] font-semibold text-white"
    >
      <Etoile className="h-6 w-6 text-white/90 transition-transform duration-300 group-hover:rotate-[72deg]" />
      {libelle}
      <ArrowRight size={19} className="transition-transform group-hover:translate-x-0.5" />
    </button>
  )
}

/**
 * Étiquette d'échelle.
 *
 * Depuis que les deux échelles coexistent, un historique sans marqueur est
 * ambigu : deux exécutions y portent le même jeu de contacts et le même
 * contexte sans qu'on puisse dire laquelle portait sur les régions.
 */
function EtiquettePortee({ portee }: { portee: Portee }) {
  const regional = portee === 'regional'
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] tracking-wide uppercase ${
        regional ? 'bg-accent-pale text-accent' : 'bg-fond-creux text-encre-2'
      }`}
    >
      {regional && <MapPin size={10} />}
      {regional ? '12 régions' : 'national'}
    </span>
  )
}

export default function DashboardPage({
  onNouvelleSimulation,
}: {
  onNouvelleSimulation: () => void
}) {
  const { compte } = useAuth()
  const { historique, courante, statutHistorique, selectionner, supprimer, metadonnees } =
    useSimulation()

  const chargement = statutHistorique === 'chargement'
  // L'écran de bienvenue ne s'affiche que sur un historique réellement vide :
  // le montrer parce que le réseau n'a pas répondu ferait croire à quelqu'un
  // qu'il a perdu ses simulations.
  const premiereVisite = statutHistorique === 'pret' && historique.length === 0
  const derniere = courante
  // Liée une fois : dans une expression JSX, TypeScript perd le rétrécissement
  // obtenu par le garde dès qu'on repasse par `derniere.resultat`.
  const trajectoire = derniere && aUneTrajectoire(derniere.resultat) ? derniere.resultat : null

  return (
    <AppShell
      titre="Tableau de bord"
      // Sur un compte vierge, le gros bouton central suffit : pas besoin d'un
      // second appel à l'action dans la barre.
      masquerNouvelleSimulation={premiereVisite}
      onNouvelleSimulation={onNouvelleSimulation}
    >
      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        {/* ── Historique en route ── */}
        {chargement && (
          <div className="flex flex-col items-center gap-3 py-24 text-encre-3">
            <Loader2 size={22} className="animate-spin" />
            <p className="text-[14.5px]">Chargement de vos simulations…</p>
          </div>
        )}

        {/* ── Compte sans historique : on met le bouton au centre ── */}
        {premiereVisite && (
          <section className="flex flex-col items-center py-12 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-trait bg-surface px-3 py-1 font-mono text-[12px] tracking-wide text-encre-2 uppercase">
              <Etoile className="h-3 w-3 text-accent" /> Bienvenue{compte ? `, ${compte.nom}` : ''}
            </span>

            <h2 className="mt-5 max-w-lg text-[30px] leading-tight font-semibold tracking-tight sm:text-[34px]">
              Aucune simulation pour l'instant
            </h2>
            <p className="mt-3 max-w-md text-[15.5px] leading-relaxed text-encre-2">
              Choisissez la portée, réglez les paramètres et lancez le modèle. Vos résultats seront
              conservés ici.
            </p>

            <div className="mt-9">
              <BoutonSimuler onClick={onNouvelleSimulation} libelle="Lancer une simulation" />
            </div>

            {metadonnees && (
              <p className="mt-9 font-mono text-[12.5px] text-encre-3">
                SEIR structuré par âge · {metadonnees.age_labels.length} classes ·{' '}
                {compact(metadonnees.population_total)} habitants
              </p>
            )}
          </section>
        )}

        {/* ── Compte avec historique : la dernière simulation, directement ── */}
        {!premiereVisite && derniere && (
          <>
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[12px] tracking-[0.12em] text-encre-3 uppercase">
                    Dernière simulation
                  </p>
                  <h2 className="mt-1 flex flex-wrap items-center gap-2 text-[24px] font-semibold tracking-tight">
                    {derniere.resultat.scenario.contact_set_label} ·{' '}
                    {derniere.resultat.scenario.context_label}
                    <EtiquettePortee portee={derniere.portee} />
                  </h2>
                  <p className="mt-1 flex items-center gap-1.5 font-mono text-[12.5px] text-encre-3">
                    <Clock size={11} />
                    {horodatage.format(derniere.date)} · {derniere.resultat.scenario.horizon_days}{' '}
                    jours · solveur {derniere.resultat.scenario.solver}
                  </p>
                </div>

                <Link
                  to="/resultats"
                  onClick={() => selectionner(derniere.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-accent bg-accent-pale px-3.5 py-2 text-[14.5px] font-medium text-accent transition-colors hover:bg-accent hover:text-white"
                >
                  Voir les résultats détaillés <ArrowRight size={14} />
                </Link>
              </div>

              {trajectoire ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatTile
                    label="R effectif dérivé"
                    nature="dérivé"
                    accent={SERIE.S}
                    valeur={
                      trajectoire.kpis.r_effective_final_derived != null
                        ? nombre(trajectoire.kpis.r_effective_final_derived)
                        : '—'
                    }
                    serie={trajectoire.curves.R_effective_derived}
                  />
                  <StatTile
                    label="Incidence 7 jours"
                    nature="simulé"
                    accent={SERIE.E}
                    valeur={nombre(trajectoire.kpis.incidence_7d_per_100k)}
                    unite="/100 000"
                    serie={trajectoire.curves.E.map((e) => e * trajectoire.inputs.gammaE)}
                  />
                  <StatTile
                    label="Pic infectieux"
                    nature="simulé"
                    accent={SERIE.I}
                    valeur={compact(trajectoire.kpis.peak_infectious)}
                    serie={trajectoire.curves.I}
                    sous={`Atteint au jour ${Math.round(trajectoire.kpis.peak_day)}.`}
                  />
                  <StatTile
                    label="Risque 65+"
                    nature="dérivé"
                    accent={SERIE.I}
                    valeur={pourcent(trajectoire.kpis.attack_rate_65plus_percent / 100, 1)}
                    jauge={trajectoire.kpis.attack_rate_65plus_percent / 100}
                  />
                </div>
              ) : (
                // Une matrice de contacts ou une force d'infection n'a ni pic
                // ni incidence : afficher des tuiles vides serait pire que de
                // n'en afficher aucune.
                <div className="mt-4 rounded-xl border border-trait bg-surface p-5">
                  <p className="text-[14.5px] text-encre-2">
                    {FICHE_PAR_ID[derniere.portee]?.resume}
                  </p>
                  <p className="mt-1.5 text-[13px] text-encre-3">
                    Ce calcul ne produit pas de trajectoire : ouvrez les résultats pour voir ses
                    sorties.
                  </p>
                </div>
              )}
            </section>

            {/* Relance bien visible, sans occuper tout l'écran */}
            <section className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-trait bg-surface px-6 py-9 text-center">
              <h3 className="text-[19px] font-semibold tracking-tight">
                Comparer avec d'autres paramètres
              </h3>
              <p className="max-w-md text-[14.5px] text-encre-2">
                La valeur d'un simulateur tient dans l'écart entre deux scénarios, pas dans une
                courbe isolée.
              </p>
              <BoutonSimuler onClick={onNouvelleSimulation} libelle="Nouvelle simulation" />
            </section>

            {/* Historique */}
            {historique.length > 1 && (
              <section className="mt-9">
                <h3 className="font-mono text-[12px] tracking-[0.12em] text-encre-3 uppercase">
                  Simulations précédentes
                </h3>
                <ul className="mt-3 divide-y divide-trait overflow-hidden rounded-lg border border-trait bg-surface">
                  {historique.slice(1).map((e) => (
                    <li key={e.id} className="flex items-center transition-colors hover:bg-fond">
                      <Link
                        to="/resultats"
                        onClick={() => selectionner(e.id)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-4 py-3 pl-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[15px] font-medium">
                              {e.contactSetLabel} · {e.contexteLabel}
                            </span>
                            <EtiquettePortee portee={e.portee} />
                          </div>
                          <div className="font-mono text-[12px] text-encre-3">
                            {horodatage.format(e.date)} · {e.horizonJours} jours
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-4">
                          <div className="text-right">
                            <div className="font-mono text-[11px] text-encre-3 uppercase">Pic</div>
                            <div className="text-[14.5px] font-semibold">
                              {e.picInfectieux == null ? '—' : compact(e.picInfectieux)}
                            </div>
                          </div>
                          <ArrowRight size={15} className="text-encre-3" />
                        </div>
                      </Link>
                      <button
                        onClick={() => supprimer(e.id)}
                        aria-label={`Supprimer la simulation du ${horodatage.format(e.date)}`}
                        title="Supprimer"
                        className="mr-2 ml-1 rounded-md p-2 text-encre-3 transition-colors hover:bg-rouge-pale hover:text-rouge"
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {/* L'historique n'a pas pu être lu : on ne prétend pas qu'il est vide. */}
        {statutHistorique === 'echec' && (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <p className="max-w-md text-[14.5px] text-encre-2">
              Vos simulations enregistrées n'ont pas pu être chargées. Elles ne sont pas perdues —
              réessayez depuis la bannière ci-dessus une fois le service rétabli.
            </p>
            <BoutonSimuler onClick={onNouvelleSimulation} libelle="Lancer une simulation" />
          </div>
        )}
      </div>
    </AppShell>
  )
}
