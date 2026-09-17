import { requete } from './http'
import type { Compte } from '../auth/contexte'

/**
 * Forme des réponses de `/api/v1/auth/*`. Le backend parle anglais, le reste de
 * l'interface français : la traduction se fait ici, une fois, plutôt que d'être
 * disséminée dans les composants.
 */
interface CompteApi {
  id: number
  name: string
  email: string
}

interface JetonApi {
  access_token: string
  token_type: string
  expires_in: number
  account: CompteApi
}

export interface SessionOuverte {
  compte: Compte
  jeton: string
}

function versCompte(c: CompteApi): Compte {
  return { id: c.id, nom: c.name, email: c.email }
}

function versSession(reponse: JetonApi): SessionOuverte {
  return { compte: versCompte(reponse.account), jeton: reponse.access_token }
}

const enTetesJson = { 'Content-Type': 'application/json' }

export async function inscrire(
  nom: string,
  email: string,
  motDePasse: string,
): Promise<SessionOuverte> {
  const reponse = await requete<JetonApi>('/api/v1/auth/signup', {
    method: 'POST',
    headers: enTetesJson,
    body: JSON.stringify({ name: nom, email, password: motDePasse }),
  })
  return versSession(reponse)
}

export async function seConnecter(email: string, motDePasse: string): Promise<SessionOuverte> {
  const reponse = await requete<JetonApi>('/api/v1/auth/login', {
    method: 'POST',
    headers: enTetesJson,
    body: JSON.stringify({ email, password: motDePasse }),
  })
  return versSession(reponse)
}

/** Confirme auprès du serveur qu'un jeton conservé vaut encore quelque chose. */
export async function recupererCompte(): Promise<Compte> {
  const reponse = await requete<CompteApi>('/api/v1/auth/me', { authentifie: true })
  return versCompte(reponse)
}
