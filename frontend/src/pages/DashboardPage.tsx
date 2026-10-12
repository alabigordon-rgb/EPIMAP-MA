import { Link } from 'react-router-dom'
import { ArrowRight, Loader2, Play } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import LigneHistorique from '../components/LigneHistorique'
import { useAuth } from '../auth/useAuth'
import { useSimulation } from '../state/useSimulation'
import { FICHE_PAR_ID, OPTIONS } from '../catalogue'
import { nomPublic } from '../data/modelesAccueil'
import { compact, horodatage } from '../utils/format'
import { useDisponibilite } from '../api/modeles'

/** Combien de simulations récentes le tableau de bord montre ; la liste complète a sa page. */
const RECENTES = 5

/** Gros bouton en relief : le seul appel d'un compte vierge. */
function BoutonSimuler({ libelle }: { libelle: string }) {
  return (
    <Link
      to="/nouvelle-simulation"
      className="bouton-relief group inline-flex items-center gap-3 rounded-2xl px-9 py-5 text-[19px] font-semibold text-white"
    >
      <Play size={20} className="text-white/90" aria-hidden />
      {libelle}
      <ArrowRight size={19} className="transition-transform group-hover:translate-x-0.5" />
    </Link>
  )
}

function Indicateur({
  label,
  valeur,
  lien,
  vers,
}: {
  label: string
  valeur: string
  lien: string
  vers: string
}) {
  return (
    <div data-animer className="flex flex-col rounded-xl border border-trait bg-surface p-5">
      <div className="font-mono text-[11px] tracking-[0.1em] text-encre-3 uppercase">{label}</div>
      <div className="mt-2 flex-1 text-[19px] leading-snug font-semibold">{valeur}</div>
      <Link
        to={vers}
        className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-medium text-accent hover:underline"
      >
        {lien} <ArrowRight size={14} aria-hidden />
      </Link>
    </div>
  )
}

/** La vue d'ensemble du compte : où en sont ses simulations, et quoi faire ensuite. */
export default function DashboardPage() {
  const { compte } = useAuth()
  const disponibilite = useDisponibilite()
  const {
    historique,
    statutHistorique,
    supprimer,
    metadonnees,
    suiteHistorique,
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
  const derniere = historique[0]
  const ficheDerniere = derniere ? FICHE_PAR_ID[derniere.portee] : undefined

  return (
    <AppShell
      titre="Tableau de bord"
      // Sur un compte vierge, le gros bouton central suffit : pas besoin d'un
      // second appel à l'action dans la barre.
      masquerNouvelleSimulation={premiereVisite}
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
              Bienvenue{compte ? `, ${compte.nom}` : ''}
            </span>

            <h1 className="mt-5 max-w-lg text-[30px] leading-tight font-semibold tracking-tight sm:text-[34px]">
              Aucune simulation pour l'instant
            </h1>
            <p className="mt-3 max-w-md text-[15.5px] leading-relaxed text-encre-2">
              Choisissez le modèle, réglez ses paramètres et lancez-le. Vos résultats seront
              conservés ici.
            </p>

            <div className="mt-9">
              <BoutonSimuler libelle="Lancer une simulation" />
            </div>

            {metadonnees && (
              <p className="mt-9 font-mono text-[12.5px] text-encre-3">
                SEIR structuré par âge · {metadonnees.age_labels.length} classes ·{' '}
                {compact(metadonnees.population_total)} habitants
              </p>
            )}
          </section>
        )}

        {statutHistorique === 'pret' && derniere && (
          <>
            <h1 className="text-[26px] leading-tight font-semibold tracking-tight">
              Bonjour{compte ? `, ${compte.nom}` : ''}
            </h1>
            <p className="mt-1 text-[14.5px] text-encre-2">
              Où en sont vos simulations, et par où continuer.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <Indicateur
                label="Simulations enregistrées"
                valeur={`${suiteHistorique ? 'Plus de ' : ''}${historique.length}`}
                lien="Mes simulations"
                vers="/simulations"
              />
              <Indicateur
                label="Dernière simulation"
                valeur={`${ficheDerniere ? nomPublic(ficheDerniere) : derniere.portee} · ${horodatage.format(derniere.date)}`}
                lien="Ouvrir le résultat"
                vers={`/resultats/${derniere.id}`}
              />
              <Indicateur
                label="Modèles disponibles"
                valeur={String(OPTIONS.filter((f) => disponibilite?.[f.id] !== false).length)}
                lien="Nouvelle simulation"
                vers="/nouvelle-simulation"
              />
            </div>

            <section className="mt-8">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="text-[19px] font-semibold tracking-tight">Simulations récentes</h2>
                <Link
                  to="/simulations"
                  className="inline-flex items-center gap-1.5 text-[14px] font-medium text-accent hover:underline"
                >
                  Toutes mes simulations <ArrowRight size={14} aria-hidden />
                </Link>
              </div>
              <ul className="mt-3 divide-y divide-trait overflow-hidden rounded-lg border border-trait bg-surface">
                {historique.slice(0, RECENTES).map((e) => (
                  <LigneHistorique key={e.id} execution={e} onSupprimer={supprimer} />
                ))}
              </ul>
            </section>
          </>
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
