import { Link } from 'react-router-dom'
import { ArrowRight, MapPin, Trash2 } from 'lucide-react'
import { FICHE_PAR_ID } from '../catalogue'
import { nomPublic } from '../data/modelesAccueil'
import type { Portee } from '../api/types'
import type { ResumeExecution } from '../state/contexte'
import { compact, horodatage } from '../utils/format'

/**
 * Étiquette du modèle.
 *
 * Sans elle, un historique est ambigu : deux exécutions y portent le même jeu
 * de contacts et le même contexte sans qu'on puisse dire de quel modèle elles
 * viennent.
 */
function EtiquettePortee({ portee }: { portee: Portee }) {
  const regional = portee === 'regional'
  const fiche = FICHE_PAR_ID[portee]
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] tracking-wide uppercase ${
        regional ? 'bg-accent-pale text-accent' : 'bg-fond-creux text-encre-2'
      }`}
    >
      {regional && <MapPin size={10} />}
      {regional ? '12 régions' : fiche ? nomPublic(fiche) : portee}
    </span>
  )
}

/** Une exécution de l'historique : ouvrir son résultat, et la supprimer si on le permet. */
export default function LigneHistorique({
  execution: e,
  onSupprimer,
}: {
  execution: ResumeExecution
  onSupprimer?: (id: number) => void
}) {
  return (
    <li data-animer className="flex items-center transition-colors hover:bg-fond">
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
            {e.horizonJours != null ? ` · ${e.horizonJours} jours` : ' · Calcul instantané'}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 pr-4">
          <div className="text-right">
            <div className="font-mono text-[11px] text-encre-3 uppercase">Pic</div>
            <div className="text-[14.5px] font-semibold">
              {e.picInfectieux == null ? '—' : compact(e.picInfectieux)}
            </div>
          </div>
          <ArrowRight size={15} className="text-encre-3" />
        </div>
      </Link>
      {onSupprimer && (
        <button
          onClick={() => onSupprimer(e.id)}
          aria-label={`Supprimer la simulation du ${horodatage.format(e.date)}`}
          title="Supprimer"
          className="mr-2 rounded-md p-2 text-encre-3 transition-colors hover:bg-rouge-pale hover:text-rouge"
        >
          <Trash2 size={15} />
        </button>
      )}
    </li>
  )
}
