import { Link } from 'react-router-dom'
import { LockKeyhole, Play } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import type { ModeleAccueil } from '../../data/modelesAccueil'
import { IllustrationModele } from './Illustrations'

/** La carte d'un axe de recherche : la même sur l'accueil et sur /modeles. */
export default function CarteModele({ modele, numero }: { modele: ModeleAccueil; numero: number }) {
  const { compte } = useAuth()
  return (
    <article
      aria-labelledby={`titre-${modele.id}`}
      className="carte-interactive flex flex-col rounded-xl border border-trait bg-surface p-4"
    >
      <div className="mb-3 flex h-6 items-center justify-between gap-2">
        <span className="font-mono text-xs text-encre-3">0{numero}</span>
        {!modele.option ? (
          <span className="rounded-full bg-or-pale px-2.5 py-0.5 text-[11px] font-medium text-encre-2">
            {modele.resultatsFixes ? 'Résultats publiés' : 'À venir'}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-accent">
            <span className="h-1 w-1 rounded-full bg-accent" aria-hidden />
            Disponible
          </span>
        )}
      </div>
      <h3
        id={`titre-${modele.id}`}
        className="mb-4 text-[17px] leading-snug font-semibold lg:min-h-[70px]"
      >
        {modele.titre}
      </h3>
      <IllustrationModele modele={modele.id} />
      <p className="mt-4 flex-1 text-[14px] leading-relaxed text-encre-2">{modele.description}</p>
      <p
        className={`mt-4 rounded-lg p-3 text-[12.5px] leading-relaxed ${modele.option || modele.resultatsFixes ? 'bg-accent-pale/70 text-accent' : 'bg-fond text-encre-2'}`}
      >
        <strong>{modele.option || modele.resultatsFixes ? 'Résultats : ' : 'À venir : '}</strong>
        {modele.sorties}
      </p>
      <div className="mt-4 grid gap-2">
        <Link
          to={`/modeles/${modele.option ?? modele.id}`}
          className="btn-primaire rounded-lg px-3 py-2.5 text-center text-sm font-medium"
        >
          Découvrir le modèle<span className="sr-only"> : {modele.titre}</span>
        </Link>
        {modele.option ? (
          <Link
            to={compte ? `/nouvelle-simulation/${modele.option}` : '/connexion'}
            className="btn-secondaire inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium"
          >
            {compte ? <Play size={13} aria-hidden /> : <LockKeyhole size={13} aria-hidden />}
            Lancer une simulation<span className="sr-only"> : {modele.titre}</span>
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="rounded-lg border border-trait bg-fond px-3 py-2.5 text-sm text-encre-3"
          >
            Simulation à venir
          </button>
        )}
      </div>
    </article>
  )
}
