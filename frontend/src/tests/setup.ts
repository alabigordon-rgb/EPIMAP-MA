import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// Les pages sont chargées à la demande : la seconde accordée par défaut à
// findBy* ne suffit pas quand toute la suite tourne en parallèle.
configure({ asyncUtilTimeout: 5000 })
