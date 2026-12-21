import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from 'react'
import { api, ErroApi } from '../lib/api'
import { NOMES_CONTATO, type Lead } from '../lib/leads'

const CAMPOS = ['nome', 'telefone', 'whatsapp', 'site', 'instagram', 'endereco'] as const
type Campo = typeof CAMPOS[number]
type Dados = Record<Campo, string>

const NOMES_CAMPOS: Record<Campo, string> = { ...NOMES_CONTATO, nome: 'Nome' }

function mudancasNosDados(original: Lead, dados: Dados): Partial<Dados> {
  const mudancas: Partial<Dados> = {}
  for (const campo of CAMPOS) {
    if (dados[campo] !== (original[campo] ?? '')) mudancas[campo] = dados[campo]
  }
  return mudancas
}

export function EditarLead({ lead, aoAtualizar, aoFechar, alterado }: {
  lead: Lead
  aoAtualizar: (lead: Lead) => void
  aoFechar: () => void
  alterado: RefObject<boolean>
}) {
  const id = useId()
  const primeiroCampo = useRef<HTMLInputElement>(null)
  const [leadOriginal] = useState(lead)
  const [dados, setDados] = useState<Dados>(() => ({
    nome: lead.nome,
    telefone: lead.telefone ?? '',
    whatsapp: lead.whatsapp ?? '',
    site: lead.site,
    instagram: lead.instagram,
    endereco: lead.endereco,
  }))
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<ErroApi | null>(null)

  // Se a resposta chegar depois de trocar de empresa, não mexe na outra.
  const vivo = useRef(true)
  useEffect(() => {
    vivo.current = true
    primeiroCampo.current?.focus()
    return () => {
      vivo.current = false
    }
  }, [])

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (salvando) return
    const mudancas = mudancasNosDados(leadOriginal, dados)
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
      if (vivo.current) setErro(e instanceof ErroApi ? e : new ErroApi(0, 'rede', 'Não consegui falar com a API.'))
    } finally {
      if (vivo.current) setSalvando(false)
    }
  }

  return (
    <form onSubmit={salvar} className="mt-3 space-y-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        {CAMPOS.map((campo) => {
          const campoId = `${id}-${campo}`
          const erroCampo = erro?.campos?.[campo]
          const primeiro = campo === CAMPOS[0]
          return (
            <div key={campo} className={campo === 'endereco' ? 'min-w-0 sm:col-span-2' : 'min-w-0'}>
              <label htmlFor={campoId} className="mb-1 block font-medium">{NOMES_CAMPOS[campo]}</label>
              <input
                ref={primeiro ? primeiroCampo : undefined}
                id={campoId}
                type="text"
                autoFocus={primeiro}
                value={dados[campo]}
                disabled={salvando}
                onChange={(evento: ChangeEvent<HTMLInputElement>) => {
                  const proximos = { ...dados, [campo]: evento.target.value }
                  alterado.current = Object.keys(mudancasNosDados(leadOriginal, proximos)).length > 0
                  setDados(proximos)
                }}
                aria-invalid={erroCampo ? true : undefined}
                aria-describedby={erroCampo ? `${campoId}-erro` : undefined}
                className="campo w-full min-w-0"
              />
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
