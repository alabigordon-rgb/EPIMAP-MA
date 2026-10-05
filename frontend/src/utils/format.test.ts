import { describe, expect, it } from 'vitest'
import { compact, decimal, nombre, pourcent } from './format'

describe('précision des indicateurs', () => {
  it('préserve la lecture du seuil de R et des incidences faibles', () => {
    expect(decimal(0.6)).toBe('0,6')
    expect(decimal(1.04)).toBe('1,04')
    expect(decimal(0.00001)).not.toBe('0')
    expect(decimal(null)).toBe('—')
  })
})

/**
 * Ces trois fonctions écrivent tous les chiffres que l'utilisateur lit. Une
 * erreur ici ne plante rien : elle affiche simplement un résultat faux, ce qui
 * est pire.
 */

describe('nombre', () => {
  it('arrondit et groupe à la française', () => {
    // L'espace de groupement de fr-FR est insécable étroit, pas une espace.
    expect(nombre(1234567.8)).toMatch(/^1\s?234\s?568$/u)
  })

  it('traite une valeur absente comme zéro plutôt que de planter', () => {
    expect(nombre(null)).toBe('0')
    expect(nombre(undefined)).toBe('0')
  })
})

describe('pourcent', () => {
  it('multiplie par cent et écrit la virgule décimale', () => {
    expect(pourcent(0.4567)).toBe('45,7 %')
  })

  it('respecte le nombre de décimales demandé', () => {
    expect(pourcent(0.4567, 2)).toBe('45,67 %')
    expect(pourcent(0.4567, 0)).toBe('46 %')
  })

  it('accepte zéro sans le confondre avec une valeur absente', () => {
    expect(pourcent(0)).toBe('0,0 %')
  })
})

describe('compact', () => {
  it('abrège les millions et les milliers', () => {
    expect(compact(3_400_000)).toBe('3,4 M')
    expect(compact(12_500)).toMatch(/^13\s?k$/u)
  })

  it('laisse les petites valeurs telles quelles', () => {
    expect(compact(842)).toBe('842')
  })

  it('abrège aussi les valeurs négatives', () => {
    // Le seuil porte sur la valeur absolue : sans cela, −3 400 000 s'écrirait
    // en entier au milieu d'une colonne de valeurs abrégées.
    expect(compact(-3_400_000)).toBe('-3,4 M')
  })
})
