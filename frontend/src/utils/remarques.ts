import type { NiveauRemarque, Remarque } from '../api/types'

/**
 * Ramène les deux formes de remarque à une seule.
 *
 * Les exécutions enregistrées avant que le serveur ne les type ne portent que
 * du texte. Plutôt que de les réécrire en base — ce qui reviendrait à modifier
 * un résultat déjà montré — on les accepte telles quelles et on les traite
 * comme des notes : c'est le niveau le moins alarmant, et rien ne permet d'en
 * déduire mieux.
 */
export function normaliserRemarques(brutes: (string | Remarque)[]): Remarque[] {
  return brutes.map((r, index) =>
    typeof r === 'string' ? { id: `heritee-${index}`, level: 'note' as const, text: r } : r,
  )
}

export interface DecompteRemarques {
  alertes: Remarque[]
  notes: Remarque[]
  total: number
  /** Niveau le plus élevé présent, qui décide de l'apparence du bandeau. */
  niveau: NiveauRemarque
}

export function classerRemarques(remarques: Remarque[]): DecompteRemarques {
  const alertes = remarques.filter((r) => r.level === 'alerte')
  const notes = remarques.filter((r) => r.level !== 'alerte')
  return {
    alertes,
    notes,
    total: remarques.length,
    niveau: alertes.length > 0 ? 'alerte' : 'note',
  }
}

/** « 2 alertes et 3 notes méthodologiques », accordé en nombre. */
export function resumerRemarques({ alertes, notes }: DecompteRemarques): string {
  const morceaux: string[] = []
  if (alertes.length > 0) {
    morceaux.push(`${alertes.length} alerte${alertes.length > 1 ? 's' : ''}`)
  }
  if (notes.length > 0) {
    morceaux.push(
      `${notes.length} note${notes.length > 1 ? 's' : ''} méthodologique${notes.length > 1 ? 's' : ''}`,
    )
  }
  return morceaux.join(' et ')
}
