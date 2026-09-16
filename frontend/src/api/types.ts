/**
 * Types du contrat d'API EPIMAP·MA.
 *
 * Transcrits depuis `app/schemas.py` et `app/services/model_adapter.py`.
 * Toute modification du backend doit être répercutée ici — c'est le seul
 * endroit du frontend qui connaît la forme des données du serveur.
 */

export type ContactSet = 'normal' | 'id_045m' | 'pd_122m' | 'sd_200m' | 'polymod'
export type Solver = 'BDF' | 'RK45' | 'Radau' | 'LSODA'
export type Portee = 'national' | 'regional'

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
  scenario: {
    contact_set: ContactSet
    contact_set_label: string
    context: string
    context_label: string
    horizon_days: number
    solver: Solver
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
  warnings: string[]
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
