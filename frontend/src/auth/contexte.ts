import { createContext } from 'react'

/**
 * Session applicative, adossée aux comptes de l'API.
 *
 * Le mot de passe est vérifié par le serveur (Argon2id), qui répond par un
 * jeton JWT signé ; `/api/v1/national/simulate` exige ce jeton. Le mot de passe
 * ne transite qu’à la connexion ou à la modification des identifiants et n'est jamais conservé côté
 * navigateur.
 *
 * Ce que ce module conserve localement : le compte affiché (nom, adresse) pour
 * peindre l'interface dès le premier rendu, et le jeton (voir `jeton.ts` pour
 * le choix du stockage). La copie du compte n'a aucune valeur d'autorisation —
 * la modifier à la main ne donne accès à rien, puisque seul le jeton signé est
 * accepté par l'API. Elle est revalidée auprès de `/api/v1/auth/me` à chaque
 * démarrage.
 *
 * Il n'y a pas d'appel de déconnexion côté serveur : un JWT est autoporteur,
 * se déconnecter revient à jeter le jeton. Un changement d’identifiants augmente
 * la version de session en base et révoque les anciens jetons.
 */
export interface Compte {
  id: number
  nom: string
  email: string
  role: 'user' | 'admin'
}

export interface ContexteAuth {
  compte: Compte | null
  /** En cours d'appel réseau : la page de connexion désactive son bouton. */
  enCours: boolean
  connexion: (email: string, motDePasse: string) => Promise<Compte>
  modifierCompte: (donnees: ModificationCompte) => Promise<Compte>
  deconnexion: () => void
}

export interface ModificationCompte {
  nom: string
  email: string
  motDePasseActuel: string
  nouveauMotDePasse?: string
}

export const CLE_SESSION = 'epimap.session'

export const Contexte = createContext<ContexteAuth | null>(null)

/** Lecture synchrone du compte affiché : localStorage ne demande pas d'effet. */
export function lireSession(): Compte | null {
  try {
    const brut = localStorage.getItem(CLE_SESSION)
    if (!brut) return null
    const c = JSON.parse(brut) as Partial<Compte>
    if (typeof c.id !== 'number' || !c.email) return null
    return {
      id: c.id,
      email: c.email,
      nom: c.nom || c.email.split('@')[0],
      role: c.role === 'admin' ? 'admin' : 'user',
    }
  } catch {
    return null
  }
}

export function ecrireSession(compte: Compte | null): void {
  try {
    if (compte) localStorage.setItem(CLE_SESSION, JSON.stringify(compte))
    else localStorage.removeItem(CLE_SESSION)
  } catch {
    /* navigation privée : la session ne survivra pas au rechargement */
  }
}
