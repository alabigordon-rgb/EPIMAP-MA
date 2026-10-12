import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { modifierMonCompte, recupererCompte, seConnecter } from '../api/auth'
import { lireJeton, poserJeton, surSessionExpiree } from './jeton'
import {
  Contexte,
  ecrireSession,
  lireSession,
  type Compte,
  type ModificationCompte,
} from './contexte'

/** Voir `contexte.ts` pour ce qui est conservé localement, et pourquoi. */
export function AuthProvider({ children }: { children: ReactNode }) {
  // Initialisation paresseuse : la session est connue dès le premier rendu, ce
  // qui évite un effet, un second rendu, et le clignotement de redirection.
  // Les deux moitiés doivent être présentes : un compte sans jeton ne permet
  // aucun appel, autant repartir en visiteur.
  const [compte, setCompte] = useState<Compte | null>(() => (lireJeton() ? lireSession() : null))
  const [enCours, setEnCours] = useState(false)

  const oublier = useCallback(() => {
    poserJeton(null)
    ecrireSession(null)
    setCompte(null)
  }, [])

  useEffect(() => {
    // L'API a refusé le jeton au cours d'un appel : on repasse en visiteur.
    const desabonner = surSessionExpiree(oublier)

    const jetonInitial = lireJeton()
    if (!jetonInitial) return desabonner

    // Le compte affiché vient du stockage local ; le serveur reste seul juge.
    // Une panne réseau ne doit pas déconnecter : seul un refus explicite le
    // fait, et c'est `surSessionExpiree` qui s'en charge.
    let annule = false
    recupererCompte()
      .then((frais) => {
        if (annule || lireJeton() !== jetonInitial) return
        ecrireSession(frais)
        setCompte(frais)
      })
      .catch(() => {
        // Un refus explicite est déjà traité par `surSessionExpiree` ; toute
        // autre erreur (API arrêtée) laisse la session en place.
      })

    return () => {
      annule = true
      desabonner()
    }
  }, [oublier])

  const ouvrir = useCallback(async (promesse: Promise<{ compte: Compte; jeton: string }>) => {
    setEnCours(true)
    try {
      const session = await promesse
      poserJeton(session.jeton)
      ecrireSession(session.compte)
      setCompte(session.compte)
      return session.compte
    } finally {
      setEnCours(false)
    }
  }, [])

  const connexion = useCallback(
    (email: string, motDePasse: string) => ouvrir(seConnecter(email, motDePasse)),
    [ouvrir],
  )

  const modifierCompte = useCallback(
    (donnees: ModificationCompte) => ouvrir(modifierMonCompte(donnees)),
    [ouvrir],
  )

  const valeur = useMemo(
    () => ({ compte, enCours, connexion, modifierCompte, deconnexion: oublier }),
    [compte, enCours, connexion, modifierCompte, oublier],
  )

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>
}
