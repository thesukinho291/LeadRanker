import { trocarTema, useTema } from '../lib/tema'

export function BotaoTema() {
  const escuro = useTema() === 'escuro'
  return (
    <button type="button" className="botao-tema" onClick={trocarTema} aria-label="Modo escuro" aria-pressed={escuro} title={escuro ? 'Usar modo claro' : 'Usar modo escuro'}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        {escuro
          ? <><circle cx="12" cy="12" r="4" /><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>
          : <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />}
      </svg>
    </button>
  )
}
