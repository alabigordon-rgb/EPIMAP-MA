import type { Portee } from '../api/types'
import type { FicheOption } from '../catalogue'

export interface ModeleAccueil {
  id: string
  titre: string
  description: string
  sorties: string
  option?: Portee
}

/** Les quatre axes de la maquette ; seul un moteur disponible porte une option. */
export const MODELES_ACCUEIL: ModeleAccueil[] = [
  {
    id: 'viral',
    titre: 'Dynamique virale et réponse immunitaire',
    description:
      'Étudier l’évolution de la charge virale chez un individu et l’influence des mécanismes immunitaires.',
    sorties: 'Charge virale, pics, oscillations et temps au pic.',
    option: 'viral',
  },
  {
    id: 'aerien',
    titre: 'Transmission aérienne dans différents environnements',
    description:
      'Explorer le rôle du lieu, des déplacements et des mesures de protection dans la transmission aérienne.',
    sorties: 'Cet axe de recherche sera proposé dans une prochaine version.',
  },
  {
    id: 'foule',
    titre: 'Mouvements de foule et contacts à risque',
    description:
      'Comparer les contacts entre groupes d’âge selon le lieu et les mesures de distanciation physique.',
    sorties: 'Matrices de contacts et comparaison des scénarios fournis par l’étude.',
    option: 'foule',
  },
  {
    id: 'epidemie',
    titre: 'Propagation épidémique et stratégies de distanciation',
    description:
      'Explorer la propagation dans une population et comparer les stratégies de distanciation selon les lieux de vie.',
    sorties: 'Courbes épidémiques et comparaison des stratégies.',
    option: 'network',
  },
]

/** Le nom public d'une option : celui de sa carte d'accueil, sinon celui du catalogue. */
export function nomPublic(fiche: FicheOption): string {
  return MODELES_ACCUEIL.find((m) => m.option === fiche.id)?.titre ?? fiche.nom
}
