import { describe, expect, it } from 'vitest'
import { CATALOGUE, CHEMIN_API, FICHE_PAR_ID, OPTIONS, aUneTrajectoire } from './catalogue'
import type { ResultatSansTrajectoire, SimulationResult } from './api/types'

/**
 * Le catalogue est ce qui empêche de confondre les options entre elles. Ces
 * tests fixent ce qu'une fiche doit dire, et ce que le garde doit distinguer.
 */

describe('catalogue', () => {
  it('connaît tous les modèles, y compris ceux qui ne sont plus proposés', () => {
    // Le catalogue garde toutes les fiches : une option retirée du choix doit
    // continuer à nommer les exécutions déjà enregistrées sous elle.
    expect(CATALOGUE.map((f) => f.id)).toEqual([
      'national',
      'regional',
      'network',
      'contacts',
      'foule',
      'lambda',
      'viral',
    ])
  })

  it('ne propose que les modèles reçus du laboratoire', () => {
    // La métapopulation régionale est une adaptation maison : elle ne pourrait
    // pas être référencée dans un article, donc elle n'est pas offerte. La
    // matrice de contacts seule cède la place aux figures de son article.
    expect(OPTIONS.map((f) => f.id)).toEqual(['national', 'network', 'foule', 'lambda', 'viral'])
    expect(OPTIONS.some((f) => f.id === 'regional' || f.id === 'contacts')).toBe(false)
  })

  it('met chaque option en infographie, sans case vide', () => {
    // Une infographie à trous ne distingue rien : c'est précisément ce qu'elle
    // doit faire.
    for (const fiche of CATALOGUE) {
      const g = fiche.infographie
      expect(fiche.nom, fiche.id).toBeTruthy()
      expect(fiche.resume, fiche.id).toBeTruthy()
      expect(g.objectif, fiche.id).toBeTruthy()
      expect(g.entrees.length, fiche.id).toBeGreaterThan(0)
      expect(
        g.entrees.every((e) => e.elements.length > 0),
        fiche.id,
      ).toBe(true)
      expect(g.equations.length, fiche.id).toBeGreaterThan(0)
      expect(g.variables.length, fiche.id).toBeGreaterThan(0)
      expect(g.chiffres.length, fiche.id).toBeGreaterThan(0)
      expect(g.sorties.length, fiche.id).toBeGreaterThan(0)
      expect(fiche.interpretation, fiche.id).toBeTruthy()
      expect(fiche.source, fiche.id).toBeTruthy()
    }
  })

  it('nomme chaque option par son modèle, pas par son échelle', () => {
    // Trois options sont le même modèle appliqué à des découpages différents :
    // les nommer « nationale » et « régionale » masquait précisément cela.
    const noms = CATALOGUE.map((f) => f.nom)
    expect(noms.filter((n) => n.startsWith('SEIR'))).toHaveLength(3)
    expect(noms.some((n) => n.toLowerCase().includes('échelle'))).toBe(false)
  })

  it('dit pourquoi une option indisponible ne l’est pas', () => {
    for (const fiche of CATALOGUE) {
      if (!fiche.disponible) expect(fiche.indisponible_car, fiche.id).toBeTruthy()
    }
  })

  it('distingue les calculs instantanés des trajectoires', () => {
    expect(FICHE_PAR_ID.contacts.trajectoire).toBe(false)
    expect(FICHE_PAR_ID.foule.trajectoire).toBe(false)
    expect(FICHE_PAR_ID.lambda.trajectoire).toBe(false)
    expect(FICHE_PAR_ID.national.trajectoire).toBe(true)
    expect(FICHE_PAR_ID.network.trajectoire).toBe(true)
    expect(FICHE_PAR_ID.viral.trajectoire).toBe(true)
  })

  it('donne un chemin d’API à chaque option', () => {
    // Deux d'entre elles ne s'appellent pas « simulate » : une concaténation
    // sur la portée enverrait la requête dans le vide.
    for (const fiche of CATALOGUE) {
      expect(CHEMIN_API[fiche.id], fiche.id).toMatch(/^\/api\/v1\//)
    }
    expect(CHEMIN_API.contacts).not.toContain('simulate')
    expect(CHEMIN_API.lambda).not.toContain('simulate')
    expect(CHEMIN_API.foule).toBe('/api/v1/crowd-contacts/run')
    expect(CHEMIN_API.viral).toBe('/api/v1/viral-dynamics/run')
  })
})

describe('aUneTrajectoire', () => {
  it('reconnaît un résultat qui porte des indicateurs', () => {
    const resultat = { kpis: {}, curves: {} } as unknown as SimulationResult
    expect(aUneTrajectoire(resultat)).toBe(true)
  })

  it('écarte un calcul instantané', () => {
    // Sans ce garde, la page de résultats chercherait un pic là où il n'y a
    // pas d'axe temporel.
    const resultat = { outputs: {}, scenario: {} } as unknown as ResultatSansTrajectoire
    expect(aUneTrajectoire(resultat)).toBe(false)
  })
})
