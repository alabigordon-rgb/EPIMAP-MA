import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  erreur: Error | null
}

/**
 * Dernier filet avant la page blanche.
 *
 * Une exception levée pendant le rendu démonte tout l'arbre React : sans ce
 * garde-fou, l'utilisateur obtient une fenêtre vide, sans message, sans moyen
 * de savoir si c'est son réseau, sa session ou l'application. Rien dans
 * l'interface ne lui dit même qu'il s'est passé quelque chose.
 *
 * Un composant de classe, parce que React ne propose pas d'équivalent en
 * fonction : `componentDidCatch` et `getDerivedStateFromError` n'ont pas de
 * hook correspondant.
 */
export default class GardeErreur extends Component<Props, State> {
  state: State = { erreur: null }

  static getDerivedStateFromError(erreur: Error): State {
    return { erreur }
  }

  componentDidCatch(erreur: Error, infos: ErrorInfo) {
    // La console garde la pile de composants, que l'écran ne montre pas : c'est
    // elle qui sert au diagnostic.
    console.error('Erreur de rendu :', erreur, infos.componentStack)
  }

  render() {
    if (!this.state.erreur) return this.props.children

    return (
      <div className="fond-zellige flex min-h-screen flex-col items-center justify-center px-5 text-center text-encre">
        <div className="w-full max-w-md rounded-2xl border border-trait bg-surface p-7 shadow-sm">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-rouge text-[17px] font-bold text-white">
            E
          </span>

          <h1 className="mt-4 text-[22px] font-semibold tracking-tight">
            L'affichage s'est interrompu
          </h1>
          <p className="mt-2 text-[14.5px] leading-snug text-encre-2">
            Une erreur a empêché cette page de s'afficher. Vos simulations enregistrées ne sont pas
            affectées — elles sont conservées sur le serveur.
          </p>

          <div className="mt-6 flex flex-col gap-2">
            <button
              onClick={() => window.location.reload()}
              className="btn-primaire rounded-lg px-4 py-2.5 text-[15px] font-medium"
            >
              Recharger la page
            </button>
            <a href="/" className="btn-secondaire rounded-lg px-4 py-2.5 text-[15px] font-medium">
              Retour à l'accueil
            </a>
          </div>

          {/* Le détail technique n'aide pas l'utilisateur ; il aide qui développe. */}
          {import.meta.env.DEV && (
            <pre className="mt-5 overflow-x-auto rounded-md bg-fond-creux p-3 text-left font-mono text-[12px] text-encre-2">
              {this.state.erreur.message}
            </pre>
          )}
        </div>
      </div>
    )
  }
}
