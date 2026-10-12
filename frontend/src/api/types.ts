/**
 * Types du contrat d'API m2covid.
 *
 * Transcrits depuis `app/schemas.py` et `app/services/model_adapter.py`.
 * Toute modification du backend doit être répercutée ici — c'est le seul
 * endroit du frontend qui connaît la forme des données du serveur.
 */

export type ContactSet = 'normal' | 'id_045m' | 'pd_122m' | 'sd_200m' | 'polymod'
export type Solver = 'BDF' | 'RK45' | 'Radau' | 'LSODA'
/**
 * Les options de calcul.
 *
 * « Portée » est un abus de langage hérité des deux premières : `contacts` et
 * `lambda` ne sont pas des échelles mais des calculs instantanés, et `network`
 * compare des scénarios au lieu d'en dérouler un. Le mot est gardé parce que
 * c'est ce que choisit l'utilisateur au même endroit.
 */
export type Portee = 'national' | 'regional' | 'network' | 'contacts' | 'lambda' | 'foule' | 'viral'

export interface Option {
  value: string
  label: string
}

export interface GroupeEntrees {
  id: string
  label: string
  summary: string
}

export interface ModelMetadata {
  model: string
  population_total: number
  population_by_age: number[]
  age_labels: string[]
  contact_sets: Option[]
  contexts_by_contact_set: { sfm: Option[]; polymod: Option[] }
  solvers: Solver[]
  defaults: SimulationRequest
  /** Valeurs de l'article pour la dynamique virale (Tableau 3, Annexe A1). */
  viral_defaults: ViralDynamicsRequest
  capabilities: Record<string, boolean>
  scientific_notes: string[]
  input_groups: GroupeEntrees[]
}

/** Un scalaire signifie « la même valeur dans chacune des 16 classes d'âge ». */
export type EtatInitial = number | number[]

export interface SimulationRequest {
  t_end: number
  output_step_days: number
  beta: number
  gammaE: number
  gammaI: number
  initial_exposed_per_age: EtatInitial
  initial_infectious_per_age: EtatInitial
  initial_recovered_per_age: EtatInitial
  contact_set: ContactSet
  context: string
  solver: Solver
}

/** Niveau d'une remarque — voir `app/services/indicators.py`. */
export type NiveauRemarque = 'alerte' | 'note'

/**
 * Une remarque adressée à l'utilisateur.
 *
 * `alerte` dépend du scénario : un choix de l'utilisateur ou un résultat
 * inhabituel. `note` porte une limite du modèle, vraie quoi qu'on lance —
 * l'afficher comme une alerte apprendrait à ne plus lire les alertes.
 */
export interface Remarque {
  id: string
  level: NiveauRemarque
  text: string
}

export interface Kpis {
  peak_infectious: number
  peak_day: number
  cumulative_incidence: number
  incidence_7d: number
  incidence_7d_per_100k: number
  attack_rate_percent: number
  attack_rate_65plus_percent: number
  cumulative_mortality_removal: number
  r_effective_initial_derived: number | null
  r_effective_final_derived: number | null
  r_effective_peak_derived: number | null
  infectious_final: number
  susceptible_final: number
  exposed_final: number
  recovered_final: number
}

export interface Courbes {
  time_days: number[]
  S: number[]
  E: number[]
  I: number[]
  R: number[]
  R_effective_derived: number[]
}

export interface RisqueParAge {
  age_labels: string[]
  peak_infectious: number[]
  peak_day: number[]
  attack_rate_percent: number[]
  cumulative_incidence: number[]
  cumulative_mortality_removal: number[]
}

