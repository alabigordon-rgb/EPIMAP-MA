import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import GardeErreur from './components/GardeErreur'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import { SimulationProvider } from './state/SimulationProvider'
import { useSimulation } from './state/useSimulation'

const LandingPage = lazy(() => import('./pages/LandingPage'))
const AccessRequestPage = lazy(() => import('./pages/AccessRequestPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const AuthPage = lazy(() => import('./pages/AuthPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const ResultsPage = lazy(() => import('./pages/ResultsPage'))
const SimulationModal = lazy(() => import('./components/SimulationModal'))

/**
 * Préfixe des routes, déduit de `base` de vite.config.ts. Il vaut « / » de part
 * et d'autre aujourd'hui ; le déduire plutôt que de l'écrire garde les deux
 * valeurs d'accord si l'application est un jour servie sous un sous-chemin.
 */
const RACINE = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

/** Garde d'accès : la session est connue dès le premier rendu. */
function Protege({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { compte } = useAuth()
  if (!compte) return <Navigate to="/connexion" replace />
  if (admin && compte.role !== 'admin') return <Navigate to="/tableau-de-bord" replace />
  return <>{children}</>
}

function Contenu() {
  const [modaleOuverte, setModaleOuverte] = useState(false)
  const { reinitialiser, etat } = useSimulation()

  const ouvrir = () => setModaleOuverte(true)
  const fermer = () => {
    if (etat === 'calcul') return
    setModaleOuverte(false)
    // Efface une éventuelle erreur de la tentative précédente, pour que la
    // prochaine ouverture reparte propre.
    reinitialiser()
  }

  return (
    <>
      <Suspense
        fallback={
          <div role="status" className="p-8 text-encre-2">
            Chargement…
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/connexion" element={<AuthPage />} />
          <Route path="/demander-acces" element={<AccessRequestPage />} />
          <Route
            path="/admin"
            element={
              <Protege admin>
                <AdminPage />
              </Protege>
            }
          />
          <Route
            path="/tableau-de-bord"
            element={
              <Protege>
                <DashboardPage onNouvelleSimulation={ouvrir} />
              </Protege>
            }
          />
          <Route
            path="/resultats/:id?"
            element={
              <Protege>
                <ResultsPage onNouvelleSimulation={ouvrir} />
              </Protege>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        {/* Monté seulement à l'ouverture : la modale repart ainsi de son état
          initial sans avoir à le réinitialiser dans un effet. */}
      </Suspense>
      <Suspense
        fallback={
          <div
            role="status"
            className="fixed inset-0 z-50 flex items-center justify-center bg-surface"
          >
            Chargement…
          </div>
        }
      >
        {modaleOuverte && <SimulationModal onClose={fermer} />}
      </Suspense>
    </>
  )
}

/**
 * Le fournisseur de simulation est remonté à chaque changement de compte :
 * l'historique du nouveau profil est lu à l'initialisation, sans effet.
 */
function Session() {
  const { compte } = useAuth()
  return (
    <SimulationProvider key={compte?.email ?? 'visiteur'} email={compte?.email ?? null}>
      <BrowserRouter basename={RACINE}>
        <Contenu />
      </BrowserRouter>
    </SimulationProvider>
  )
}

export default function App() {
  return (
    // Au-dessus de tout le reste : une exception dans un fournisseur doit être
    // rattrapée elle aussi, pas seulement celles des pages.
    <GardeErreur>
      <AuthProvider>
        <Session />
      </AuthProvider>
    </GardeErreur>
  )
}
