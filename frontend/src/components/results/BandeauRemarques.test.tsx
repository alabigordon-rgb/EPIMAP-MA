import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import BandeauRemarques from './BandeauRemarques'
import type { Remarque } from '../../api/types'

const alerte: Remarque = { id: 'a', level: 'alerte', text: "Texte de l'alerte" }
const note: Remarque = { id: 'n', level: 'note', text: 'Texte de la note' }

describe('BandeauRemarques', () => {
  it("ne prend aucune place quand il n'y a rien à dire", () => {
    const { container } = render(<BandeauRemarques remarques={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('reste replié par défaut : les indicateurs passent avant', () => {
    render(<BandeauRemarques remarques={[alerte, note]} />)
    expect(screen.queryByText("Texte de l'alerte")).not.toBeInTheDocument()
  })

  it('annonce combien il y en a, sans qu’on ait à ouvrir', () => {
    render(<BandeauRemarques remarques={[alerte, note, note]} />)
    // Replier ne doit pas revenir à cacher.
    expect(screen.getByText(/1 alerte et 2 notes méthodologiques/)).toBeInTheDocument()
  })

  it('montre tout une fois ouvert', async () => {
    render(<BandeauRemarques remarques={[alerte, note]} />)
    await userEvent.click(screen.getByRole('button'))

    expect(screen.getByText("Texte de l'alerte")).toBeInTheDocument()
    expect(screen.getByText('Texte de la note')).toBeInTheDocument()
  })

  it('met les alertes avant les notes', async () => {
    render(<BandeauRemarques remarques={[note, alerte]} />)
    await userEvent.click(screen.getByRole('button'))

    const textes = screen.getAllByRole('listitem').map((li) => li.textContent)
    // Une alerte parle de ce scénario-ci ; une note rappelle une limite du
    // modèle, vraie à chaque exécution.
    expect(textes[0]).toContain("Texte de l'alerte")
  })

  it('se referme', async () => {
    render(<BandeauRemarques remarques={[alerte]} />)
    const bouton = screen.getByRole('button')

    await userEvent.click(bouton)
    expect(bouton).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(bouton)
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText("Texte de l'alerte")).not.toBeInTheDocument()
  })
})
