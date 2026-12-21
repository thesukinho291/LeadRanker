import { useId, useState, type ChangeEvent, type FormEvent } from 'react'
import { api, ErroApi } from '../lib/api'
import { CAMPOS_EDICAO, camposMudados, NOMES_CONTATO, type DadosEdicao, type Lead } from '../lib/leads'

const NOMES_CAMPOS = { ...NOMES_CONTATO, nome: 'Nome', mensagem: 'Mensagem' }
const CLASSE_CAMPO = 'w-full min-w-0 rounded-md border border-stone-300 bg-white px-2 py-1.5'

export function EditarLead({ lead, aoAtualizar, aoFechar }: {
  lead: Lead
  aoAtualizar: (lead: Lead) => void
  aoFechar: () => void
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
      aoFechar()
    } catch (e) {
      setErro(e instanceof ErroApi ? e : new ErroApi(0, 'rede', 'Não consegui falar com a API.'))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-3 rounded-md border border-stone-200 bg-stone-50 p-3 text-sm">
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
              setDados((atuais) => ({ ...atuais, [campo]: valor }))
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
                <input {...props} type="text" className={CLASSE_CAMPO} />
              )}
              {erroCampo && <p id={`${campoId}-erro`} className="mt-1 text-xs text-red-700">{erroCampo}</p>}
            </div>
          )
        })}
      </div>
      {erro && <p role="alert" className="text-red-700">{erro.message}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={salvando} className="rounded-md bg-stone-900 px-3 py-1.5 text-white hover:bg-stone-700 disabled:opacity-50">
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
        <button type="button" disabled={salvando} onClick={aoFechar} className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100 disabled:opacity-50">
          Cancelar
        </button>
      </div>
    </form>
  )
}
