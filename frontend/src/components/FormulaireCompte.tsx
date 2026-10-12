import { useState } from 'react'
import { CheckCircle2, Eye, EyeOff, Loader2, Save, ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/useAuth'

/** Changement des identifiants du seul administrateur connecté. */
export default function FormulaireCompte() {
  const { compte, modifierCompte, enCours } = useAuth()
  const [nom, setNom] = useState(compte?.nom ?? '')
  const [email, setEmail] = useState(compte?.email ?? '')
  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [visibles, setVisibles] = useState(false)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState(false)
  const modifie =
    nom.trim() !== compte?.nom || email.trim().toLowerCase() !== compte?.email || nouveau !== ''

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault()
    if (enCours || !modifie) return
    setErreur('')
    setSucces(false)
    if (nouveau !== confirmation) {
      setErreur('Les deux nouveaux mots de passe ne correspondent pas.')
      return
    }
    try {
      const frais = await modifierCompte({
        nom: nom.trim(),
        email: email.trim().toLowerCase(),
        motDePasseActuel: actuel,
        ...(nouveau ? { nouveauMotDePasse: nouveau } : {}),
      })
      setNom(frais.nom)
      setEmail(frais.email)
      setActuel('')
      setNouveau('')
      setConfirmation('')
      setVisibles(false)
      setSucces(true)
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Modification impossible. Réessayez.')
    }
  }

  const champ =
    'mt-1.5 w-full rounded-lg border border-trait bg-surface px-3.5 py-2.5 text-[15px] outline-none focus:border-accent disabled:bg-fond'
  return (
    <section
      aria-labelledby="titre-identifiants"
      className="rounded-xl border border-trait bg-surface p-6 sm:p-7"
    >
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-accent-pale p-2.5 text-accent">
          <ShieldCheck size={22} aria-hidden />
        </span>
        <div>
          <h2 id="titre-identifiants" className="text-xl font-semibold">
            Modifier mes identifiants
          </h2>
          <p className="mt-1 text-sm text-encre-2">
            Mettez à jour vos informations et confirmez avec votre mot de passe actuel.
          </p>
        </div>
      </div>
      <form
        onSubmit={enregistrer}
        onChange={() => {
          setSucces(false)
          setErreur('')
        }}
        className="mt-6"
      >
        <fieldset disabled={enCours} className="space-y-5">
          <label className="block text-sm font-medium">
            Nom affiché
            <input
              className={champ}
              required
              minLength={1}
              maxLength={120}
              autoComplete="name"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
            />
          </label>
          <label className="block text-sm font-medium">
            Adresse e-mail de connexion
            <input
              className={champ}
              required
              type="email"
              maxLength={320}
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <div className="space-y-4 border-t border-trait pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Mot de passe</h3>
              <button
                type="button"
                onClick={() => setVisibles(!visibles)}
                aria-pressed={visibles}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-accent"
              >
                {visibles ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
                {visibles ? 'Masquer les mots de passe' : 'Afficher les mots de passe'}
              </button>
            </div>
            <label className="block text-sm font-medium">
              Nouveau mot de passe <span className="font-normal text-encre-3">(facultatif)</span>
              <input
                className={champ}
                type={visibles ? 'text' : 'password'}
                minLength={12}
                maxLength={200}
                autoComplete="new-password"
                aria-describedby="aide-nouveau"
                value={nouveau}
                onChange={(e) => setNouveau(e.target.value)}
              />
            </label>
            <p id="aide-nouveau" className="text-xs text-encre-3">
              Au moins 12 caractères. Laissez ce champ vide pour conserver votre mot de passe.
            </p>
            <label className="block text-sm font-medium">
              Confirmer le nouveau mot de passe
              <input
                className={champ}
                type={visibles ? 'text' : 'password'}
                required={nouveau.length > 0}
                maxLength={200}
                autoComplete="new-password"
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
              />
            </label>
          </div>
          <label className="block border-t border-trait pt-5 text-sm font-medium">
            Mot de passe actuel
            <input
              className={champ}
              type={visibles ? 'text' : 'password'}
              required
              maxLength={200}
              autoComplete="current-password"
              value={actuel}
              onChange={(e) => setActuel(e.target.value)}
            />
          </label>
          {erreur && (
            <p
              role="alert"
              className="retour-anime rounded-lg border border-rouge/20 bg-rouge-pale px-4 py-3 text-sm text-rouge"
            >
              {erreur}
            </p>
          )}
          {succes && (
            <p
              role="status"
              className="retour-anime flex gap-2 rounded-lg bg-accent-pale px-4 py-3 text-sm text-accent"
            >
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden />
              Informations enregistrées. Vous restez connecté ici ; vos autres sessions ont été
              déconnectées.
            </p>
          )}
          <button
            type="submit"
            disabled={enCours || !modifie}
            className="btn-primaire inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-medium disabled:opacity-50"
          >
            {enCours ? (
              <Loader2 size={17} className="animate-spin" aria-hidden />
            ) : (
              <Save size={17} aria-hidden />
            )}
            {enCours ? 'Enregistrement…' : 'Enregistrer les modifications'}
          </button>
        </fieldset>
      </form>
    </section>
  )
}
