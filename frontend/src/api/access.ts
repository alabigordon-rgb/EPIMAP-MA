import { requete } from './http'

export interface Demande {
  id: number
  first_name: string
  last_name: string
  email: string
  created_at: string
  user_id: number | null
  account_active: boolean | null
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
export interface CompteAdmin {
  id: number
  name: string
  email: string
  is_active: boolean
  created_at: string
}
export interface PageComptes {
  items: CompteAdmin[]
  next_offset: number | null
}

export function chargerComptes(offset = 0) {
  return requete<PageComptes>(`/api/v1/admin/users?offset=${offset}`, { authentifie: true })
}
export function modifierStatutCompte(id: number, actif: boolean) {
  return requete<CompteAdmin>(`/api/v1/admin/users/${id}/status`, {
    method: 'PATCH',
    authentifie: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: actif }),
  })
}
export function supprimerCompte(id: number) {
  return requete<void>(`/api/v1/admin/users/${id}`, { method: 'DELETE', authentifie: true })
}
export function supprimerDemande(id: number) {
  return requete<void>(`/api/v1/admin/access-requests/${id}`, {
    method: 'DELETE',
    authentifie: true,
  })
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
  const sujet = 'Votre accès à m2covid'
  const corps = `Bonjour ${demande.first_name} ${demande.last_name},\n\nVotre compte m2covid a été créé.\n\nLien de connexion : ${origin}/connexion\nAdresse e-mail : ${identifiants.email}\nMot de passe : ${identifiants.password}\n\nVous pouvez maintenant vous connecter et lancer vos simulations.\n\nCordialement,\nL’administration m2covid`
  return {
    sujet,
    corps,
    lien: `mailto:${encodeURIComponent(identifiants.email)}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`,
  }
}
