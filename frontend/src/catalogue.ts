import type { Portee, ResultatSansTrajectoire, SimulationResult } from './api/types'
import { ECHELLE_REGIONALE_DISPONIBLE } from './config'

/**
 * Ce que chaque option calcule, dit en clair.
 *
 * Écrit sur le modèle de la documentation fournie avec le code de la force
 * d'infection : objectif, formulation, entrées, sorties, interprétation. Cette
 * fiche n'est pas de l'habillage — c'est elle qui permet de ne pas confondre
 * deux options, et d'écarter l'idée qu'elles feraient toutes la même chose à
 * des échelles différentes.
 */
export interface FicheOption {
  id: Portee
  nom: string
  /** Une phrase, pour la carte de sélection. */
  resume: string
  /** Notation de l'article, telle qu'elle s'écrit. */
  formule: string
  /** Ce que le calcul consomme. */
  entrees: string[]
  /** Ce qu'il rend. */
  sorties: string[]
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

export const CATALOGUE: FicheOption[] = [
  {
    id: 'national',
    nom: 'SEIR structuré par âge',
    resume:
      'Le modèle de l’article, sur une population unique : 16 classes d’âge, à l’échelle du pays.',
    formule: 'dS/dt = −λᵢSᵢ,  dEᵢ/dt = λᵢSᵢ − γE·Eᵢ,  λᵢ = β Σⱼ Cᵢⱼ Iⱼ/Nⱼ',
    entrees: [
      'β, γE, γI — transmission et transitions',
      'Conditions initiales E₀, I₀, R₀, par classe d’âge ou globales',
      'Jeu de matrices de contacts et contexte social',
      'Horizon et pas de sortie, solveur numérique',
    ],
    sorties: [
      'Trajectoires S, E, I, R agrégées sur les 16 classes',
      'Pic infectieux et jour du pic, taux d’attaque, incidence',
      'Risque par classe d’âge, R effectif dérivé',
    ],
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
    formule: 'λ_ri = β_r Σⱼ Cᵢⱼ I_rj/N_rj,  + transport entre régions',
    entrees: [
      'Tous les paramètres du SEIR structuré par âge',
      'Intensité de mobilité interrégionale et décroissance avec la distance',
      'Région du foyer initial',
      'β local et restriction de déplacement, région par région',
    ],
    sorties: [
      'Les mêmes indicateurs que le SEIR structuré par âge, sur l’agrégat',
      'Par région : taux d’attaque, pic, jour d’arrivée de l’épidémie',
    ],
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
    formule:
      'Le même SEIR par contexte, + flux F entre ménages, écoles, travail, public, commerces',
    entrees: [
      'β, γE, γI et horizon',
      'Jeu de contacts appliqué aux scénarios de distanciation',
      'Part de chaque classe d’âge qui change de contexte par jour',
    ],
    sorties: [
      'Huit scénarios comparés : distanciation, restriction des déplacements, fermeture du travail, des écoles, des espaces publics, des commerces',
      'Pour chacun : pic, incidence cumulée, et la réduction par rapport aux contacts normaux',
    ],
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
    formule: 'Cᵢⱼ — nombre moyen de contacts quotidiens entre les classes i et j',
    entrees: [
      'Type de contacts : normaux, ou sous distanciation',
      'Contexte social : tous, ménages, écoles, travail, espaces publics, commerces',
    ],
    sorties: [
      'La matrice 16 × 16',
      'Nombre de contacts par classe d’âge, moyenne, classe la plus exposée',
      'Sous distanciation : la réduction par rapport aux contacts normaux, classe par classe',
    ],
    interpretation:
      'Une matrice de contacts est une entrée des modèles, pas un résultat de simulation. Il n’y a ici ni temps, ni épidémie : seulement la structure des contacts.',
    source:
      'Matrices SFM du paquet fourni, et POLYMOD Maroc (Prem, Cook & Jit 2017 — DOI 10.1371/journal.pcbi.1005697).',
    disponible: true,
    trajectoire: false,
  },
  {
    id: 'lambda',
    nom: 'Force d’infection',
    resume: 'Qui est le plus exposé, pour une prévalence donnée, à un instant.',
    formule: 'λᵢ = β Σⱼ Cᵢⱼ (Iⱼ/Nⱼ)',
    entrees: [
      'β — probabilité de transmission par contact',
      'Iⱼ/Nⱼ — la fraction infectieuse de chaque classe d’âge',
      'Type de contacts et contexte social',
    ],
    sorties: [
      'λᵢ pour chacune des 16 classes d’âge',
      'La classe la plus exposée',
      'L’écart avec l’autre jeu de contacts, classe par classe',
    ],
    interpretation:
      'C’est le terme que les modèles SEIR intègrent dans le temps, regardé ici figé. Une photographie de l’exposition, pas une trajectoire : elle ne dit pas ce qui se passe ensuite.',
    source:
      'Terme λ de l’Eq. (2.1) de Lamghari et al. ; documentation fournie avec le code de calcul.',
    disponible: true,
    trajectoire: false,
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
}

/**
 * Distingue un résultat qui déroule une trajectoire d'un calcul instantané.
 *
 * C'est ce garde qui permet aux pages de ne pas chercher un pic là où il n'y
 * a pas d'axe temporel — et à TypeScript de les en empêcher.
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
