// Tela Leads: tudo o que já foi buscado, da maior nota para a menor. Os filtros viram a query do GET /api/leads.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { MesaLeads } from '../componentes/MesaLeads'
import { Vidro } from '../componentes/Vidro'
import { api, ErroApi } from '../lib/api'
import { NOME_CLASSIFICACAO, NOME_ETAPA, type Lead } from '../lib/leads'

const POR_PAGINA = 50

export function Leads() {
  const [classificacao, setClassificacao] = useState('')
  const [etapa, setEtapa] = useState('')
  const [notaMin, setNotaMin] = useState('')
  const [pagina, setPagina] = useState(1)
  const [dados, setDados] = useState<{ leads: Lead[]; total: number } | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    let vivo = true
    const q = new URLSearchParams({ pagina: String(pagina) })
    if (classificacao) q.set('classificacao', classificacao)
    if (etapa) q.set('etapa', etapa)
    if (notaMin) q.set('nota_min', notaMin)
    setErro('')
    setCarregando(true)
    api<{ leads: Lead[]; total: number }>('GET', `/leads?${q}`)
      .then((r) => vivo && setDados(r))
      .catch((e: Error) => {
        if (!vivo) return
        setDados(null)
        setErro(e.message)
      })
      .finally(() => {
        if (!vivo) return
        // Lista nova, seleção nova: nada fica marcado fora da vista.
        setSelecionados(new Set())
        setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [classificacao, etapa, notaMin, pagina, recarga])

  function mudar(set: (v: string) => void, confirmar: () => boolean) {
    return (e: { target: { value: string } }) => {
      if (!confirmar()) return
      set(e.target.value)
      irPara(1)
    }
  }

  // Só vai para o CRM o que está à vista: trocar a lista desmarca tudo.
  function irPara(nova: number) {
    setPagina(nova)
    setSelecionados(new Set())
  }

  function atualizar(lead: Lead) {
    setDados((d) => d && { ...d, leads: d.leads.map((l) => (l.id === lead.id ? lead : l)) })
  }

  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [enviando, setEnviando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const ocupado = enviando || excluindo || carregando
  const [resultado, setResultado] = useState<{ texto: string; erro?: boolean } | null>(null)

  function marcar(id: string) {
    setSelecionados((s) => {
      const novo = new Set(s)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })
  }

  async function enviar(forcar = false) {
    if (ocupado || selecionados.size === 0 || selecionados.size > 10) return
    setEnviando(true)
    setResultado(null)
    type Resposta = { criados: Array<{ status: string }>; ignorados: Array<{ motivo: string }> }
    try {
      const r = await api<Resposta>('POST', '/leads/enviar', { lead_ids: [...selecionados], forcar })
      const ok = r.criados.filter((c) => c.status === 'enviado').length
      const comErro = r.criados.length - ok
      const ja = r.ignorados.filter((i) => i.motivo === 'ja_enviado').length
      setResultado({ erro: comErro > 0, texto:
        ([ok && `${ok} entregue(s)`, comErro && `${comErro} com erro (veja em Integração)`, ja && `${ja} já tinha(m) sido enviado(s)`]
          .filter(Boolean)
          .join(', ') || 'Envio concluído') + '.',
      })
      setSelecionados(new Set())
    } catch (e) {
      setResultado({ erro: true, texto: e instanceof ErroApi && e.codigo === 'ja_enviado' ? 'Esses leads já foram enviados. Use "Enviar de novo" se quiser mandar outra vez.' : (e as Error).message })
    } finally {
      setEnviando(false)
    }
  }

  async function excluir() {
    const ids = [...selecionados]
    if (ocupado || !dados || ids.length === 0) return
    const quais = ids.length === 1 ? `"${dados.leads.find((l) => l.id === ids[0])?.nome}"` : `${ids.length} leads`
    if (!window.confirm(`Excluir ${quais}? Os envios ao CRM também somem do histórico, e não dá para desfazer.`)) return
    setExcluindo(true)
    setResultado(null)
    try {
      const { excluidos } = await api<{ excluidos: string[] }>('POST', '/leads/excluir', { lead_ids: ids })
      setResultado({ texto: excluidos.length === 1 ? '1 lead excluído.' : `${excluidos.length} leads excluídos.` })
      setSelecionados(new Set())
      // A última página pode ter ficado vazia.
      if (pagina > 1 && excluidos.length >= dados.leads.length) setPagina(pagina - 1)
    } catch (e) {
      setResultado({ erro: true, texto: (e as Error).message })
    } finally {
      setRecarga((n) => n + 1)
      setExcluindo(false)
    }
  }

  const paginas = dados ? Math.max(1, Math.ceil(dados.total / POR_PAGINA)) : 1

  return (
    <MesaLeads leads={dados?.leads ?? []} aoAtualizar={atualizar} selecionados={selecionados}
      aoMarcar={marcar} marcacaoBloqueada={ocupado}
      cabecalho={() => <>
        <div className="flex items-baseline gap-3">
          <h1 className="titulo-tela">Leads</h1>
          {dados && <span className="text-sm text-stone-600">{dados.total === 1 ? '1 lead' : `${dados.total} leads`}</span>}
        </div>


        <div className="my-3 min-h-5 text-sm">
          {carregando && <p role="status" className="text-stone-600">Carregando leads…</p>}
          {erro && <p role="alert" className="text-red-700">{erro}</p>}
        </div>
      </>}
      barra={(confirmar) => <>
        <Vidro className="barra-lista">
          <div className="grid grid-cols-3 gap-1">
            <select value={classificacao} onChange={mudar(setClassificacao, confirmar)} disabled={enviando || excluindo} className="filtro-vidro" aria-label="Classificação">
              <option value="">Notas</option>
              {Object.entries(NOME_CLASSIFICACAO).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <select value={etapa} onChange={mudar(setEtapa, confirmar)} disabled={enviando || excluindo} className="filtro-vidro" aria-label="Etapa">
              <option value="">Etapas</option>
              {Object.entries(NOME_ETAPA).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <select value={notaMin} onChange={mudar(setNotaMin, confirmar)} disabled={enviando || excluindo} className="filtro-vidro" aria-label="Nota mínima">
              <option value="">Nota mín.</option>
              <option value="70">70 ou mais</option>
              <option value="50">50 ou mais</option>
              <option value="30">30 ou mais</option>
            </select>
          </div>
        {selecionados.size > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 p-1">
            <button onClick={() => enviar()} disabled={ocupado || selecionados.size > 10} className="botao-principal">
              {enviando ? 'Enviando…' : `Enviar ${selecionados.size} ao CRM`}
            </button>
            <button onClick={() => enviar(true)} disabled={ocupado || selecionados.size > 10} className="botao">Enviar de novo</button>
            {dados && selecionados.size < dados.leads.length && (
              <button onClick={() => setSelecionados(new Set(dados.leads.map((l) => l.id)))} disabled={ocupado} className="botao">Marcar todos</button>
            )}
            <button onClick={() => setSelecionados(new Set())} disabled={ocupado} className="botao">Limpar</button>
            <button onClick={() => confirmar() && excluir()} disabled={ocupado} className="botao text-red-700">
              {excluindo ? 'Excluindo…' : `Excluir ${selecionados.size}`}
            </button>
            {selecionados.size > 10 && <p role="alert" className="text-sm text-red-700">Para o CRM, no máximo 10 por vez.</p>}
          </div>
        )}
        </Vidro>
        {resultado && <p role={resultado.erro ? 'alert' : 'status'} className={resultado.erro ? 'py-2 text-sm text-red-700' : 'py-2 text-sm text-green-800'}>{resultado.texto}</p>}
        {dados?.total === 0 && <p className="text-sm text-stone-600">
          Nenhum lead por aqui. <Link to="/buscar" className="alvo-link underline">Fazer uma busca</Link>
        </p>}
      </>}
      rodape={(confirmar) => paginas > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <button disabled={ocupado || pagina === 1} onClick={() => confirmar() && irPara(pagina - 1)} className="botao">
                Anterior
              </button>
              <span className="text-stone-500">
                Página {pagina} de {paginas}
              </span>
              <button disabled={ocupado || pagina >= paginas} onClick={() => confirmar() && irPara(pagina + 1)} className="botao">
                Próxima
              </button>
            </div>
          )}
    />
  )
}
