import {
  Activity,
  ArrowLeftRight,
  ArrowUp,
  Bug,
  Building2,
  ChartColumn,
  ChartLine,
  CircleDot,
  Clock,
  Footprints,
  GitCompare,
  Grid3x3,
  Hourglass,
  ListChecks,
  MapPin,
  MoveHorizontal,
  Percent,
  Route,
  Settings,
  Shield,
  Sigma,
  SlidersHorizontal,
  Sprout,
  TrendingDown,
  TrendingUp,
  UserRound,
  Users,
  Waves,
  Workflow,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Portee, ResultatSansTrajectoire, SimulationResult } from './api/types'
import { ECHELLE_REGIONALE_DISPONIBLE } from './config'

/**
 * Ce que chaque option calcule, mis en figure.
 *
 * Objectif, entrées, modèle, sorties : la trame des infographies remises avec
 * les modèles de dynamique de foule et de dynamique virale, appliquée à toutes
 * les options. Ce n'est pas de l'habillage — c'est elle qui permet de ne pas
 * confondre deux options, et qui dit ce qu'un résultat n'est pas.
 *
 * Dans les équations, les symboles et les intitulés, `_{…}` s'écrit en indice
 * et `^{…}` en exposant.
 */
export interface Infographie {
  /** Une phrase : ce que le modèle cherche à établir. */
  objectif: string
  entrees: { titre: string; icone: LucideIcon; elements: string[] }[]
  /** Une ligne par équation. */
  equations: string[]
  /** Ce que sont ces équations, en quelques mots. */
  nomModele: string
  variables: [symbole: string, definition: string][]
  /** Étapes du calcul ou mécanismes, dans l'ordre. */
  etapes?: string[]
  /** Ce qui dimensionne le modèle : « 16 classes d'âge »… */
  chiffres: string[]
  sorties: { titre: string; detail?: string; icone: LucideIcon }[]
  /** Ce que les sorties ne sont pas. */
  note?: string
}

export interface FicheOption {
  id: Portee
  nom: string
  /** Une phrase, pour la carte de sélection. */
  resume: string
  infographie: Infographie
  /** Comment lire le résultat — et ce qu'il ne dit pas. */
  interpretation: string
  /** D'où vient ce modèle. Ce qui se cite en soutenance. */
  source: string
  /** Fausse pour ce qui n'est pas proposé aujourd'hui. */
  disponible: boolean
  /** Renseigné quand l'option est indisponible : pourquoi. */
  indisponible_car?: string
  /** Vrai si le calcul déroule une trajectoire dans le temps. */
  trajectoire: boolean
}

const TRANSMISSION = {
  titre: 'Transmission',
  icone: Activity,
  elements: ['β : transmission par contact', 'γ_{E} : sortie de l’exposition', 'γ_{I} : guérison'],
}

