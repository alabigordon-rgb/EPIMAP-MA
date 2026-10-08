import { requete } from './http'

export interface Demande {
  id: number
  first_name: string
  last_name: string
  email: string
  created_at: string
  user_id: number | null
}
export interface Identifiants {
  user_id: number
  email: string
  password: string
}
export interface PageDemandes {
  items: Demande[]
  next_offset: number | null
}

export function demanderAcces(first_name: string, last_name: string, email: string) {
  return requete<{ message: string }>('/api/v1/auth/access-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ first_name, last_name, email }),
  })
}
export function chargerDemandes(offset = 0) {
  return requete<PageDemandes>(`/api/v1/admin/access-requests?offset=${offset}`, {
    authentifie: true,
  })
}
export function creerCompte(id: number) {
  return requete<Identifiants>(`/api/v1/admin/access-requests/${id}/account`, {
    method: 'POST',
    authentifie: true,
  })
}
export function renouvelerMotDePasse(id: number) {
  return requete<Identifiants>(`/api/v1/admin/access-requests/${id}/password`, {
    method: 'POST',
    authentifie: true,
  })
}

export function courrielAcces(demande: Demande, identifiants: Identifiants, origin: string) {
  const sujet = 'Votre accès à EPIMAP·MA'
  const corps = `Bonjour ${demande.first_name} ${demande.last_name},\n\nVotre compte EPIMAP·MA a été créé.\n\nLien de connexion : ${origin}/connexion\nAdresse e-mail : ${identifiants.email}\nMot de passe : ${identifiants.password}\n\nVous pouvez maintenant vous connecter et lancer vos simulations.\n\nCordialement,\nL’administration EPIMAP·MA`
  return {
    sujet,
    corps,
    lien: `mailto:${encodeURIComponent(identifiants.email)}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`,
  }
}
