import { createContext } from 'react'

/**
 * ⚠️ SESSION DE DÉMONSTRATION — CE N'EST PAS UNE AUTHENTIFICATION.
 *
 * Le backend EPIMAP·MA n'expose aujourd'hui aucun endpoint de comptes. Ce
 * module simule une session côté navigateur pour permettre de construire et de
 * valider le parcours visiteur → connexion → tableau de bord.
 *
 * Ce qu'il NE fait PAS, et qu'une vraie authentification devra faire :
 *   - vérifier un mot de passe (rien n'est vérifié ici, aucune valeur n'est
 *     comparée ; le mot de passe saisi n'est jamais conservé) ;
 *   - stocker les comptes côté serveur, avec un hachage type bcrypt/argon2 ;
 *   - délivrer un jeton de session signé et le renouveler ;
 *   - protéger les endpoints de l'API, qui restent aujourd'hui publics.
 *
 * Autrement dit : cette session empêche seulement l'affichage du tableau de
 * bord. Elle ne protège aucune donnée. Ne pas la mettre en production telle
 * quelle.
 *
 * Bascule vers une vraie authentification : remplacer le corps de `connexion`
 * et `deconnexion` dans AuthProvider par des appels à l'API. Le reste de
 * l'application ne connaît que ce contrat.
 */
export interface Compte {
  nom: string
  email: string
}

export interface ContexteAuth {
  compte: Compte | null
  connexion: (email: string, nom?: string) => Compte
  deconnexion: () => void
}

export const CLE_SESSION = 'epimap.session'

export const Contexte = createContext<ContexteAuth | null>(null)

/** Lecture synchrone de la session : localStorage ne demande pas d'effet. */
export function lireSession(): Compte | null {
  try {
    const brut = localStorage.getItem(CLE_SESSION)
    if (!brut) return null
    const c = JSON.parse(brut) as Partial<Compte>
    return c.email ? { email: c.email, nom: c.nom || c.email.split('@')[0] } : null
  } catch {
    return null
  }
}
