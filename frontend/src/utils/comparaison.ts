export interface SerieComparee {
  nom: string
  jours: number[]
  valeurs: number[]
}

/** Une même grandeur pour plusieurs scénarios, alignés sur leurs jours. */
export function lignesComparees(series: SerieComparee[]) {
  const parJour = new Map<number, Record<string, number>>()
  for (const serie of series) {
    serie.jours.forEach((jour, i) => {
      const ligne = parJour.get(jour) ?? { jour }
      ligne[serie.nom] = serie.valeurs[i]
      parJour.set(jour, ligne)
    })
  }
  return [...parJour.values()].sort((a, b) => a.jour - b.jour)
}
