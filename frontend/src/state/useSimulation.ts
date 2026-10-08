import { useContext } from 'react'
import { Contexte, type ContexteSimulation } from './contexte'

export function useSimulation(): ContexteSimulation {
  const ctx = useContext(Contexte)
  if (!ctx) throw new Error('useSimulation doit être utilisé dans un SimulationProvider.')
  return ctx
}
