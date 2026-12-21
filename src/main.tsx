import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { acompanharTema } from './lib/tema'
import '@fontsource-variable/archivo/wdth.css'
import './estilo.css'

acompanharTema()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
