import { useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import AppShell from '../components/shell/AppShell'
import { useAuth } from '../auth/useAuth'
import FormulaireCompte from '../components/FormulaireCompte'

/** Le compte connecté, tel que le serveur le connaît. */
export default function ComptePage() {
  const { compte, deconnexion } = useAuth()
  const navigate = useNavigate()

  return (
    <AppShell titre="Mon compte">
      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight">Mon compte</h1>

        {compte && (
          <div className="mt-6 grid max-w-6xl items-start gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <section className="rounded-xl border border-trait bg-surface p-6">
              <div className="flex items-center gap-4">
                <span
                  aria-hidden
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-[16px] font-bold text-white"
                >
                  {compte.nom.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[17px] font-semibold">{compte.nom}</p>
                  <p className="truncate font-mono text-[13px] text-encre-3">{compte.email}</p>
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 border-t border-trait pt-5 text-[14.5px]">
                <dt className="text-encre-3">Nom</dt>
                <dd className="m-0">{compte.nom}</dd>
                <dt className="text-encre-3">Adresse e-mail</dt>
                <dd className="m-0 break-all">{compte.email}</dd>
                <dt className="text-encre-3">Rôle</dt>
                <dd className="m-0">
                  {compte.role === 'admin' ? 'Administrateur' : 'Utilisateur'}
                </dd>
              </dl>

              <p className="mt-5 text-[13.5px] leading-relaxed text-encre-2">
                {compte.role === 'admin'
                  ? 'Vos modifications concernent uniquement votre compte. Vos simulations et vos droits d’administration sont conservés.'
                  : 'Les comptes sont créés par un administrateur. Pour changer de mot de passe, demandez-lui de vous générer de nouveaux identifiants.'}
              </p>

              <button
                onClick={() => {
                  deconnexion()
                  navigate('/', { replace: true })
                }}
                className="btn-secondaire mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[14.5px] font-medium"
              >
                <LogOut size={15} aria-hidden />
                Se déconnecter
              </button>
            </section>
            {compte.role === 'admin' && <FormulaireCompte />}
          </div>
        )}
      </div>
    </AppShell>
  )
}