export const CATALOGUE: FicheOption[] = [
  {
    id: 'national',
    nom: 'SEIR structuré par âge',
    resume:
      'Le modèle de l’article, sur une population unique : 16 classes d’âge, à l’échelle du pays.',
    infographie: {
      objectif:
        'Projeter la propagation d’une épidémie dans la population du Maroc, classe d’âge par classe d’âge, à l’échelle du pays.',
      entrees: [
        TRANSMISSION,
        {
          titre: 'Population',
          icone: Users,
          elements: ['16 classes d’âge de cinq ans', 'Pyramide des âges du Maroc'],
        },
        {
          titre: 'Contacts',
          icone: Grid3x3,
          elements: [
            'Matrices SFM normales ou sous distanciation, ou POLYMOD',
            'Tous les lieux, ou un seul',
          ],
        },
        {
          titre: 'Conditions initiales',
          icone: Sprout,
          elements: ['E_{0}, I_{0}, R_{0}, globales ou par classe'],
        },
        {
          titre: 'Calcul',
          icone: SlidersHorizontal,
          elements: ['Horizon et pas de sortie', 'Solveur : BDF par défaut'],
        },
      ],
      equations: [
        'dS_{i}/dt = −λ_{i} S_{i}',
        'dE_{i}/dt = λ_{i} S_{i} − γ_{E} E_{i}',
        'dI_{i}/dt = γ_{E} E_{i} − γ_{I} I_{i} − α_{i} I_{i}',
        'dR_{i}/dt = γ_{I} I_{i}',
        'λ_{i} = β Σ_{j} C_{ij} I_{j}/N_{j}',
      ],
      nomModele: 'SEIR à quatre compartiments, par classe d’âge',
      variables: [
        [
          'S_{i}, E_{i}, I_{i}, R_{i}',
          'susceptibles, exposés, infectieux, rétablis de la classe i',
        ],
        ['λ_{i}', 'force d’infection subie par la classe i'],
        ['β', 'probabilité de transmission par contact'],
        ['C_{ij}', 'contacts quotidiens entre les classes i et j'],
        ['γ_{E}, γ_{I}', 'sortie de l’exposition, guérison (par jour)'],
        ['α_{i}', 'taux de mortalité de la classe i'],
      ],
      chiffres: ['16 classes d’âge', '4 compartiments', '5 jeux de contacts'],
      sorties: [
        {
          titre: 'Trajectoires S, E, I, R',
          detail: 'agrégées sur les 16 classes',
          icone: ChartLine,
        },
        { titre: 'Pic infectieux', detail: 'et jour du pic', icone: TrendingUp },
        { titre: 'Taux d’attaque', detail: 'national et par classe d’âge', icone: Percent },
        { titre: 'Incidence sur 7 jours', detail: 'pour 100 000 habitants', icone: Activity },
        { titre: 'R effectif dérivé', detail: 'diagnostic de plateforme', icone: Workflow },
        { titre: 'Matrice de contacts utilisée', icone: Grid3x3 },
      ],
      note: 'Des projections du modèle, pas des cas observés.',
    },
    interpretation:
      'Une projection du modèle, pas une observation. Les courbes décrivent ce que produisent les paramètres fournis, pas ce qui a été constaté.',
    source:
      'Lamghari et al. (2024), Math. Biosci. Eng. 21(3) — DOI 10.3934/mbe.2024193, Eq. (2.1).',
    disponible: true,
    trajectoire: true,
  },
  {
    id: 'regional',
    nom: 'SEIR métapopulation',
    resume:
      'Les mêmes équations répliquées sur les 12 régions, couplées par les déplacements de personnes.',
    infographie: {
      objectif:
        'Suivre l’épidémie région par région : les équations du SEIR structuré par âge sur les 12 régions, couplées par les déplacements.',
      entrees: [
        {
          ...TRANSMISSION,
          titre: 'Épidémiologie',
          elements: ['Tous les paramètres du SEIR structuré par âge'],
        },
        {
          titre: 'Mobilité',
          icone: Route,
          elements: [
            'Intensité de mobilité interrégionale',
            'Décroissance avec la distance (gravité)',
          ],
        },
        {
          titre: 'Régions',
          icone: MapPin,
          elements: ['Région du foyer initial', 'β local et restriction, région par région'],
        },
      ],
      equations: ['λ_{ri} = β_{r} Σ_{j} C_{ij} I_{rj}/N_{rj}', '+ transport entre régions'],
      nomModele: 'SEIR métapopulation',
      variables: [
        ['r', 'région'],
        ['β_{r}', 'transmission locale'],
        ['I_{rj}/N_{rj}', 'fraction infectieuse de la classe j dans la région r'],
      ],
      chiffres: ['12 régions', '16 classes d’âge'],
      sorties: [
        { titre: 'Indicateurs nationaux', detail: 'sur l’agrégat des régions', icone: ChartLine },
        { titre: 'Par région', detail: 'taux d’attaque, pic, jour d’arrivée', icone: MapPin },
      ],
      note: 'Chaque région reçoit la pyramide des âges nationale.',
    },
    interpretation:
      'Chaque région reçoit la pyramide des âges nationale, faute de pyramide régionale dans le paquet scientifique.',
    source:
      'Extension du modèle de Lamghari et al. aux 12 régions ; mobilité par modèle de gravité sur les distances réelles entre centroïdes.',
    disponible: ECHELLE_REGIONALE_DISPONIBLE,
    indisponible_car:
      'Adaptation maison plutôt que modèle reçu du laboratoire : elle ne pourrait pas être référencée dans un article.',
    trajectoire: true,
  },
  {
    id: 'network',
    nom: 'SEIR multi-contextes',
    resume: 'Les mêmes équations sur cinq lieux de contact, pour comparer huit interventions.',
    infographie: {
      objectif:
        'Comparer huit interventions — distanciation, restriction des déplacements, fermetures — sur une épidémie qui circule entre cinq lieux de contact.',
      entrees: [
        { ...TRANSMISSION, elements: [...TRANSMISSION.elements, 'Horizon de projection'] },
        {
          titre: 'Distanciation',
          icone: MoveHorizontal,
          elements: ['Jeu de contacts des scénarios : 0,45 m, 1,22 m ou 2 m'],
        },
        {
          titre: 'Déplacements',
          icone: Footprints,
          elements: ['Part de chaque classe d’âge qui change de lieu par jour'],
        },
      ],
      equations: ['dX_{k}/dt = SEIR(X_{k}, C_{k}) + Σ_{l} (F_{l→k} X_{l} − F_{k→l} X_{k})'],
      nomModele: 'Un SEIR par lieu, couplé par les déplacements',
      variables: [
        ['X_{k}', 'compartiments S, E, I, R du lieu k, par classe d’âge'],
        ['C_{k}', 'matrice de contacts du lieu k'],
        ['F_{k→l}', 'part qui passe chaque jour du lieu k au lieu l'],
      ],
      chiffres: ['5 lieux', '8 scénarios', '16 classes d’âge'],
      sorties: [
        {
          titre: 'Huit scénarios comparés',
          detail: 'distanciation, restrictions, fermetures',
          icone: ListChecks,
        },
        { titre: 'Pic infectieux et jour du pic', detail: 'par scénario', icone: TrendingUp },
        { titre: 'Incidence cumulée', detail: 'par scénario', icone: Sigma },
        {
          titre: 'Réduction face aux contacts normaux',
          detail: 'du pic et de l’incidence',
          icone: TrendingDown,
        },
      ],
      note: 'Ce qui se lit est l’écart entre interventions, pas une trajectoire isolée.',
    },
    interpretation:
      'Ce qui se lit ici est l’écart entre interventions, pas une trajectoire isolée. Les occupations de contextes viennent d’une répartition par âge normalisée, à remplacer par des données observées.',
    source:
      'Mode réseau du paquet scientifique fourni ; occupations dérivées du Tableau 7 de l’article.',
    disponible: true,
    trajectoire: true,
  },
  {
    id: 'contacts',
    nom: 'Matrice de contacts',
    resume: 'Consulter une matrice de contacts et ce qu’on en lit directement.',
    infographie: {
      objectif: 'Consulter une matrice de contacts et ce qu’on en lit directement.',
      entrees: [
        {
          titre: 'Contacts',
          icone: Grid3x3,
          elements: ['Jeu : normaux, sous distanciation, ou POLYMOD', 'Lieu : tous, ou un seul'],
        },
      ],
      equations: ['C_{ij}'],
      nomModele: 'Matrice de contacts 16 × 16',
      variables: [['C_{ij}', 'contacts quotidiens entre les classes i et j']],
      chiffres: ['16 classes d’âge', '5 jeux de contacts'],
      sorties: [
        { titre: 'Matrice 16 × 16', icone: Grid3x3 },
        { titre: 'Contacts par classe d’âge', icone: Users },
        { titre: 'Réduction sous distanciation', icone: TrendingDown },
      ],
      note: 'Une entrée des modèles, pas un résultat de simulation.',
    },
    interpretation:
      'Une matrice de contacts est une entrée des modèles, pas un résultat de simulation. Il n’y a ici ni temps, ni épidémie : seulement la structure des contacts.',
    source:
      'Matrices SFM du paquet fourni, et POLYMOD Maroc (Prem, Cook & Jit 2017 — DOI 10.1371/journal.pcbi.1005697).',
    disponible: false,
    indisponible_car:
      'Remplacée par « Matrices de contacts — dynamique de foule », qui lit les mêmes matrices avec les figures de leur article.',
    trajectoire: false,
  },
  {
    id: 'foule',
    nom: 'Matrices de contacts — dynamique de foule',
    resume:
      'Les contacts entre classes d’âge, lieu par lieu, et ce qu’en retire la distanciation physique.',
    infographie: {
      objectif:
        'Estimer les contacts sociaux entre groupes d’âge au Maroc et comparer les effets de la distanciation physique et des situations de panique.',
      entrees: [
        {
          titre: 'Lieu d’activité',
          icone: Building2,
          elements: [
            'Travail',
            'École',
            'Domicile / résidentiel',
            'Centre commercial',
            'Autres espaces',
          ],
        },
        {
          titre: 'Population',
          icone: Users,
          elements: [
            '16 classes d’âge',
            'Effectif de 300 piétons',
            'Caractéristiques démographiques du Maroc',
          ],
        },
        {
          titre: 'Déplacements',
          icone: Footprints,
          elements: [
            'Vitesse de marche souhaitée',
            'Distance interpersonnelle',
            'Direction des déplacements',
          ],
        },
        {
          titre: 'Scénario',
          icone: Settings,
          elements: [
            'Normal : comportement habituel',
            'Distanciation physique : distance cible de 2 m',
            'Panique : vitesse de référence 2,5 m/s (non fourni)',
          ],
        },
        {
          titre: 'Définition du contact',
          icone: ArrowLeftRight,
          elements: ['Distance inférieure à 1,8 m pendant au moins 30 secondes'],
        },
      ],
      equations: ['m_{i} dv_{i}/dt = F_{i}^{(motrice)} + F_{i}^{(sociale)} + F_{i}^{(obstacles)}'],
      nomModele: 'Modèle de forces sociales modifié',
      variables: [
        ['m_{i}', 'masse du piéton (kg)'],
        ['v_{i}', 'vitesse du piéton (m/s)'],
        ['F_{i}^{(motrice)}', 'force motrice vers la vitesse souhaitée'],
        ['F_{i}^{(sociale)}', 'interaction avec les autres piétons (attraction, répulsion)'],
        ['F_{i}^{(obstacles)}', 'interaction avec les limites et obstacles (murs, bâtiments)'],
      ],
      etapes: [
        'Trajectoires individuelles',
        'Détection des contacts (< 1,8 m, ≥ 30 s)',
        'Agrégation par groupes d’âge',
      ],
      chiffres: ['5 lieux', '300 piétons', '16 classes d’âge'],
      sorties: [
        { titre: 'Matrices de contacts par âge', detail: '16 × 16, lieu par lieu', icone: Grid3x3 },
        { titre: 'Comparaison normale / distanciation', icone: ChartColumn },
        {
          titre: 'Variation du nombre de contacts (%)',
          detail: 'par âge et par lieu',
          icone: TrendingDown,
        },
        { titre: 'Comparaison avec POLYMOD', detail: 'projetée sur le Maroc', icone: GitCompare },
      ],
      note: 'Indicateurs de contacts, pas de cas d’infection. Le paquet porte les matrices normales et sous distanciation : panique, indice d’assortativité et analyses de sensibilité de l’article n’y figurent pas.',
    },
    interpretation:
      'Les matrices sont celles que l’article a obtenues par simulation de foule ; elles ne sont pas recalculées ici. Une matrice de contacts est une entrée des modèles épidémiques, pas un résultat d’épidémie.',
    source:
      'Kanté D.S.I., Jebrane A., Boukamel A., Hakim A. (2024), Morocco’s population contact matrices: a crowd dynamics-based approach using aggregated literature data, PLoS ONE 19(3): e0296740.',
    disponible: true,
    trajectoire: false,
  },
  {
    id: 'lambda',
    nom: 'Force d’infection',
    resume: 'Qui est le plus exposé, pour une prévalence donnée, à un instant.',
    infographie: {
      objectif:
        'Mesurer, à un instant donné, l’exposition de chaque classe d’âge à l’infection pour une prévalence fixée.',
      entrees: [
        { ...TRANSMISSION, elements: ['β : probabilité de transmission par contact'] },
        {
          titre: 'Prévalence',
          icone: Percent,
          elements: ['I_{j}/N_{j} : fraction infectieuse, la même dans les 16 classes'],
        },
        { titre: 'Contacts', icone: Grid3x3, elements: ['Jeu de matrices et lieu'] },
      ],
      equations: ['λ_{i} = β Σ_{j} C_{ij} I_{j}/N_{j}'],
      nomModele: 'Le terme λ de l’Eq. (2.1), figé',
      variables: [
        ['λ_{i}', 'force d’infection subie par la classe i'],
        ['β', 'probabilité de transmission par contact'],
        ['C_{ij}', 'contacts quotidiens entre les classes i et j'],
        ['I_{j}/N_{j}', 'fraction infectieuse de la classe j'],
      ],
      chiffres: ['16 classes d’âge', 'un instant'],
      sorties: [
        { titre: 'λ_{i} pour chaque classe d’âge', icone: ChartColumn },
        { titre: 'La classe la plus exposée', icone: UserRound },
        {
          titre: 'Écart avec l’autre jeu de contacts',
          detail: 'classe par classe',
          icone: GitCompare,
        },
      ],
      note: 'Une photographie de l’exposition, pas une trajectoire.',
    },
    interpretation:
      'C’est le terme que les modèles SEIR intègrent dans le temps, regardé ici figé. Une photographie de l’exposition, pas une trajectoire : elle ne dit pas ce qui se passe ensuite.',
    source:
      'Terme λ de l’Eq. (2.1) de Lamghari et al. ; documentation fournie avec le code de calcul.',
    disponible: true,
    trajectoire: false,
  },
  {
    id: 'viral',
    nom: 'Dynamique virale intra-hôte',
    resume:
      'La charge virale chez un hôte, quand la réponse immunitaire arrive avec retard et que l’exposition varie.',
    infographie: {
      objectif:
        'Comprendre comment le délai de la réponse immunitaire et la structure des expositions influencent la dynamique virale, les pics d’infection, les rebonds et la persistance.',
      entrees: [
        {
          titre: 'Paramètres biologiques',
          icone: Bug,
          elements: [
            'r : taux de réplication',
            'γ : efficacité immunitaire',
            'τ : délai immunitaire',
            'C(0) : charge virale initiale',
          ],
        },
        {
          titre: 'Réponse immunitaire',
          icone: Shield,
          elements: [
            'Linéaire',
            'Michaelis-Menten (K)',
            'Hill (K, n)',
            'Switch-like (κ, C_{seuil})',
          ],
        },
        {
          titre: 'Exposition',
          icone: Activity,
          elements: ['Constante', 'Périodique', 'Événementielle', 'Adaptative'],
        },
        {
          titre: 'Paramètres d’exposition',
          icone: SlidersHorizontal,
          elements: [
            'ρ : taux d’exposition',
            'Période',
            'Dates des événements',
            'Largeur σ des événements',
            'Adaptation α',
          ],
        },
      ],
      equations: ['dC/dt = r C(1 − C) + ρ C_{a}(t) − γ C f(C(t − τ))'],
      nomModele: 'Équation différentielle à retard',
      variables: [
        ['C(t)', 'charge virale, normalisée'],
        ['r', 'taux de réplication virale'],
        ['ρ', 'intensité de l’exposition externe'],
        ['C_{a}(t)', 'profil d’exposition dans le temps'],
        ['γ', 'efficacité immunitaire'],
        ['f(·)', 'fonction de réponse immunitaire'],
        ['τ', 'délai de la réponse immunitaire'],
      ],
      etapes: [
        'Réplication virale logistique',
        'Exposition externe variable dans le temps',
        'Réponse immunitaire retardée',
      ],
      chiffres: ['4 réponses immunitaires', '4 profils d’exposition', '16 scénarios'],
      sorties: [
        { titre: 'Trajectoire C(t)', detail: 'évolution de la charge virale', icone: ChartLine },
        { titre: 'Pic viral C_{max}', icone: ArrowUp },
        { titre: 'Temps au pic t_{max}', icone: Clock },
        { titre: 'Retard de réponse', icone: MoveHorizontal },
        { titre: 'Temps de clairance', icone: Hourglass },
        { titre: 'Charge virale cumulée (AUC)', icone: Sigma },
        { titre: 'Amplitude des oscillations', icone: Waves },
        { titre: 'Charge finale', icone: CircleDot },
        { titre: 'Nombre de pics', icone: ChartColumn },
        { titre: 'Taux de décroissance post-pic λ_{decay}', icone: TrendingDown },
        {
          titre: 'Classification du régime',
          detail: 'stable, cycle limite, non convergent…',
          icone: Workflow,
        },
      ],
      note: 'Une charge virale normalisée, chez un hôte : pas la propagation d’une épidémie.',
    },
    interpretation:
      'Une trajectoire du modèle à retard, pour un hôte et une exposition donnés — pas une observation clinique. La grille situe le scénario parmi les seize combinaisons étudiées dans l’article.',
    source:
      'Lamghari A., Jebrane A. (2026), Delayed immune responses and heterogeneous exposure shape within-host viral dynamics, Math. Biosci. Eng. 23(6), 1799–1843 — DOI 10.3934/mbe.2026066.',
    disponible: true,
    trajectoire: true,
  },
]

