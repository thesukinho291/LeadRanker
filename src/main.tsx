import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// O estilo geral vem antes do App: o reset do Tailwind não pode passar por cima do estilo das telas.
import '@fontsource-variable/archivo/wdth.css'
import './estilo.css'
import { App } from './App'
import { acompanharTema } from './lib/tema'

acompanharTema()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
