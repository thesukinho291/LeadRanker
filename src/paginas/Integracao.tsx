// Tela Integração: para onde os leads vão (webhook), o segredo da assinatura e o histórico de envios.
import { useCallback, useEffect, useState } from 'react'
import { api, ErroApi } from '../lib/api'

type Integracao = { webhook_url: string; segredo: string; crm_teste_url: string; travada: boolean }
type Envio = {
  id: string
  lead_nome: string | null
  status: string
  tentativas: number
  ultimo_status_http: number | null
  ultimo_erro: string | null
  proxima_tentativa_em: string | null
  criado_em: string
}
type Tentativa = {
  numero: number
  iniciado_em: string
  duracao_ms: number | null
  status_http: number | null
  resposta_trecho: string | null
  erro_codigo: string | null
  payload: unknown
  cabecalhos: Record<string, string> | null
}
type Detalhe = { envio: Envio & { payload: unknown }; tentativas: Tentativa[]; motivo?: string; oQueFazer?: string }
type Teste = { status: number | null; duracaoMs: number; resposta: string; motivo?: string; oQueFazer?: string }

export const NOME_STATUS: Record<string, string> = {
  pendente: 'Pendente',
  enviado: 'Enviado',
  erro_aguardando: 'Erro, vai tentar de novo',
  erro_definitivo: 'Erro, precisa corrigir',
  desistiu: 'Desistiu',
}
export const COR_STATUS: Record<string, string> = {
  pendente: 'bg-stone-200 text-stone-700',
  enviado: 'bg-green-100 text-green-800',
  erro_aguardando: 'bg-amber-100 text-amber-800',
  erro_definitivo: 'bg-red-100 text-red-800',
  desistiu: 'bg-red-100 text-red-800',
}

const FILTROS: Array<[string, string]> = [
  ['', 'Todos'],
  ['enviado', 'Enviados'],
  ['erro_definitivo', 'Com erro'],
  ['erro_aguardando', 'Aguardando nova tentativa'],
  ['desistiu', 'Desistiu'],
]

const hora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const botao = 'rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm hover:bg-stone-100 disabled:opacity-50'