export const FICHE_PAR_ID: Record<string, FicheOption> = Object.fromEntries(
  CATALOGUE.map((f) => [f.id, f]),
)

/**
 * Ce que le sélecteur propose.
 *
 * Distinct du catalogue, qui garde toutes les fiches : une option retirée du
 * choix doit continuer à nommer les exécutions déjà enregistrées sous elle.
 */
export const OPTIONS: FicheOption[] = CATALOGUE.filter((f) => f.disponible)

/** Chemin d'API de chaque option. Toutes ne s'appellent pas « simulate ». */
export const CHEMIN_API: Record<Portee, string> = {
  national: '/api/v1/national/simulate',
  regional: '/api/v1/regional/simulate',
  network: '/api/v1/network/simulate',
  contacts: '/api/v1/contact-matrix/run',
  lambda: '/api/v1/force-of-infection/run',
  foule: '/api/v1/crowd-contacts/run',
  viral: '/api/v1/viral-dynamics/run',
}

/**
 * Distingue un résultat SEIR, qui porte courbes et indicateurs, d'un résultat
 * qui se lit par ses sorties propres.
 *
 * C'est ce garde qui permet aux pages de ne pas chercher un pic infectieux là
 * où il n'y en a pas — et à TypeScript de les en empêcher.
 */
export function aUneTrajectoire(
  resultat: SimulationResult | ResultatSansTrajectoire,
): resultat is SimulationResult {
  return 'kpis' in resultat
}

/**
 * Une option que l'utilisateur peut effectivement lancer aujourd'hui.
 *
 * Lue dans le catalogue plutôt que réécrite : cette règle vivait en double, et
 * la copie n'avait pas suivi l'arrivée des trois dernières options — le bouton
 * « Continuer » restait grisé alors qu'elles étaient disponibles.
 */
export function porteeUtilisable(portee: Portee): boolean {
  return FICHE_PAR_ID[portee]?.disponible ?? false
}
