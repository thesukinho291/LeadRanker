// Pergunta antes de uma ação sem volta. Uso: if (await confirmar({ titulo, texto, acao, manter })) ...
import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react'

type Pergunta = {
  titulo: string
  texto: string
  /** O botão diz o que vai acontecer, ex.: "Excluir 3 empresas". */
  acao: string
  /** O botão que desiste, ex.: "Manter". */
  manter: string
}

export function useConfirmacao() {
  const [aberta, setAberta] = useState<(Pergunta & { responder: (sim: boolean) => void }) | null>(null)

  const confirmar = useCallback((pergunta: Pergunta) => new Promise<boolean>((resolver) => {
    setAberta({ ...pergunta, responder: (sim) => { setAberta(null); resolver(sim) } })
  }), [])

  return { confirmar, janela: aberta && <Janela {...aberta} /> }
}

function Janela({ titulo, texto, acao, manter, responder }: Pergunta & { responder: (sim: boolean) => void }) {
  const janela = useRef<HTMLDialogElement>(null)
  const id = useId()
  // Fechar antes de sair da tela faz o navegador devolver o foco ao botão que abriu a janela.
  useLayoutEffect(() => {
    const aberta = janela.current
    aberta?.showModal()
    return () => aberta?.close()
  }, [])

  return (
    <dialog ref={janela} className="janela" aria-labelledby={`${id}-titulo`} aria-describedby={`${id}-texto`}
      onCancel={(evento) => { evento.preventDefault(); responder(false) }}
      onClick={(evento) => evento.target === janela.current && responder(false)}>
      <div>
        <h2 id={`${id}-titulo`} className="titulo-parte">{titulo}</h2>
        <p id={`${id}-texto`} className="mt-2">{texto}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus className="botao" onClick={() => responder(false)}>{manter}</button>
          <button type="button" className="botao-perigo" onClick={() => responder(true)}>{acao}</button>
        </div>
      </div>
    </dialog>
  )
}
