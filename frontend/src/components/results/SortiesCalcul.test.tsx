import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import SortiesCalcul from './SortiesCalcul'
import type { ResultatSansTrajectoire } from '../../api/types'

/**
 * Ces trois options n'affichent que leurs sorties. Ce que ces tests fixent,
 * c'est qu'elles les affichent vraiment — et qu'elles ne prétendent pas à des
 * indicateurs qu'elles n'ont pas.
 */

const AGES = Array.from({ length: 16 }, (_, i) => `${i * 5}-${i * 5 + 4}`)

// Les figures de foule dessinent près de 2 000 cases SVG : plus de 5 s quand
// toute la suite tourne en parallèle sur une machine chargée.
vi.setConfig({ testTimeout: 20_000 })

function resultat(scope: string, outputs: unknown, inputs = {}): ResultatSansTrajectoire {
  return {
    scenario: {
      scope,
      contact_set: 'normal',
      contact_set_label: 'Normal (SFM)',
      context: 'all',
      context_label: 'Tous les contextes',
    },
    inputs,
    outputs,
    warnings: [],
  } as unknown as ResultatSansTrajectoire
}

describe('matrice de contacts', () => {
  const sorties = {
    age_labels: AGES,
    matrix: AGES.map(() => AGES.map(() => 1.5)),
    contacts_par_age: AGES.map(() => 24),
    total: 384,
    max_value: 1.5,
    moyenne_contacts: 24,
    classe_la_plus_exposee: '35-39',
  }

  it('affiche la matrice complète', () => {
    render(<SortiesCalcul resultat={resultat('contacts', sorties)} />)
    expect(screen.getByText(/Matrice 16 × 16/)).toBeInTheDocument()
    // 16 lignes de données, chacune avec son en-tête de classe.
    expect(screen.getAllByRole('row')).toHaveLength(16 + 1 + 17)
  })

  it('nomme la classe la plus exposée', () => {
    render(<SortiesCalcul resultat={resultat('contacts', sorties)} />)
    expect(screen.getAllByText('35-39').length).toBeGreaterThan(0)
  })

  it('n’affiche pas de comparaison pour le jeu de référence', () => {
    render(<SortiesCalcul resultat={resultat('contacts', sorties)} />)
    expect(screen.queryByText(/Réduction$/)).not.toBeInTheDocument()
  })

  it('affiche la réduction quand il y a une référence', () => {
    const avec = {
      ...sorties,
      comparaison: {
        reference: 'normal',
        reference_label: 'Normal (SFM)',
        contacts_par_age: AGES.map(() => 40),
        reduction_par_age_percent: AGES.map(() => 40),
        reduction_totale_percent: 40,
      },
    }
    render(<SortiesCalcul resultat={resultat('contacts', avec)} />)
    expect(screen.getByText(/vs Normal/)).toBeInTheDocument()
  })
})

