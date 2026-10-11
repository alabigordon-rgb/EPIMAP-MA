import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import LigneHistorique from '../components/LigneHistorique'
import { useSimulation } from '../state/useSimulation'

/** Toutes les exécutions du compte, les plus récentes d'abord. */
export default function SimulationsPage() {
  const {
    historique,
    statutHistorique,
    supprimer,
    suiteHistorique,
    chargementSuite,
    chargerSuite,
    reessayer,
    erreurHistorique,
  } = useSimulation()

  return (
    <AppShell titre="Mes simulations">
      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight">Mes simulations</h1>

        {erreurHistorique && statutHistorique !== 'echec' && (
          <p role="alert" className="mt-4 text-rouge">
            {erreurHistorique}
          </p>
        )}

        {statutHistorique === 'chargement' && (
          <div className="flex flex-col items-center gap-3 py-24 text-encre-3">
            <Loader2 size={22} className="animate-spin" />
            <p className="text-[14.5px]">Chargement de vos simulations…</p>
          </div>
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

        {statutHistorique === 'pret' && historique.length === 0 && (
          <p className="mt-4 text-[14.5px] text-encre-2">
            Aucune simulation pour l'instant.{' '}
            <Link to="/nouvelle-simulation" className="font-medium text-accent underline">
              Lancer une simulation
            </Link>
          </p>
        )}

        {statutHistorique === 'pret' && historique.length > 0 && (
          <>
            <p className="mt-1 text-[14.5px] text-encre-2">
              {suiteHistorique ? 'Au moins ' : ''}
              {historique.length} exécution{historique.length > 1 ? 's' : ''} enregistrée
              {historique.length > 1 ? 's' : ''}. Ouvrez celle que vous voulez revoir.
            </p>
            <ul className="mt-4 divide-y divide-trait overflow-hidden rounded-lg border border-trait bg-surface">
              {historique.map((e) => (
                <LigneHistorique key={e.id} execution={e} onSupprimer={supprimer} />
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
          </>
        )}
      </div>
    </AppShell>
  )
}