export interface SimulationResult {
  contact_matrix?: MatriceContacts
  provenance?: { engine_sha256: string; data_sha256: string }
  scenario: {
    contact_set: ContactSet
    contact_set_label: string
    context: string
    context_label: string
    horizon_days: number
    solver: Solver
    scope: Portee
  }
  inputs: {
    beta: number
    gammaE: number
    gammaI: number
    initial_exposed_per_age: EtatInitial
    initial_infectious_per_age: EtatInitial
    initial_recovered_per_age: EtatInitial
  }
  kpis: Kpis
  curves: Courbes
  risk_by_age: RisqueParAge
  quality: {
    mass_balance_relative_error: number
    minimum_state: number
  }
  /**
   * Remarques du modèle. Les exécutions enregistrées avant la typisation ne
   * portent que du texte : `normaliserRemarques` ramène les deux formes à une.
   */
  warnings: (string | Remarque)[]
  /** Présent seulement pour une exécution régionale. */
  regional?: DetailRegional
  /** Identifiant sous lequel le serveur a conservé l'exécution. */
  simulation_id?: number
}

/* ── Échelle régionale ──────────────────────────────────────────────────── */

export type RepartitionInitiale = 'proportional' | 'focus'

/**
 * Ce que l'utilisateur peut corriger région par région avant de lancer.
 *
 * Le paquet scientifique ne porte aucune estimation régionale de transmission.
 * Plutôt que d'en inventer une, le modèle tourne sur le β national partout et
 * laisse renseigner une valeur à qui dispose de l'information.
 */
export interface SurchargeRegion {
  region: string
  /** `null` conserve le β national. */
  beta?: number | null
  /** Multiplicateur ∈ [0,1] sur les échanges. 0 isole la région. */
  mobility?: number | null
}

export interface RegionalSimulationRequest extends SimulationRequest {
  /** Part de la population nationale changeant de région chaque jour. */
  mobility_rate: number
  gravity_attraction: number
  gravity_decay: number
  initial_distribution: RepartitionInitiale
  seed_region: string | null
  regions: SurchargeRegion[]
}

/** Indicateurs d'une région, sur les mêmes définitions que les nationaux. */
export interface LigneRegion {
  id: string
  nom: string
  population: number
  peak_infectious: number
  peak_day: number
  peak_prevalence_percent: number
  attack_rate_percent: number
  cumulative_incidence: number
  incidence_7d: number
  incidence_7d_per_100k: number
  /** Jour du premier cas infectieux ; `null` si l'épidémie n'y arrive jamais. */
  arrival_day: number | null
  infectious_final: number
  beta: number
  daily_departure_rate: number
  daily_departures: number
}

export interface DetailRegional {
  mobility_rate: number
  gravity_attraction: number
  gravity_decay: number
  initial_distribution: RepartitionInitiale
  seed_region: string | null
  daily_movers: number
  regions: LigneRegion[]
  /** Prévalence par région, indexée par identifiant. */
  infectious_by_region: Record<string, number[]>
  time_days: number[]
}

/** Données de référence des 12 régions, servies avant toute simulation. */
export interface ReferenceRegion {
  id: string
  nom: string
  chef_lieu: string
  population: number
  part_population: number
  population_rgph_2014: number
  densite_hab_km2: number
  urbanisation: number
  centroide: [number, number]
}

export interface ReferenceRegions {
  population_total: number
  sources: {
    populations: string
    population_rgph_2014: number
    geometry: string
    generated_by: string
  }
  regions: ReferenceRegion[]
  distances_km: number[][]
  notes: string[]
  defaults: {
    mobility_rate: number
    gravity_attraction: number
    gravity_decay: number
    initial_distribution: RepartitionInitiale
    seed_region: string
  }
}

/* ── Options sans trajectoire ───────────────────────────────────────────── */

export interface ContactMatrixRequest {
  contact_set: ContactSet
  context: string
}

export interface ForceOfInfectionRequest extends ContactMatrixRequest {
  beta: number
  /** Iⱼ/Nⱼ : un scalaire vaut pour les 16 classes, une liste en donne 16. */
  prevalence_per_age: EtatInitial
}

export interface NetworkSimulationRequest {
  t_end: number
  output_step_days: number
  beta: number
  gammaE: number
  gammaI: number
  distancing_contact_set: 'id_045m' | 'pd_122m' | 'sd_200m'
  base_flow_rate: number
}

