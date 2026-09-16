import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronDown, LogOut, Play } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import { useSimulation } from '../../state/useSimulation'

interface AppShellProps {
  titre: string
  /** Masque le bouton « Nouvelle simulation » quand la page en porte déjà un. */
  masquerNouvelleSimulation?: boolean
  actions?: React.ReactNode
  onNouvelleSimulation: () => void
  children: React.ReactNode
}

function PastilleApi() {
  const { statutApi } = useSimulation()
  const config = {
    verification: { couleur: 'bg-encre-3', texte: 'Connexion…' },
    connecte: { couleur: 'bg-accent', texte: 'API connectée' },
    injoignable: { couleur: 'bg-rouge', texte: 'API injoignable' },
  }[statutApi]

  return (
    <span className="hidden items-center gap-1.5 font-mono text-[12px] text-encre-3 sm:inline-flex">
      <span className={`h-1.5 w-1.5 rounded-full ${config.couleur}`} />
      {config.texte}
    </span>
  )
}

function MenuCompte() {
  const { compte, deconnexion } = useAuth()
  const [ouvert, setOuvert] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!ouvert) return
    const fermer = () => setOuvert(false)
    window.addEventListener('click', fermer)
    return () => window.removeEventListener('click', fermer)
  }, [ouvert])

  if (!compte) return null
  const initiales = compte.nom.slice(0, 2).toUpperCase()

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={() => setOuvert((v) => !v)}
        className="flex items-center gap-2 rounded-lg border border-trait bg-surface px-2 py-1.5 transition-colors hover:border-trait-fort"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent text-[11.5px] font-bold text-white">
          {initiales}
        </span>
        <span className="hidden text-[14px] text-encre-2 sm:inline">{compte.nom}</span>
        <ChevronDown size={13} className="text-encre-3" />
      </button>

      {ouvert && (
        <div className="absolute right-0 z-40 mt-1.5 w-56 rounded-lg border border-trait bg-surface p-1 shadow-lg">
          <div className="border-b border-trait px-3 py-2">
            <div className="truncate text-[14.5px] font-medium">{compte.nom}</div>
            <div className="truncate font-mono text-[12px] text-encre-3">{compte.email}</div>
          </div>
          <button
            onClick={() => {
              deconnexion()
              navigate('/', { replace: true })
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[14.5px] text-encre-2 transition-colors hover:bg-fond hover:text-rouge"
          >
            <LogOut size={14} /> Se déconnecter
          </button>
        </div>
      )}
    </div>
  )
}

export default function AppShell({
  titre,
  masquerNouvelleSimulation = false,
  actions,
  onNouvelleSimulation,
  children,
}: AppShellProps) {
  useEffect(() => {
    document.title = `${titre} — EPIMAP·MA`
  }, [titre])

  return (
    <div className="fond-zellige min-h-screen text-encre">
      {/* Filet et barre solidaires, pour que le filet ne file pas au défilement. */}
      <div className="sticky top-0 z-40">
        <div className="filet-maroc h-1 w-full" />

        <header className="border-b border-trait bg-surface/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
            <Link to="/tableau-de-bord" className="flex shrink-0 items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-rouge text-[15px] font-bold text-white">
                E
              </span>
              <span className="hidden text-[16px] font-semibold tracking-tight sm:inline">
                EPIMAP<span className="text-accent">·</span>MA
              </span>
            </Link>

            {/* Actions à droite, le bouton principal en dernier */}
            <div className="flex shrink-0 items-center gap-3">
              <PastilleApi />
              {actions}
              <MenuCompte />
              {!masquerNouvelleSimulation && (
                <button
                  onClick={onNouvelleSimulation}
                  className="btn-primaire inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[14.5px] font-medium"
                >
                  <Play size={13} />
                  <span className="hidden sm:inline">Nouvelle simulation</span>
                  <span className="sm:hidden">Simuler</span>
                </button>
              )}
            </div>
          </div>
        </header>
      </div>

      <main>{children}</main>
    </div>
  )
}
