import { Link } from 'react-router-dom'
import { ArrowRight, Loader2, MapPin, Trash2 } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import Etoile from '../components/Etoile'
import { useAuth } from '../auth/useAuth'
import { useSimulation } from '../state/useSimulation'
import { FICHE_PAR_ID } from '../catalogue'
import type { Portee } from '../api/types'
import { compact } from '../utils/format'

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
      {regional ? '12 régions' : (FICHE_PAR_ID[portee]?.nom ?? portee)}
    </span>
  )
}

export default function DashboardPage({
  onNouvelleSimulation,
}: {
  onNouvelleSimulation: () => void
}) {
  const { compte } = useAuth()
  const {
    historique,
    statutHistorique,
    supprimer,
    metadonnees,
    suiteHistorique,
    chargementSuite,
    chargerSuite,
    reessayer,
    erreurHistorique,
    etat,
    avancement,
    erreur,
  } = useSimulation()

  const chargement = statutHistorique === 'chargement'
  // L'écran de bienvenue ne s'affiche que sur un historique réellement vide :
  // le montrer parce que le réseau n'a pas répondu ferait croire à quelqu'un
  // qu'il a perdu ses simulations.
  const premiereVisite = statutHistorique === 'pret' && historique.length === 0

  return (
    <AppShell
      titre="Tableau de bord"
      // Sur un compte vierge, le gros bouton central suffit : pas besoin d'un
      // second appel à l'action dans la barre.
      masquerNouvelleSimulation={premiereVisite}
      onNouvelleSimulation={onNouvelleSimulation}
    >
      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        {etat === 'calcul' && (
          <p role="status" className="mb-4 rounded-lg border border-trait bg-surface p-4">
            {avancement?.status === 'en_cours' ? 'Calcul en cours…' : 'Calcul en attente…'} Le
            résultat apparaîtra ici une fois enregistré.
          </p>
        )}
        {erreur && (
          <p role="alert" className="mb-4 text-rouge">
            {erreur}{' '}
            <button onClick={reessayer} className="underline">
              Reprendre le suivi
            </button>
          </p>
        )}
        {erreurHistorique && statutHistorique !== 'echec' && (
          <p role="alert" className="mb-4 text-rouge">
            {erreurHistorique}
          </p>
        )}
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

        {/* Historique. Rien d'autre : la trajectoire d'une exécution se lit
            sur sa page de résultats, pas ici. */}
        {statutHistorique === 'pret' && historique.length > 0 && (
          <section>
            <h2 className="text-[24px] font-semibold tracking-tight">Vos simulations</h2>
            <p className="mt-1 text-[14.5px] text-encre-2">
              {suiteHistorique ? 'Au moins ' : ''}
              {historique.length} exécution{historique.length > 1 ? 's' : ''} enregistrée
              {historique.length > 1 ? 's' : ''}. Ouvrez celle que vous voulez revoir.
            </p>

            <ul className="mt-4 divide-y divide-trait overflow-hidden rounded-lg border border-trait bg-surface">
              {historique.map((e) => (
                <li key={e.id} className="flex items-center transition-colors hover:bg-fond">
                  <Link
                    to={`/resultats/${e.id}`}
                    className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 py-3 pl-4 sm:gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
                        <span className="truncate text-[15px] font-medium">
                          {e.contactSetLabel} · {e.contexteLabel}
                        </span>
                        <EtiquettePortee portee={e.portee} />
                      </div>
                      <div className="font-mono text-[12px] text-encre-3">
                        {horodatage.format(e.date)}
                        {e.horizonJours != null
                          ? ` · ${e.horizonJours} jours`
                          : ' · Calcul instantané'}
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
            {suiteHistorique && (
              <button
                onClick={chargerSuite}
                disabled={chargementSuite}
                className="btn-secondaire mt-4 rounded-lg px-4 py-2"
              >
                {chargementSuite ? 'Chargement…' : 'Afficher les simulations précédentes'}
              </button>
            )}
          </section>
        )}

        {/* L'historique n'a pas pu être lu : on ne prétend pas qu'il est vide. */}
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
      </div>
    </AppShell>
  )
}