/** Ce qu'on lit d'une matrice de contacts sans rien intégrer. */
export interface SortiesMatrice {
  age_labels: string[]
  matrix: number[][]
  contacts_par_age: number[]
  total: number
  max_value: number
  moyenne_contacts: number
  classe_la_plus_exposee: string
  /** Absent pour le jeu de référence, qui n'a rien à quoi se comparer. */
  comparaison?: {
    reference: string
    reference_label: string
    contacts_par_age: number[]
    reduction_par_age_percent: number[]
    reduction_totale_percent: number
  }
}

export interface SortiesLambda {
  age_labels: string[]
  prevalence_par_age: number[]
  lambda_par_age: number[]
  lambda_max: number
  lambda_moyenne: number
  classe_la_plus_exposee: string
  comparaison: {
    contact_set: ContactSet
    contact_set_label: string
    lambda_par_age: number[]
    ecart_par_age_percent: number[]
  }
}

export interface LigneScenario {
  id: string
  nom: string
  reference: boolean
  peak_infectious: number
  peak_day: number
  cumulative_incidence: number
  attack_rate_percent: number
  infectious_person_days: number
  /** `null` sur la ligne de référence : elle ne se compare pas à elle-même. */
  reduction_incidence_percent: number | null
  reduction_pic_percent: number | null
  mass_balance_relative_error: number
}

export interface SortiesReseau {
  context_labels: string[]
  scenarios: LigneScenario[]
  time_days: number[]
  infectious_by_scenario: Record<string, number[]>
}

/* ── Matrices de contacts par dynamique de foule (Kanté et al. 2024) ──────── */

export type JeuDistanciation = 'sd_200m' | 'pd_122m' | 'id_045m'

export interface CrowdContactsRequest {
  distancing_contact_set: JeuDistanciation
}

/** Une ligne du tableau « contacts par lieu d'activité ». */
export interface LigneLieu {
  id: string
  nom: string
  contacts_moyens_normale: number
  contacts_moyens_distanciation: number
  /** Négative quand une distance uniforme augmente les contacts du lieu. */
  reduction_percent: number
  classe_la_plus_exposee: string
}

export interface SortiesFoule {
  age_labels: string[]
  /** Dans l'ordre des figures de l'article ; le dernier est la moyenne des cinq. */
  lieux: { id: string; nom: string }[]
  normale: Record<string, number[][]>
  distanciation: Record<string, number[][]>
  /** POLYMOD projetée sur le Maroc : moyenne de ses quatre lieux. */
  polymod: number[][]
  /** `null` là où une classe n'a aucun contact dans le lieu : rien ne peut y baisser. */
  decroissance: Record<string, (number | null)[]>
  par_lieu: LigneLieu[]
}

/* ── Dynamique virale intra-hôte (Lamghari & Jebrane 2026) ──────────────── */

export type ReponseImmunitaire = 'Linéaire' | 'Michaelis-Menten' | 'Hill-type' | 'Switch-like'
export type ProfilExposition = 'Constante' | 'Périodique' | 'Événementielle' | 'Adaptative'

/** Sous les symboles du fichier de paramètres remis avec le modèle. */
export interface ViralDynamicsRequest {
  reponse_immunitaire: ReponseImmunitaire
  profil_exposition: ProfilExposition
  r: number
  gamma: number
  tau: number
  rho: number
  C0: number
  K: number
  n: number
  kappa: number
  C_etoile: number
  C0_exp: number
  T: number
  niveau_moy: number
  amp: number
  t_e: number[]
  sigma: number
  alpha: number
  T_sim: number
  dt: number
}

export type Regime = 'stable' | 'equilibrium' | 'limit_cycle' | 'non_convergent' | 'unstable'

/** Les métriques de l'auteur, sous ses noms. `null` quand elles sont indéfinies. */
export interface MetriquesVirales {
  C_max: number
  t_max: number
  Lag: number | null
  AUC: number
  Amp: number
  C_final: number
  N_peaks: number
  T_rel: number
  lambda: number | null
  R2: number | null
  regime: Regime
  regime_label: string
}

