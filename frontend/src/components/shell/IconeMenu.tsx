import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'

/** Les deux états restent superposés pour interpoler l’icône sans saut. */
export default function IconeMenu({
  ouvert,
  lateral = false,
}: {
  ouvert: boolean
  lateral?: boolean
}) {
  const Ferme = lateral ? PanelLeftOpen : Menu
  const Ouvert = lateral ? PanelLeftClose : X
  return (
    <span className="shell-icone-menu" data-ouvert={ouvert} aria-hidden>
      <Ferme size={20} className="shell-icone-fermee" />
      <Ouvert size={20} className="shell-icone-ouverte" />
    </span>
  )
}
