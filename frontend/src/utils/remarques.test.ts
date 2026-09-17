import { describe, expect, it } from 'vitest'
import { classerRemarques, normaliserRemarques, resumerRemarques } from './remarques'
import type { Remarque } from '../api/types'

const alerte = (id: string): Remarque => ({ id, level: 'alerte', text: `alerte ${id}` })
const note = (id: string): Remarque => ({ id, level: 'note', text: `note ${id}` })

describe('normalisation', () => {
  it('laisse passer les remarques déjà typées', () => {
    const r = alerte('a')
    expect(normaliserRemarques([r])).toEqual([r])
  })

  it('accepte le texte nu des exécutions enregistrées avant la typisation', () => {
    // Réécrire ces résultats en base reviendrait à modifier ce qui a déjà été
    // montré : on les accepte tels quels.
    expect(normaliserRemarques(['une vieille remarque'])).toEqual([
      { id: 'heritee-0', level: 'note', text: 'une vieille remarque' },
    ])
  })

  it('donne des identifiants distincts à plusieurs remarques héritées', () => {
    // Ils servent de clef React : deux identiques feraient disparaître une ligne.
    const ids = normaliserRemarques(['a', 'b', 'c']).map((r) => r.id)
    expect(new Set(ids).size).toBe(3)
  })

  it('traite une liste vide sans broncher', () => {
    expect(normaliserRemarques([])).toEqual([])
  })
})

describe('classement', () => {
  it("retient le niveau le plus élevé, qui décide de l'apparence du bandeau", () => {
    expect(classerRemarques([note('a'), alerte('b')]).niveau).toBe('alerte')
    expect(classerRemarques([note('a'), note('b')]).niveau).toBe('note')
  })

  it('sépare les deux natures', () => {
    const d = classerRemarques([alerte('a'), note('b'), note('c')])
    expect(d.alertes).toHaveLength(1)
    expect(d.notes).toHaveLength(2)
    expect(d.total).toBe(3)
  })
})

describe('résumé', () => {
  it('accorde en nombre', () => {
    expect(resumerRemarques(classerRemarques([alerte('a')]))).toBe('1 alerte')
    expect(resumerRemarques(classerRemarques([alerte('a'), alerte('b')]))).toBe('2 alertes')
    expect(resumerRemarques(classerRemarques([note('a')]))).toBe('1 note méthodologique')
    expect(resumerRemarques(classerRemarques([note('a'), note('b')]))).toBe(
      '2 notes méthodologiques',
    )
  })

  it('joint les deux natures quand elles coexistent', () => {
    expect(resumerRemarques(classerRemarques([alerte('a'), note('b'), note('c')]))).toBe(
      '1 alerte et 2 notes méthodologiques',
    )
  })

  it("n'annonce pas une nature absente", () => {
    expect(resumerRemarques(classerRemarques([note('a')]))).not.toContain('alerte')
  })
})