export interface CelluleGrille {
  regime: Regime
  regime_label: string
  C_max: number | null
  t_max: number | null
  AUC: number | null
  lambda: number | null
}

export interface SortiesViral {
  /** Allégée pour le tracé ; les métriques viennent de la grille complète. */
  trajectoire: { t: number[]; C: number[]; Ca: number[] }
  metriques: MetriquesVirales
  /** Début de la fenêtre de la figure 2 : les 30 derniers % de l'horizon. */
  zoom_debut: number
  enveloppes: { maxima: [number, number][]; minima: [number, number][] }
  /** log|C − C*| = origine + pente·t. `null` quand l'ajustement est impossible. */
  ajustement: { c_etoile: number; pente: number; origine: number } | null
  grille: {
    reponses: ReponseImmunitaire[]
    profils: ProfilExposition[]
    cellules: CelluleGrille[][]
  }
}

/**
 * Résultat d'une option qui se lit par ses sorties.
 *
 * Volontairement dépourvu de `kpis` et de `curves` : ces indicateurs sont ceux
 * d'une épidémie SEIR, qu'aucune de ces options ne déroule.
 */
export interface ResultatSansTrajectoire {
  scenario: {
    scope: Portee
    contact_set?: ContactSet
    contact_set_label: string
    context?: string
    context_label: string
    horizon_days?: number
    solver?: string
    distancing_contact_set?: string
    distancing_label?: string
  }
  inputs: Record<string, unknown>
  outputs: SortiesMatrice | SortiesLambda | SortiesReseau | SortiesFoule | SortiesViral
  warnings: (string | Remarque)[]
  simulation_id?: number
}

/* ── File de tâches ─────────────────────────────────────────────────────── */

/**
 * État d'une simulation déposée.
 *
 * Le serveur n'exécute plus le calcul dans la requête : il l'inscrit dans une
 * file et rend un identifiant. Quatre états seulement, ceux qui changent
 * quelque chose pour l'utilisateur — RQ en distingue davantage, mais les
 * exposer obligerait l'interface à savoir ce qu'ils signifient.
 */
export type EtatTache = 'en_attente' | 'en_cours' | 'terminee' | 'echouee'

export interface TacheAcceptee {
  job_id: string
  status: EtatTache
  /** Rang dans la file, cette tâche comprise. */
  position: number | null
}

export interface EtatTacheReponse extends TacheAcceptee {
  /** Renseigné à l'aboutissement : où lire le résultat, qui est en base. */
  simulation_id: number | null
  error: string | null
}

/* ── Historique conservé par le serveur ─────────────────────────────────── */

/** Ce que porte la liste : de quoi dessiner l'historique, sans les payloads. */
export interface ResumeSimulationApi {
  id: number
  created_at: string
  scope: Portee
  contact_set_label: string
  context_label: string
  horizon_days: number
  solver: Solver
  peak_infectious: number
  peak_day: number
  attack_rate_percent: number
}

/** Une exécution complète, telle qu'elle a été lancée et telle qu'elle a été vue. */
export interface DetailSimulationApi extends ResumeSimulationApi {
  request: SimulationRequest | RegionalSimulationRequest
  result: SimulationResult
}

export interface MatriceContacts {
  contact_set: ContactSet
  contact_set_label: string
  context: string
  context_label: string
  age_labels: string[]
  matrix: number[][]
  max_value: number
}

/* ── Transmission aérienne : résultats publiés ──────────────────────────── */

/** Les figures 4 et 6 de Kanté et al. (2023), tirées des sorties de leur simulateur. */
export interface ResultatsAeriens {
  age_labels: string[]
  /** Virus inhalé par classe d'âge (copies) ; `null` pour une classe absente du lieu. */
  lieux: { id: string; nom: string; moyenne: (number | null)[]; erreur: (number | null)[] }[]
  masques: {
    parts_percent: number[]
    types: { id: string; nom: string; reduction_percent: number[]; erreur_percent: number[] }[]
  }
}
