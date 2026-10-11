import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LayoutDashboard, LogOut } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'

/** Pastille ronde aux initiales, ouvrant le menu du compte. */
export default function MenuCompte() {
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
        aria-controls="menu-compte"
        aria-expanded={ouvert}
        aria-label={`Compte de ${compte.nom}`}
        title={compte.nom}
        className={`flex h-9 w-9 items-center justify-center rounded-full bg-accent text-[13px] font-bold text-white transition-shadow hover:shadow-md ${
          ouvert ? 'ring-2 ring-accent/40 ring-offset-2 ring-offset-surface' : ''
        }`}
      >
        {initiales}
      </button>

      {ouvert && (
        <div
          id="menu-compte"
          className="absolute right-0 z-40 mt-2 w-60 rounded-lg border border-trait bg-surface p-1 shadow-lg"
        >
          <div className="border-b border-trait px-3 py-2.5">
            <div className="truncate text-[14.5px] font-medium">{compte.nom}</div>

            <div className="truncate font-mono text-[12px] text-encre-3">{compte.email}</div>
          </div>

          <Link
            to="/tableau-de-bord"
            className="mt-1 flex items-center gap-2 rounded-md px-3 py-2 text-[14.5px] text-encre-2 transition-colors hover:bg-fond hover:text-encre"
          >
            <LayoutDashboard size={14} />
            Tableau de bord
          </Link>

          {compte.role === 'admin' && (
            <Link
              to="/admin"
              className="block rounded-md px-3 py-2 text-[14.5px] text-accent hover:bg-fond"
            >
              Administration des accès
            </Link>
          )}
          <button
            onClick={() => {
              deconnexion()
              navigate('/', { replace: true })
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[14.5px] text-encre-2 transition-colors hover:bg-fond hover:text-rouge"
          >
            <LogOut size={14} />
            Se déconnecter
          </button>
        </div>
      )}
    </div>
  )
}
