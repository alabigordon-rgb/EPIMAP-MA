import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import geoBrut from './data/regions.json'
import type { GeoRegions } from './components/PuzzleMapMorocco'
import LandingPage from './pages/LandingPage'
import AuthPage from './pages/AuthPage'
import DashboardPage from './pages/DashboardPage'
import ResultsPage from './pages/ResultsPage'
import SimulationModal from './components/SimulationModal'
import GardeErreur from './components/GardeErreur'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import { SimulationProvider } from './state/SimulationProvider'
import { useSimulation } from './state/useSimulation'

const geo = geoBrut as unknown as GeoRegions

/**
 * Préfixe des routes, déduit de `base` de vite.config.ts. Il vaut « / » de part
 * et d'autre aujourd'hui ; le déduire plutôt que de l'écrire garde les deux
 * valeurs d'accord si l'application est un jour servie sous un sous-chemin.
 */
const RACINE = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

/** Garde d'accès : la session est connue dès le premier rendu. */
function Protege({ children }: { children: ReactNode }) {
  const { compte } = useAuth()
  if (!compte) return <Navigate to="/connexion" replace />
  return <>{children}</>
}

function Contenu() {
  const [modaleOuverte, setModaleOuverte] = useState(false)
  const { reinitialiser } = useSimulation()

  const ouvrir = () => setModaleOuverte(true)
  const fermer = () => {
    setModaleOuverte(false)
    // Efface une éventuelle erreur de la tentative précédente, pour que la
    // prochaine ouverture reparte propre.
    reinitialiser()
  }

  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage geo={geo} />} />
        <Route path="/connexion" element={<AuthPage />} />
        <Route
          path="/tableau-de-bord"
          element={
            <Protege>
              <DashboardPage onNouvelleSimulation={ouvrir} />
            </Protege>
          }
        />
        <Route
          path="/resultats"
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
      {modaleOuverte && <SimulationModal onClose={fermer} />}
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
