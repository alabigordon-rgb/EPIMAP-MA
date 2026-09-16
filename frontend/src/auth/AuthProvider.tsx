import { useCallback, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { CLE_SESSION, Contexte, lireSession, type Compte } from './contexte'

/** Voir `contexte.ts` : session de démonstration, sans vérification serveur. */
export function AuthProvider({ children }: { children: ReactNode }) {
  // Initialisation paresseuse : la session est connue dès le premier rendu, ce
  // qui évite un effet, un second rendu, et le clignotement de redirection que
  // provoquait l'ancien drapeau « prêt ».
  const [compte, setCompte] = useState<Compte | null>(lireSession)

  const connexion = useCallback((email: string, nom?: string) => {
    const c: Compte = { email: email.trim(), nom: (nom || email.split('@')[0]).trim() }
    try {
      localStorage.setItem(CLE_SESSION, JSON.stringify(c))
    } catch {
      /* navigation privée : la session ne survivra pas au rechargement */
    }
    setCompte(c)
    return c
  }, [])

  const deconnexion = useCallback(() => {
    try {
      localStorage.removeItem(CLE_SESSION)
    } catch {
      /* rien à faire */
    }
    setCompte(null)
  }, [])

  const valeur = useMemo(
    () => ({ compte, connexion, deconnexion }),
    [compte, connexion, deconnexion],
  )

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>
}
