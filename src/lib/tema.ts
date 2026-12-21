import { useSyncExternalStore } from 'react'

export type Tema = 'claro' | 'escuro'

const CHAVE = 'tema'
const ouvintes = new Set<() => void>()
let escolhaSemGuardar: Tema | null = null

// A escolha da pessoa vale mais. Sem escolha, o site segue o computador ou o celular.
export function temaInicial(guardado: string | null, sistemaEscuro: boolean): Tema {
  if (guardado === 'claro' || guardado === 'escuro') return guardado
  return sistemaEscuro ? 'escuro' : 'claro'
}

// O navegador pode proibir guardar coisas; nesse caso o tema vale só até fechar a página.
function lerGuardado() {
  try {
    return escolhaSemGuardar ?? localStorage.getItem(CHAVE)
  } catch {
    return escolhaSemGuardar
  }
}

function aplicar(tema: Tema) {
  if (atual() === tema) return
  document.documentElement.dataset.tema = tema
  ouvintes.forEach((avisar) => avisar())
}

function atual(): Tema {
  return document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro'
}

export function trocarTema() {
  const novo = atual() === 'escuro' ? 'claro' : 'escuro'
  try {
    localStorage.setItem(CHAVE, novo)
  } catch {
    escolhaSemGuardar = novo
  }
  aplicar(novo)
}

// O index.html já pinta o tema antes de a página aparecer. Aqui só acompanhamos as mudanças.
export function acompanharTema() {
  const sistema = matchMedia('(prefers-color-scheme: dark)')
  const conferir = () => aplicar(temaInicial(lerGuardado(), sistema.matches))
  sistema.addEventListener('change', conferir)
  window.addEventListener('storage', conferir)
}

function assinar(avisar: () => void) {
  ouvintes.add(avisar)
  return () => {
    ouvintes.delete(avisar)
  }
}

export function useTema(): Tema {
  return useSyncExternalStore(assinar, atual)
}
