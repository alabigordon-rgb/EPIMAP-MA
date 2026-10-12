import type { CSSProperties } from 'react'
import { NavLink } from 'react-router-dom'
import {
  Activity,
  BookOpen,
  ChartLine,
  CirclePlus,
  GitCompare,
  LayoutDashboard,
  ListChecks,
  SlidersHorizontal,
  UserRound,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'

interface Rubrique {
  label: string
  icone: LucideIcon
  to: string
  /** Actif sur cette adresse seulement, pas sur celles qu'elle préfixe. */
  end?: boolean
}

/** L'espace connecté, dans l'ordre arrêté avec l'équipe. */
const ESPACE: Rubrique[] = [
  { label: 'Tableau de bord', icone: LayoutDashboard, to: '/tableau-de-bord' },
  { label: 'Nouvelle simulation', icone: CirclePlus, to: '/nouvelle-simulation' },
  { label: 'Mes simulations', icone: ListChecks, to: '/simulations' },
  { label: 'Mes résultats', icone: ChartLine, to: '/resultats' },
  { label: 'Comparer les scénarios', icone: GitCompare, to: '/comparer' },
  { label: 'Mon compte', icone: UserRound, to: '/compte' },
]

const ADMINISTRATION: Rubrique[] = [
  { label: 'Utilisateurs', icone: Users, to: '/admin', end: true },
  { label: 'Modèles et paramètres', icone: SlidersHorizontal, to: '/admin/modeles' },
  { label: 'Publications et contenus', icone: BookOpen, to: '/admin/publications' },
  { label: 'Suivi des simulations', icone: Activity, to: '/admin/simulations' },
]

function Section({
  titre,
  rubriques,
  replie,
  onNaviguer,
}: {
  titre: string
  rubriques: Rubrique[]
  replie: boolean
  onNaviguer: () => void
}) {
  return (
    <div>
      <p className="shell-rubrique mb-1.5 px-3 font-mono text-[10.5px] tracking-[0.12em] text-encre-3 uppercase">
        <span>{titre}</span>
      </p>
      <ul className="space-y-0.5">
        {rubriques.map(({ label, icone: Icone, to, end }, rang) => (
          <li
            key={label}
            className="shell-menu-ligne"
            style={{ '--rang-menu': rang } as CSSProperties}
          >
            <NavLink
              to={to}
              end={end}
              onClick={onNaviguer}
              title={replie ? label : undefined}
              className={({ isActive }) =>
                `shell-lien rounded-lg py-2 text-[14px] ${
                  isActive
                    ? 'font-medium text-accent'
                    : 'text-encre-2 hover:bg-fond hover:text-encre'
                }`
              }
            >
              <Icone size={18} className="shell-lien-icone shrink-0" aria-hidden />
              <span className="shell-lien-libelle">{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Les rubriques de l'espace connecté ; l'administration n'apparaît qu'aux administrateurs. */
export default function MenuLateral({
  replie,
  onNaviguer,
}: {
  replie: boolean
  onNaviguer: () => void
}) {
  const { compte } = useAuth()
  return (
    <nav aria-label="Espace connecté" className="space-y-6">
      <Section
        titre="Espace utilisateur"
        rubriques={ESPACE}
        replie={replie}
        onNaviguer={onNaviguer}
      />
      {compte?.role === 'admin' && (
        <Section
          titre="Administration"
          rubriques={ADMINISTRATION}
          replie={replie}
          onNaviguer={onNaviguer}
        />
      )}
    </nav>
  )
}
