import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import GardeErreur from './components/GardeErreur'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import { SimulationProvider } from './state/SimulationProvider'

const LandingPage = lazy(() => import('./pages/LandingPage'))
const ModelsPage = lazy(() => import('./pages/ModelsPage'))
const AccessRequestPage = lazy(() => import('./pages/AccessRequestPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const SuiviPage = lazy(() => import('./pages/SuiviPage'))
const ModelesAdminPage = lazy(() => import('./pages/ModelesAdminPage'))
const PublicationsAdminPage = lazy(() => import('./pages/PublicationsAdminPage'))
const AuthPage = lazy(() => import('./pages/AuthPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const SimulationsPage = lazy(() => import('./pages/SimulationsPage'))
const ComptePage = lazy(() => import('./pages/ComptePage'))
const ComparerPage = lazy(() => import('./pages/ComparerPage'))
const NouvelleSimulationPage = lazy(() => import('./pages/NouvelleSimulationPage'))
const ParametresPage = lazy(() => import('./pages/ParametresPage'))
const ResultsPage = lazy(() => import('./pages/ResultsPage'))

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
  return (
    <Suspense
      fallback={
        <div role="status" className="p-8 text-encre-2">
          Chargement…
        </div>
      }
    >
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/modeles" element={<ModelsPage />} />
        <Route path="/modeles/:option" element={<ModelsPage />} />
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
          path="/admin/modeles"
          element={
            <Protege admin>
              <ModelesAdminPage />
            </Protege>
          }
        />
        <Route
          path="/admin/publications"
          element={
            <Protege admin>
              <PublicationsAdminPage />
            </Protege>
          }
        />
        <Route
          path="/admin/simulations"
          element={
            <Protege admin>
              <SuiviPage />
            </Protege>
          }
        />
        <Route
          path="/tableau-de-bord"
          element={
            <Protege>
              <DashboardPage />
            </Protege>
          }
        />
        <Route
          path="/simulations"
          element={
            <Protege>
              <SimulationsPage />
            </Protege>
          }
        />
        <Route
          path="/comparer"
          element={
            <Protege>
              <ComparerPage />
            </Protege>
          }
        />
        <Route
          path="/compte"
          element={
            <Protege>
              <ComptePage />
            </Protege>
          }
        />
        {/* Des pages plutôt qu'une modale : chaque modèle a son infographie, ses
            paramètres et son adresse. */}
        <Route
          path="/nouvelle-simulation"
          element={
            <Protege>
              <NouvelleSimulationPage />
            </Protege>
          }
        />
        <Route
          path="/nouvelle-simulation/:option"
          element={
            <Protege>
              <ParametresPage />
            </Protege>
          }
        />
        <Route
          path="/resultats/:id?"
          element={
            <Protege>
              <ResultsPage />
            </Protege>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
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
