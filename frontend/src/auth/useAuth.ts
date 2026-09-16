import { useContext } from 'react'
import { Contexte, type ContexteAuth } from './contexte'

export function useAuth(): ContexteAuth {
  const ctx = useContext(Contexte)
  if (!ctx) throw new Error('useAuth doit être utilisé dans un AuthProvider.')
  return ctx
}