export function Integracao() {
  const [integ, setInteg] = useState<Integracao | null>(null)
  const [url, setUrl] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [teste, setTeste] = useState<Teste | null>(null)
  const [testando, setTestando] = useState(false)
  const [filtro, setFiltro] = useState('')
  const [envios, setEnvios] = useState<Envio[]>([])
  const [aberto, setAberto] = useState<string | null>(null)

  const carregarEnvios = useCallback(() => {
    api<{ envios: Envio[] }>('GET', `/envios${filtro ? `?status=${filtro}` : ''}`)
      .then((r) => setEnvios(r.envios))
      .catch((e: Error) => setErro(e.message))
  }, [filtro])

  useEffect(() => {
    api<{ integracao: Integracao }>('GET', '/integracao')
      .then((r) => {
        setInteg(r.integracao)
        setUrl(r.integracao.webhook_url)
      })
      .catch((e: Error) => setErro(e.message))
  }, [])
  useEffect(carregarEnvios, [carregarEnvios])

  async function acao(fn: () => Promise<{ integracao: Integracao }>, ok: string) {
    setErro('')
    setAviso('')
    try {
      const r = await fn()
      setInteg(r.integracao)
      setUrl(r.integracao.webhook_url)
      setAviso(ok)
    } catch (e) {
      setErro(e instanceof ErroApi ? (e.campos?.url ?? e.message) : 'Não consegui falar com a API.')
    }
  }

  async function testar() {
    setTestando(true)
    setTeste(null)
    try {
      setTeste((await api<{ resultado: Teste }>('POST', '/integracao/testar')).resultado)
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setTestando(false)
    }
  }

  return (
    <div className="max-w-4xl space-y-8">
      <section>
        <h1 className="text-lg font-semibold">Integração</h1>
        <p className="mt-1 text-sm text-stone-600">
          Quando você envia um lead, eu mando um POST com o JSON do lead para a URL abaixo, assinado com o segredo.
        </p>
        {integ && (
          <div className="mt-4 space-y-4 rounded-lg border border-stone-200 bg-white p-4 text-sm">
            <label className="block">
              URL do webhook
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={integ.travada}
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 font-mono text-xs disabled:bg-stone-100"
              />
            </label>
            {integ.travada && <p className="text-xs text-stone-500">Na demonstração o envio vai só para o CRM de teste.</p>}
            <div className="flex flex-wrap gap-2">
              {!integ.travada && (
                <button className={botao} onClick={() => acao(() => api('PUT', '/integracao', { url }), 'URL salva.')}>
                  Salvar URL
                </button>
              )}
              {!integ.travada && url !== integ.crm_teste_url && (
                <button className={botao} onClick={() => acao(() => api('PUT', '/integracao', { url: integ.crm_teste_url }), 'Voltei para o CRM de teste.')}>
                  Usar o CRM de teste
                </button>
              )}
              <button className={botao} onClick={testar} disabled={testando}>
                {testando ? 'Testando…' : 'Testar conexão'}
              </button>
            </div>

            <div>
              <p>Segredo (o CRM usa para conferir a assinatura)</p>
              <p className="mt-1 break-all rounded-md bg-stone-100 px-3 py-2 font-mono text-xs">{mostrar ? integ.segredo : '•'.repeat(32)}</p>
              <div className="mt-2 flex gap-2">
                <button className={botao} onClick={() => setMostrar(!mostrar)}>
                  {mostrar ? 'Esconder' : 'Mostrar'}
                </button>
                <button className={botao} onClick={() => navigator.clipboard.writeText(integ.segredo).then(() => setAviso('Segredo copiado.'))}>
                  Copiar
                </button>
                <button className={botao} onClick={() => acao(() => api('POST', '/integracao/segredo'), 'Segredo novo gerado. Atualize no CRM.')}>
                  Gerar outro
                </button>
              </div>
            </div>
            {aviso && <p className="text-green-800">{aviso}</p>}
            {erro && <p className="text-red-700">{erro}</p>}
            {teste && (
              <div className={`rounded-md p-3 ${teste.status && teste.status < 300 ? 'bg-green-50' : 'bg-red-50'}`}>
                <p className="font-medium">
                  {teste.status ? `O CRM respondeu ${teste.status}` : 'Não chegou no CRM'} em {teste.duracaoMs} ms.
                </p>
                {teste.motivo && <p>{teste.motivo}</p>}
                {teste.oQueFazer && <p className="text-stone-700">{teste.oQueFazer}</p>}
                {teste.resposta && <pre className="mt-2 overflow-x-auto text-xs">{teste.resposta}</pre>}
              </div>
            )}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Envios</h2>
          <button className={botao} onClick={carregarEnvios}>
            Atualizar
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {FILTROS.map(([v, n]) => (
            <button
              key={v}
              onClick={() => setFiltro(v)}
              className={`rounded-full px-3 py-1 text-xs ${filtro === v ? 'bg-stone-900 text-white' : 'bg-stone-200 text-stone-700'}`}
            >
              {n}
            </button>
          ))}
        </div>
        {envios.length === 0 ? (
          <p className="mt-4 text-sm text-stone-600">Nenhum envio aqui. Os envios saem da tela Leads.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
            {envios.map((e) => (
              <li key={e.id}>
                <button onClick={() => setAberto(aberto === e.id ? null : e.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-stone-50">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${COR_STATUS[e.status]}`}>{NOME_STATUS[e.status]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.lead_nome ?? 'Lead apagado'}</span>
                    {e.ultimo_erro && <span className="block truncate text-xs text-stone-600">{e.ultimo_erro}</span>}
                  </span>
                  <span className="text-xs text-stone-500">
                    {e.tentativas} {e.tentativas === 1 ? 'tentativa' : 'tentativas'} · {hora(e.criado_em)}
                  </span>
                </button>
                {aberto === e.id && <DetalheEnvio id={e.id} aoMudar={carregarEnvios} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function DetalheEnvio({ id, aoMudar }: { id: string; aoMudar: () => void }) {
  const [d, setD] = useState<Detalhe | null>(null)
  const [reenviando, setReenviando] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    api<Detalhe>('GET', `/envios/${id}`).then(setD).catch((e: Error) => setErro(e.message))
  }, [id])
  useEffect(carregar, [carregar])

  async function reenviar() {
    setReenviando(true)
    setErro('')
    try {
      await api('POST', `/envios/${id}/reenviar`)
      carregar()
      aoMudar()
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setReenviando(false)
    }
  }

  if (!d) return <p className="px-4 py-3 text-sm text-stone-500">{erro || 'Carregando…'}</p>
  const ultima = d.tentativas.at(-1)
  return (
    <div className="space-y-4 border-t border-stone-100 bg-stone-50 px-4 py-4 text-sm">
      {d.motivo && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
          <p className="font-medium">{d.motivo}</p>
          <p className="mt-1 text-stone-700">{d.oQueFazer}</p>
        </div>
      )}
      {d.envio.status !== 'enviado' && (
        <button onClick={reenviar} disabled={reenviando} className="rounded-md bg-stone-900 px-3 py-1.5 text-white hover:bg-stone-700 disabled:opacity-50">
          {reenviando ? 'Reenviando…' : 'Reenviar'}
        </button>
      )}
      {erro && <p className="text-red-700">{erro}</p>}

      <div>
        <p className="font-medium">Tentativas</p>
        <ol className="mt-1 space-y-1">
          {d.tentativas.map((t) => (
            <li key={t.numero} className="flex flex-wrap gap-x-3 text-stone-700">
              <span>#{t.numero}</span>
              <span>{hora(t.iniciado_em)}</span>
              <span>{t.status_http ? `HTTP ${t.status_http}` : (t.erro_codigo ?? 'sem resposta')}</span>
              {t.duracao_ms !== null && <span>{t.duracao_ms} ms</span>}
              {t.resposta_trecho && <code className="truncate text-xs text-stone-500">{t.resposta_trecho}</code>}
            </li>
          ))}
        </ol>
        {d.envio.proxima_tentativa_em && <p className="mt-1 text-stone-600">Próxima tentativa automática: {hora(d.envio.proxima_tentativa_em)}.</p>}
      </div>

      {ultima?.cabecalhos && (
        <div>
          <p className="font-medium">Cabeçalhos da última tentativa</p>
          <pre className="mt-1 overflow-x-auto rounded-md bg-white p-3 text-xs">
            {Object.entries(ultima.cabecalhos)
              .map(([k, v]) => `${k}: ${v}`)
              .join('\n')}
          </pre>
        </div>
      )}
      <div>
        <p className="font-medium">JSON enviado</p>
        <pre className="mt-1 max-h-72 overflow-auto rounded-md bg-white p-3 text-xs">{JSON.stringify(ultima?.payload ?? d.envio.payload, null, 2)}</pre>
      </div>
    </div>
  )
}
