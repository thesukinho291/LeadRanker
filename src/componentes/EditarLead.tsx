import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from 'react'
import { api, ErroApi } from '../lib/api'
import { CAMPOS_EDICAO, camposMudados, NOMES_CONTATO, type DadosEdicao, type Lead } from '../lib/leads'

const NOMES_CAMPOS = { ...NOMES_CONTATO, nome: 'Nome', mensagem: 'Mensagem' }
const CLASSE_CAMPO = 'campo w-full min-w-0'

export function EditarLead({ lead, aoAtualizar, aoFechar, alterado }: {
  lead: Lead
  aoAtualizar: (lead: Lead) => void
  aoFechar: () => void
  alterado: RefObject<boolean>
}) {
  const id = useId()
  const [leadOriginal] = useState(lead)
  const [dados, setDados] = useState<DadosEdicao>(() => ({
    nome: lead.nome,
    telefone: lead.telefone ?? '',
    whatsapp: lead.whatsapp ?? '',
    site: lead.site,
    instagram: lead.instagram,
    endereco: lead.endereco,
    mensagem: lead.mensagem,
  }))
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<ErroApi | null>(null)

  // Se a resposta chegar depois de trocar de lead, não pode mexer na edição do outro.
  const vivo = useRef(true)
  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (salvando) return
    const mudancas = camposMudados(leadOriginal, dados)
    if (Object.keys(mudancas).length === 0) {
      aoFechar()
      return
    }

    setSalvando(true)
    setErro(null)
    try {
      const resposta = await api<{ lead: Lead }>('PATCH', `/leads/${lead.id}`, mudancas)
      aoAtualizar(resposta.lead)
      if (vivo.current) aoFechar()
    } catch (e) {
      setErro(e instanceof ErroApi ? e : new ErroApi(0, 'rede', 'Não consegui falar com a API.'))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-3 cartao text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        {CAMPOS_EDICAO.map((campo) => {
          const campoId = `${id}-${campo}`
          const erroCampo = erro?.campos?.[campo]
          const props = {
            id: campoId,
            value: dados[campo],
            disabled: salvando,
            onChange: (evento: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
              const valor = evento.target.value
              const proximos = { ...dados, [campo]: valor }
              alterado.current = Object.keys(camposMudados(leadOriginal, proximos)).length > 0
              setDados(proximos)
            },
            'aria-invalid': erroCampo ? true : undefined,
            'aria-describedby': erroCampo ? `${campoId}-erro` : undefined,
          }
          return (
            <div key={campo} className={campo === 'mensagem' ? 'min-w-0 sm:col-span-2' : 'min-w-0'}>
              <label htmlFor={campoId} className="mb-1 block font-medium">{NOMES_CAMPOS[campo]}</label>
              {campo === 'mensagem' ? (
                <textarea {...props} rows={4} maxLength={2000} className={`${CLASSE_CAMPO} resize-y`} />
              ) : (
                <input {...props} type="text" autoFocus={campo === CAMPOS_EDICAO[0]} className={CLASSE_CAMPO} />
              )}
              {erroCampo && <p id={`${campoId}-erro`} className="mt-1 text-xs text-red-700">{erroCampo}</p>}
            </div>
          )
        })}
      </div>
      {erro && <p role="alert" className="text-red-700">{erro.message}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={salvando} className="botao-principal">
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
        <button type="button" disabled={salvando} onClick={aoFechar} className="botao">
          Cancelar
        </button>
      </div>
    </form>
  )
}
