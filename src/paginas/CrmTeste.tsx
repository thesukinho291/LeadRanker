// Tela CRM de teste: escolher como o CRM de mentira responde e ver as entregas chegando.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import '../estilos/conta.css'

type Recebido = {
  id: number
  recebido_em: string
  idempotency_key: string | null
  evento: string | null
  payload: { lead?: { nome?: string } } | null
  assinatura_ok: boolean
  repetido: boolean
  status_respondido: number | null
}

const MODOS: Array<{ valor: string; nome: string; explica: string; codigo: string }> = [
  {
    valor: 'aceitar',
    nome: 'Receber normalmente',
    explica: 'Guarda o lead na hora e confirma a entrega.',
    codigo: 'Responde HTTP 200',
  },
  {
    valor: 'erro_500',
    nome: 'Fingir que saiu do ar',
    explica: 'Simula uma queda no CRM. O LeadRanker tenta entregar de novo sozinho.',
    codigo: 'Responde HTTP 500',
  },
  {
    valor: 'recusar_422',
    nome: 'Recusar dados incompletos',
    explica: 'Diz que faltou o DDD no telefone. Só resolve corrigindo os dados.',
    codigo: 'Responde HTTP 422',
  },
  {
    valor: 'lento',
    nome: 'Demorar demais para responder',
    explica: 'Espera 12 segundos. O LeadRanker desiste em 10 segundos e agenda nova tentativa.',
    codigo: 'Atraso de 12 s (timeout)',
  },
  {
    valor: 'instavel',
    nome: 'Falhar metade das vezes',
    explica: 'Ora aceita, ora falha, para você ver a nova tentativa funcionando.',
    codigo: 'Alterna HTTP 200 e HTTP 500',
  },
  {
    valor: 'assinatura_401',
    nome: 'Recusar o segredo de segurança',
    explica: 'Age como se o segredo configurado nos dois lados estivesse diferente.',
    codigo: 'Responde HTTP 401',
  },
]

export function CrmTeste() {
  const [modo, setModo] = useState('')
  const [recebidos, setRecebidos] = useState<Recebido[]>([])
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    api<{ recebidos: Recebido[] }>('GET', '/crm-teste/recebidos')
      .then((r) => setRecebidos(r.recebidos))
      .catch((e: Error) => setErro(e.message))
  }, [])

  useEffect(() => {
    api<{ modo: string }>('GET', '/crm-teste/modo')
      .then((r) => setModo(r.modo))
      .catch((e: Error) => setErro(e.message))
    carregar()
  }, [carregar])

  async function trocar(novoModo: string) {
    setErro('')
    try {
      setModo((await api<{ modo: string }>('PUT', '/crm-teste/modo', { modo: novoModo })).modo)
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <div className="tela-conta">
      <header className="cabecalho-conta">
        <h1 className="titulo-tela">CRM de teste</h1>
        <p>Um CRM de mentira, para você ver a entrega acontecendo.</p>
      </header>

      <section className="min-w-0">
        <fieldset>
          <legend className="titulo-parte">Como ele deve responder?</legend>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {MODOS.map((m) => (
              <label
                key={m.valor}
                className={`opcao flex items-start gap-2.5 ${modo === m.valor ? 'opcao-atual' : ''}`}
              >
                <input
                  type="radio"
                  name="modo"
                  checked={modo === m.valor}
                  onChange={() => trocar(m.valor)}
                  className="mt-1 shrink-0 accent-placa"
                />
                <span className="min-w-0">
                  <span className="block font-semibold">{m.nome}</span>
                  <span className="mt-0.5 block text-stone-600">{m.explica}</span>
                  <code className="mt-1.5 block font-mono text-xs text-concreto">{m.codigo}</code>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {erro && <p role="alert" className="mt-3 text-sm text-red-700">{erro}</p>}
      </section>

      <section aria-labelledby="titulo-chegou" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="titulo-chegou" className="titulo-parte">O que chegou</h2>
          <button type="button" onClick={carregar} className="botao">
            Atualizar
          </button>
        </div>

        {recebidos.length === 0 ? (
          <p className="text-sm text-stone-600">
            Nada ainda. Mande uma empresa pela <Link to="/leads" className="alvo-link underline">tela Empresas</Link> para ver aparecer aqui.
          </p>
        ) : (
          <div className="cartao-lista">
            <table className="tabela-responsiva w-full text-left text-sm">
              <thead className="bg-stone-100 text-xs text-stone-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Hora</th>
                  <th className="px-4 py-2.5 font-semibold">Lead</th>
                  <th className="px-4 py-2.5 font-semibold">Evento</th>
                  <th className="px-4 py-2.5 font-semibold">Assinatura</th>
                  <th className="px-4 py-2.5 font-semibold">Respondeu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borda">
                {recebidos.map((r) => (
                  <tr key={r.id}>
                    <td data-rotulo="Hora" className="px-4 py-2.5 text-stone-600">
                      {new Date(r.recebido_em).toLocaleTimeString('pt-BR')}
                    </td>
                    <td data-rotulo="Lead" className="px-4 py-2.5 font-medium">
                      <span>
                        {r.payload?.lead?.nome ?? 'Sem nome'}
                        {r.repetido && (
                          <span className="ml-2 inline-block rounded-full bg-stone-200 px-2 py-0.5 text-xs font-normal">
                            repetido, ignorado
                          </span>
                        )}
                      </span>
                    </td>
                    <td data-rotulo="Evento" className="px-4 py-2.5 font-mono text-xs">
                      {r.evento ?? 'Sem evento'}
                    </td>
                    <td data-rotulo="Assinatura" className="px-4 py-2.5">
                      {r.assinatura_ok ? 'Conferiu' : <span className="font-medium text-red-700">Não conferiu</span>}
                    </td>
                    <td data-rotulo="Respondeu" className="px-4 py-2.5 font-mono text-xs">
                      {r.status_respondido ?? 'Sem status'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs text-stone-500">
          Quando aparece &ldquo;repetido, ignorado&rdquo;, o mesmo envio chegou uma segunda vez e foi descartado para não duplicar o cadastro.
        </p>
      </section>
    </div>
  )
}
