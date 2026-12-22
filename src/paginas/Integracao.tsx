// Tela CRM: configurar o destino dos envios (webhook) e acompanhar o que já foi enviado.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useConfirmacao } from '../componentes/Confirmacao'
import { api, ErroApi } from '../lib/api'
import '../estilos/conta.css'

type DadosIntegracao = { webhook_url: string; segredo: string; crm_teste_url: string; travada: boolean }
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
  pendente: 'Na fila',
  enviado: 'Entregue',
  erro_aguardando: 'Vai tentar de novo',
  erro_definitivo: 'Precisa corrigir',
  desistiu: 'Desistiu',
}

export const COR_STATUS: Record<string, string> = {
  pendente: 'bg-stone-100 text-stone-700',
  enviado: 'bg-green-50 text-green-800',
  erro_aguardando: 'bg-amber-50 text-amber-800',
  erro_definitivo: 'bg-red-50 text-red-700',
  desistiu: 'bg-stone-200 text-stone-800',
}

const FILTROS: Array<[string, string]> = [
  ['', 'Todos'],
  ['enviado', 'Entregues'],
  ['erro_definitivo', 'Precisa corrigir'],
  ['erro_aguardando', 'Vai tentar de novo'],
  ['desistiu', 'Desistiu'],
]

const hora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function Integracao() {
  const { confirmar, janela } = useConfirmacao()
  const [integ, setInteg] = useState<DadosIntegracao | null>(null)
  const [url, setUrl] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [mostrar, setMostrar] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [erroUrl, setErroUrl] = useState('')
  const [teste, setTeste] = useState<Teste | null>(null)
  const [testando, setTestando] = useState(false)
  const [filtro, setFiltro] = useState('')
  const [lista, setLista] = useState<{ estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'pronta'; envios: Envio[] }>({ estado: 'carregando' })
  const [aberto, setAberto] = useState<string | null>(null)
  const timerCopia = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timerCopia.current) clearTimeout(timerCopia.current)
  }, [])

  // Só vale a resposta do último pedido: trocar de filtro rápido não mistura as listas.
  const pedido = useRef(0)
  const filtroAtual = useRef('')
  const carregarEnvios = useCallback(() => {
    const meu = ++pedido.current
    const status = filtroAtual.current
    setLista({ estado: 'carregando' })
    api<{ envios: Envio[] }>('GET', `/envios${status ? `?status=${status}` : ''}`)
      .then((r) => meu === pedido.current && setLista({ estado: 'pronta', envios: r.envios }))
      .catch((e: Error) => meu === pedido.current && setLista({ estado: 'erro', mensagem: e.message }))
  }, [])

  useEffect(() => {
    api<{ integracao: DadosIntegracao }>('GET', '/integracao')
      .then((r) => {
        setInteg(r.integracao)
        setUrl(r.integracao.webhook_url)
      })
      .catch((e: Error) => setErro(e.message))
  }, [])

  useEffect(() => {
    carregarEnvios()
    return () => { pedido.current++ }
  }, [carregarEnvios])

  async function acao(fn: () => Promise<{ integracao: DadosIntegracao }>, ok: string) {
    setSalvando(true)
    setErro('')
    setErroUrl('')
    setAviso('')
    try {
      const r = await fn()
      setInteg(r.integracao)
      setUrl(r.integracao.webhook_url)
      setAviso(ok)
    } catch (e) {
      if (e instanceof ErroApi && e.campos?.url) setErroUrl(e.campos.url)
      else setErro((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  async function testar() {
    setTestando(true)
    setTeste(null)
    setErro('')
    try {
      setTeste((await api<{ resultado: Teste }>('POST', '/integracao/testar')).resultado)
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setTestando(false)
    }
  }

  async function copiarSegredo() {
    if (!integ) return
    try {
      await navigator.clipboard.writeText(integ.segredo)
      setCopiado(true)
      if (timerCopia.current) clearTimeout(timerCopia.current)
      timerCopia.current = setTimeout(() => setCopiado(false), 2000)
    } catch {
      setErro('Não consegui copiar o segredo.')
    }
  }

  async function trocarSegredo() {
    const sim = await confirmar({
      titulo: 'Gerar outro segredo?',
      texto: 'O segredo antigo para de valer na hora. Você vai precisar atualizar o segredo no seu CRM.',
      acao: 'Gerar outro segredo',
      manter: 'Manter o atual',
    })
    if (!sim) return
    await acao(() => api('POST', '/integracao/segredo'), 'Segredo novo gerado. Atualize no seu CRM.')
  }

  const testeOk = Boolean(teste?.status && teste.status < 300)

  return (
    <div className="tela-conta">
      <header className="cabecalho-conta">
        <h1 className="titulo-tela">CRM</h1>
        <p>Usa um CRM? Mande as empresas escolhidas para lá com um clique.</p>
      </header>

      {integ && (
        <section aria-label="Como conectar" className="space-y-4">
          <ol className="cartao passos-crm text-sm">
            <li className="passo-crm">
              <span aria-hidden="true" className="passo-numero">1</span>
              <div className="min-w-0 space-y-3">
                <h2 className="titulo-parte">Cole o endereço que o seu CRM deu</h2>
                <div>
                  <label htmlFor="url-crm" className="font-semibold">Endereço do CRM (webhook)</label>
                  <input
                    id="url-crm"
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value)
                      setErroUrl('')
                    }}
                    disabled={integ.travada}
                    aria-invalid={Boolean(erroUrl) || undefined}
                    aria-describedby={erroUrl ? 'erro-url' : undefined}
                    className={`campo mt-1 w-full font-mono text-xs disabled:opacity-65 ${erroUrl ? 'campo-invalido' : ''}`}
                  />
                  {erroUrl && <p id="erro-url" role="alert" className="mt-1 text-xs font-medium text-red-700">{erroUrl}</p>}
                </div>

                {integ.travada ? (
                  <p className="text-xs text-stone-500">Na demonstração o envio vai só para o CRM de teste.</p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={salvando}
                        className="botao-principal"
                        onClick={() => acao(() => api('PUT', '/integracao', { url }), 'Endereço salvo.')}
                      >
                        Salvar endereço
                      </button>
                      {aviso && <span role="status" className="font-medium text-stone-700">{aviso}</span>}
                    </div>

                    <div className="rounded-xl border border-borda bg-stone-50 p-3">
                      <p className="text-stone-600">
                        Não tem um CRM agora? O CRM de teste é um destino falso aqui do próprio site para você ver a entrega funcionando.
                      </p>
                      {integ.webhook_url !== integ.crm_teste_url ? (
                        <button
                          type="button"
                          disabled={salvando}
                          className="botao mt-2"
                          onClick={() => acao(() => api('PUT', '/integracao', { url: integ.crm_teste_url }), 'Usando o CRM de teste.')}
                        >
                          Usar o CRM de teste
                        </button>
                      ) : (
                        <p className="mt-1 text-xs font-medium text-stone-700">Você está usando o CRM de teste.</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </li>

            <li className="passo-crm">
              <span aria-hidden="true" className="passo-numero">2</span>
              <div className="min-w-0 space-y-3">
                <h2 className="titulo-parte">Teste a conexão</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="botao" onClick={testar} disabled={testando}>
                    {testando ? 'Testando…' : 'Testar conexão'}
                  </button>
                  {!integ.travada && url !== integ.webhook_url && (
                    <span className="text-xs text-stone-500">Salve o endereço acima antes de testar o novo.</span>
                  )}
                </div>

                {teste && (
                  <div
                    role={testeOk ? 'status' : 'alert'}
                    className={`rounded-2xl border p-3 ${
                      testeOk ? 'border-green-200 bg-green-50' : 'border-red-100 bg-red-50'
                    }`}
                  >
                    <p className="font-semibold">
                      {teste.status ? `O CRM respondeu (${teste.status})` : 'Não chegou no CRM'} em {teste.duracaoMs} ms.
                    </p>
                    {teste.motivo && <p className="mt-1">{teste.motivo}</p>}
                    {teste.oQueFazer && <p className="mt-1 text-stone-700">{teste.oQueFazer}</p>}
                    {teste.resposta && <pre className="codigo-bloco mt-2">{teste.resposta}</pre>}
                  </div>
                )}
              </div>
            </li>

            <li className="passo-crm">
              <span aria-hidden="true" className="passo-numero">3</span>
              <div className="min-w-0 space-y-1">
                <h2 className="titulo-parte">
                  <Link to="/leads" className="alvo-link underline">Envie pela tela Empresas</Link>
                </h2>
                <p className="text-stone-600">
                  Abra a ficha de uma empresa ou selecione até 10 na lista e clique em Enviar ao CRM.
                </p>
              </div>
            </li>
          </ol>

          <details className="bloco-tecnico text-sm">
            <summary>Para quem programa</summary>
            <div className="bloco-tecnico-corpo space-y-3">
              <p className="text-stone-600">
                Cada entrega envia um POST com o JSON do lead assinado com o segredo abaixo para o seu CRM conferir a autenticidade.
              </p>
              <div>
                <p className="font-semibold">Segredo da assinatura</p>
                <p className="mt-1 break-all rounded-xl border border-borda bg-stone-100 px-3 py-2 font-mono text-xs">
                  {mostrar ? integ.segredo : '•'.repeat(32)}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="botao" onClick={() => setMostrar(!mostrar)}>
                    {mostrar ? 'Esconder' : 'Mostrar'}
                  </button>
                  <button type="button" aria-live="polite" className="botao" onClick={copiarSegredo}>
                    {copiado ? 'Copiado' : 'Copiar'}
                  </button>
                  <button type="button" disabled={salvando} className="botao" onClick={trocarSegredo}>
                    Gerar outro
                  </button>
                </div>
              </div>
            </div>
          </details>
        </section>
      )}

      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}

      <section aria-labelledby="titulo-envios" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="titulo-envios" className="titulo-parte">O que já foi enviado</h2>
          <button type="button" className="botao" onClick={carregarEnvios}>
            Atualizar
          </button>
        </div>

        <div role="group" aria-label="Filtrar envios por situação" className="abas abas-quebra">
          {FILTROS.map(([valor, nome]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={filtro === valor}
              onClick={() => {
                if (filtroAtual.current === valor) return
                filtroAtual.current = valor
                setFiltro(valor)
                carregarEnvios()
              }}
            >
              {nome}
            </button>
          ))}
        </div>

        {lista.estado === 'carregando' ? (
          <p role="status" className="text-sm text-stone-500">Carregando envios…</p>
        ) : lista.estado === 'erro' ? (
          <p role="alert" className="text-sm text-red-700">{lista.mensagem || 'Não consegui carregar os envios.'}</p>
        ) : lista.envios.length === 0 ? (
          <p className="text-sm text-stone-600">
            Nenhum envio nesta lista. Você pode mandar empresas pela <Link to="/leads" className="alvo-link underline">tela Empresas</Link>.
          </p>
        ) : (
          <ul className="cartao-lista divide-y divide-borda">
            {lista.envios.map((e) => {
              const expandido = aberto === e.id
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    aria-expanded={expandido}
                    onClick={() => setAberto(expandido ? null : e.id)}
                    className="flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left text-sm hover:bg-stone-50"
                  >
                    <span
                      data-status={e.status}
                      className={`selo-situacao ${COR_STATUS[e.status] ?? 'bg-stone-100 text-stone-700'}`}
                    >
                      {NOME_STATUS[e.status] ?? e.status}
                    </span>
                    <span className="min-w-0 flex-[1_1_9rem]">
                      <span className="block truncate font-semibold">{e.lead_nome ?? 'Empresa removida'}</span>
                      {e.ultimo_erro && <span className="block truncate text-xs text-stone-600">{e.ultimo_erro}</span>}
                    </span>
                    <span className="flex flex-wrap gap-x-3 text-xs text-stone-500">
                      <span>{e.tentativas} {e.tentativas === 1 ? 'tentativa' : 'tentativas'}</span>
                      <span>{hora(e.criado_em)}</span>
                    </span>
                  </button>
                  {expandido && <DetalheEnvio id={e.id} aoMudar={carregarEnvios} />}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {janela}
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

  if (!d) {
    return (
      <p role={erro ? 'alert' : 'status'} className={`border-t border-borda px-4 py-3 text-sm ${erro ? 'text-red-700' : 'text-stone-500'}`}>
        {erro || 'Carregando detalhes…'}
      </p>
    )
  }

  const ultima = d.tentativas.at(-1)

  return (
    <div className="space-y-3 border-t border-borda bg-stone-50 px-4 py-4 text-sm">
      {d.motivo ? (
        <div className="rounded-2xl border border-borda bg-white p-3">
          <p className="font-semibold">{d.motivo}</p>
          {d.oQueFazer && <p className="mt-1 text-stone-700">{d.oQueFazer}</p>}
        </div>
      ) : d.envio.status === 'enviado' ? (
        <p className="text-stone-700">O CRM confirmou que recebeu os dados desta empresa.</p>
      ) : null}

      {d.envio.proxima_tentativa_em && (
        <p className="text-stone-600">Próxima tentativa automática em {hora(d.envio.proxima_tentativa_em)}.</p>
      )}

      {d.envio.status !== 'enviado' && (
        <button type="button" onClick={reenviar} disabled={reenviando} className="botao">
          {reenviando ? 'Reenviando…' : 'Reenviar'}
        </button>
      )}

      {erro && <p role="alert" className="text-red-700">{erro}</p>}

      <details className="bloco-tecnico">
        <summary>Para quem programa</summary>
        <div className="bloco-tecnico-corpo space-y-4">
          <div>
            <p className="font-semibold">Tentativas</p>
            <ol className="mt-1 space-y-1">
              {d.tentativas.map((t) => (
                <li key={t.numero} className="flex flex-wrap gap-x-3 text-xs text-stone-700">
                  <span className="font-semibold">Tentativa {t.numero}</span>
                  <span>{hora(t.iniciado_em)}</span>
                  <span>{t.status_http ? `HTTP ${t.status_http}` : (t.erro_codigo ?? 'sem resposta')}</span>
                  {t.duracao_ms !== null && <span>{t.duracao_ms} ms</span>}
                  {t.resposta_trecho && <code className="break-all text-stone-500">{t.resposta_trecho}</code>}
                </li>
              ))}
            </ol>
          </div>

          {ultima?.cabecalhos && (
            <div>
              <p className="font-semibold">Cabeçalhos da última tentativa</p>
              <pre className="codigo-bloco mt-1">
                {Object.entries(ultima.cabecalhos)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join('\n')}
              </pre>
            </div>
          )}

          <div>
            <p className="font-semibold">JSON enviado</p>
            <pre className="codigo-bloco mt-1 max-h-72 overflow-auto">
              {JSON.stringify(ultima?.payload ?? d.envio.payload, null, 2)}
            </pre>
          </div>
        </div>
      </details>
    </div>
  )
}
