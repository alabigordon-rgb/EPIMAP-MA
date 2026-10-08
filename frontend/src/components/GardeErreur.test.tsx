import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import GardeErreur from './GardeErreur'

/**
 * Le garde-fou n'a qu'une promesse : une exception pendant le rendu ne doit
 * pas donner une fenêtre vide. C'est exactement ce que ce test vérifie.
 */

function Casse(): never {
  throw new Error('panne simulée')
}

describe('GardeErreur', () => {
  it("laisse passer ce qui s'affiche normalement", () => {
    render(
      <GardeErreur>
        <p>contenu intact</p>
      </GardeErreur>,
    )
    expect(screen.getByText('contenu intact')).toBeInTheDocument()
  })

  it('affiche un message au lieu d’une page blanche', () => {
    // React consigne l'erreur de son côté : la faire taire garde la sortie des
    // tests lisible, et l'assertion ci-dessous prouve qu'elle a bien été vue.
    const console_ = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <GardeErreur>
        <Casse />
      </GardeErreur>,
    )

    expect(screen.getByText(/L'affichage s'est interrompu/)).toBeInTheDocument()
    expect(console_).toHaveBeenCalled()
    console_.mockRestore()
  })

  it('propose de recharger et de revenir à l’accueil', () => {
    const console_ = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <GardeErreur>
        <Casse />
      </GardeErreur>,
    )

    expect(screen.getByRole('button', { name: /Recharger/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /accueil/ })).toHaveAttribute('href', '/')
    console_.mockRestore()
  })

  it('rassure sur les simulations enregistrées', () => {
    const console_ = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <GardeErreur>
        <Casse />
      </GardeErreur>,
    )

    // Un plantage d'affichage ne touche pas ce qui est en base : le dire évite
    // de laisser croire à une perte.
    expect(screen.getByText(/ne sont pas affectées/)).toBeInTheDocument()
    console_.mockRestore()
  })
})