describe('force d’infection', () => {
  const sorties = {
    age_labels: AGES,
    prevalence_par_age: AGES.map(() => 0.01),
    lambda_par_age: AGES.map((_, i) => 0.001 * (i + 1)),
    lambda_max: 0.016,
    lambda_moyenne: 0.0085,
    classe_la_plus_exposee: '75-79',
    comparaison: {
      contact_set: 'sd_200m',
      contact_set_label: 'Distance 2,00 m (SFM)',
      lambda_par_age: AGES.map(() => 0.0005),
      ecart_par_age_percent: AGES.map(() => 90),
    },
  }

  it('donne un λ par classe d’âge', () => {
    render(<SortiesCalcul resultat={resultat('lambda', sorties)} />)
    expect(screen.getByText(/Force d'infection par classe/)).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(17)
  })

  it('annonce à quoi il se compare', () => {
    render(<SortiesCalcul resultat={resultat('lambda', sorties)} />)
    expect(screen.getByText(/Distance 2,00 m/)).toBeInTheDocument()
  })
})

describe('réseau des contextes sociaux', () => {
  const sorties = {
    context_labels: ['Ménages', 'Écoles', 'Travail', 'Espaces publics', 'Commerces'],
    scenarios: [
      {
        id: 'contacts_normaux',
        nom: 'Contacts normaux',
        reference: true,
        peak_infectious: 32_000_000,
        peak_day: 80,
        cumulative_incidence: 1,
        attack_rate_percent: 99,
        infectious_person_days: 1,
        reduction_incidence_percent: null,
        reduction_pic_percent: null,
        mass_balance_relative_error: 1e-9,
      },
      {
        id: 'distanciation',
        nom: 'Distanciation',
        reference: false,
        peak_infectious: 1_000_000,
        peak_day: 90,
        cumulative_incidence: 1,
        attack_rate_percent: 50,
        infectious_person_days: 1,
        reduction_incidence_percent: 70,
        reduction_pic_percent: 96.9,
        mass_balance_relative_error: 1e-9,
      },
    ],
    time_days: [0, 1],
    infectious_by_scenario: {},
  }

  it('met les scénarios en regard', () => {
    render(<SortiesCalcul resultat={resultat('network', sorties)} />)
    expect(screen.getByText('Distanciation')).toBeInTheDocument()
    expect(screen.getByText(/96,9 %/)).toBeInTheDocument()
  })

  it('laisse vide la réduction de la référence', () => {
    // « 0,0 % » par rapport à soi-même se lirait comme une mesure.
    render(<SortiesCalcul resultat={resultat('network', sorties)} />)
    const ligne = screen.getByText('Contacts normaux').closest('tr')
    expect(ligne?.textContent).toContain('—')
  })
})

describe('matrices de contacts par dynamique de foule', () => {
  const LIEUX = [
    { id: 'work', nom: 'Travail' },
    { id: 'public', nom: 'Autres espaces' },
    { id: 'ensemble', nom: 'Moyenne des cinq lieux' },
  ]
  const matrice = AGES.map(() => AGES.map(() => 0.5))
  const parLieu = (reduction: number) =>
    LIEUX.map((l) => ({
      ...l,
      contacts_moyens_normale: 8,
      contacts_moyens_distanciation: 0.5,
      reduction_percent: reduction,
      classe_la_plus_exposee: '35-39',
    }))
  const sorties = (reduction: number) => ({
    age_labels: AGES,
    lieux: LIEUX,
    normale: Object.fromEntries(LIEUX.map((l) => [l.id, matrice])),
    distanciation: Object.fromEntries(LIEUX.map((l) => [l.id, matrice])),
    polymod: matrice,
    decroissance: Object.fromEntries(LIEUX.map((l) => [l.id, AGES.map(() => reduction)])),
    par_lieu: parLieu(reduction),
  })

  it('ne montre que les quatre figures de l’article', () => {
    render(<SortiesCalcul resultat={resultat('foule', sorties(93.75))} />)
    const titres = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titres).toEqual([
      'Figure 1 — Matrices de contacts normales',
      'Figure 2 — Matrices sous distanciation',
      'Figure 3 — Comparaison avec POLYMOD projetée sur le Maroc',
      'Figure 4 — Baisse du taux de contact par âge et par lieu',
    ])
  })

  it('dit qu’une valeur négative est une hausse quand une distance uniforme ajoute des contacts', () => {
    render(<SortiesCalcul resultat={resultat('foule', sorties(-150))} />)
    expect(screen.getByText(/Une valeur négative est une hausse/)).toBeInTheDocument()
  })
})

describe('dynamique virale intra-hôte', () => {
  const cellule = (regime: string, regime_label: string) => ({
    regime,
    regime_label,
    C_max: 1.1,
    t_max: 4.3,
    AUC: 98,
    lambda: 1e-5,
  })
  const sorties = {
    trajectoire: { t: [0, 50, 100], C: [0.01, 1, 1], Ca: [0.75, 0.75, 0.75] },
    metriques: {
      C_max: 1.097,
      t_max: 4.26,
      Lag: 91.3,
      AUC: 98.23,
      Amp: 0.056,
      C_final: 1.004,
      N_peaks: 10,
      T_rel: 7.76,
      lambda: 1.97e-5,
      R2: 0.15,
      regime: 'non_convergent',
      regime_label: 'Non convergent',
    },
    zoom_debut: 70,
    enveloppes: { maxima: [], minima: [] },
    ajustement: null,
    grille: {
      reponses: ['Linéaire', 'Michaelis-Menten', 'Hill-type', 'Switch-like'],
      profils: ['Constante', 'Périodique', 'Événementielle', 'Adaptative'],
      cellules: [0, 1, 2, 3].map((i) =>
        [0, 1, 2, 3].map((j) =>
          i === 0 && j === 0
            ? cellule('stable', 'Stable')
            : cellule('non_convergent', 'Non convergent'),
        ),
      ),
    },
  }
  const entrees = { reponse_immunitaire: 'Hill-type', profil_exposition: 'Périodique' }

  it('reprend les quatre figures retenues avec l’auteur', () => {
    render(<SortiesCalcul resultat={resultat('viral', sorties, entrees)} />)
    for (const figure of [/^Figure 1/, /^Figure 2/, /^Figure 3/, /^Figure 4/]) {
      expect(screen.getByRole('heading', { name: figure })).toBeInTheDocument()
    }
    // λ_decay est minuscule : il s'écrit en notation scientifique, pas « 0 ».
    expect(screen.getAllByText('1,97e-5').length).toBeGreaterThan(0)
  })

  it('encadre le scénario lancé dans la grille des seize', () => {
    render(<SortiesCalcul resultat={resultat('viral', sorties, entrees)} />)
    const choisie = screen.getByText(/votre scénario/).closest('td')
    const ligne = choisie?.closest('tr')
    expect(ligne?.querySelector('th')).toHaveTextContent('Hill-type')
    expect([...(ligne?.querySelectorAll('td') ?? [])].indexOf(choisie!)).toBe(1)
  })
})
