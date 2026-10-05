import { NavLink } from 'react-router-dom'
import { ChevronDown, Menu } from 'lucide-react'

export default function NavigationPrincipale() {
  return (
    <>
      <details
        className="relative md:hidden"
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.open = false
        }}
      >
        <summary
          aria-label="Navigation principale"
          className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md border border-trait"
        >
          <Menu size={18} />
        </summary>
        <nav
          aria-label="Navigation mobile"
          className="absolute top-full left-0 z-50 mt-2 w-56 rounded-lg border border-trait bg-surface p-2 shadow-lg"
          onClick={(e) => {
            const details = e.currentTarget.closest('details')
            if (details) details.open = false
          }}
        >
          <NavLink to="/tableau-de-bord" className="block rounded-md px-3 py-3 text-sm text-accent">
            Tableau de bord
          </NavLink>
          <NavLink to="/resultats" className="block rounded-md px-3 py-3 text-sm text-accent">
            Résultats de simulation
          </NavLink>
        </nav>
      </details>
      <nav aria-label="Navigation principale" className="hidden items-center gap-1 md:flex">
        <NavLink
          to="/tableau-de-bord"
          className={({ isActive }) =>
            [
              'rounded-md px-3 py-2 text-[14px] font-medium transition-colors',
              isActive ? 'bg-fond text-encre' : 'text-encre-2 hover:bg-fond hover:text-encre',
            ].join(' ')
          }
        >
          Tableau de bord
        </NavLink>

        <details className="group relative">
          <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-3 py-2 text-[14px] font-medium text-encre-2 transition-colors hover:bg-fond hover:text-encre">
            Analyses
            <ChevronDown size={14} className="transition-transform group-open:rotate-180" />
          </summary>

          <div className="absolute top-full left-0 z-50 mt-2 w-56 rounded-lg border border-trait bg-surface p-1 shadow-lg">
            <NavLink
              to="/resultats"
              className={({ isActive }) =>
                [
                  'block rounded-md px-3 py-2 text-[14px] transition-colors',
                  isActive
                    ? 'bg-fond font-medium text-encre'
                    : 'text-encre-2 hover:bg-fond hover:text-encre',
                ].join(' ')
              }
            >
              Résultats de simulation
            </NavLink>

            <div
              aria-disabled="true"
              className="cursor-not-allowed rounded-md px-3 py-2 text-[14px] text-encre-3 opacity-60"
            >
              Optimisation PINN
            </div>

            <div
              aria-disabled="true"
              className="cursor-not-allowed rounded-md px-3 py-2 text-[14px] text-encre-3 opacity-60"
            >
              Alertes terrain
            </div>
          </div>
        </details>
      </nav>
    </>
  )
}
