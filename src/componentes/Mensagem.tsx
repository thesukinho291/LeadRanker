import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { api, ErroApi } from '../lib/api'
import { linkInstagram, linkSite, type Lead } from '../lib/leads'
import { esquecerRascunho, guardarRascunho, lerRascunho, marcarFalha } from '../lib/rascunhos'

type Perfil = { nome: string; empresa: string; oferta: string; cidade: string; exemplosTexto: string }

const PERFIL_VAZIO: Perfil = { nome: '', empresa: '', oferta: '', cidade: '', exemplosTexto: '' }

function CompletarPerfil({ aoPronto, aoMudarSujo }: {
  aoPronto: () => void
  aoMudarSujo: (sujo: boolean) => void
}) {
  const id = useId()
  const [nome, setNome] = useState('')
  const [oferta, setOferta] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<ErroApi | null>(null)
  const tocou = useRef({ nome: false, oferta: false })
  const vivo = useRef(true)
  const pedidoPerfil = useRef<Promise<Perfil> | null>(null)

  useEffect(() => {
    vivo.current = true
    const promessa = api<{ perfil: Perfil }>('GET', '/perfil')
      .then((r) => r.perfil)
      .catch(() => PERFIL_VAZIO)
    pedidoPerfil.current = promessa
    promessa.then((perfil) => {
      if (!vivo.current) return
      if (!tocou.current.nome) setNome(perfil.nome)
      if (!tocou.current.oferta) setOferta(perfil.oferta)
    })
    return () => {
      vivo.current = false
    }
  }, [])

  async function salvarEEscrever(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (salvando) return
    setSalvando(true)
    setErro(null)
    try {
      const base = (await pedidoPerfil.current) ?? PERFIL_VAZIO
      await api('PUT', '/perfil', { ...base, nome, oferta })
      if (!vivo.current) return
      aoMudarSujo(false)
      aoPronto()
    } catch (e) {
      if (vivo.current) setErro(e instanceof ErroApi ? e : new ErroApi(0, 'rede', 'Não consegui salvar seus dados.'))
    } finally {
      if (vivo.current) setSalvando(false)
    }
  }

  const erroNome = erro?.campos?.nome
  const erroOferta = erro?.campos?.oferta

  return (
    <form onSubmit={salvarEEscrever} className="perfil-falta space-y-3">
      <p className="font-semibold">Para escrever em seu nome, preciso de duas coisas.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor={`${id}-nome`} className="mb-1 block text-sm font-medium">Seu nome</label>
          <input
            id={`${id}-nome`}
            type="text"
            value={nome}
            disabled={salvando}
            onChange={(e) => {
              tocou.current.nome = true
              setNome(e.target.value)
              aoMudarSujo(true)
            }}
            aria-invalid={erroNome ? true : undefined}
            aria-describedby={erroNome ? `${id}-nome-erro` : undefined}
            className="campo w-full min-w-0"
          />
          {erroNome && <p id={`${id}-nome-erro`} role="alert" className="mt-1 text-xs text-red-700">{erroNome}</p>}
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-oferta`} className="mb-1 block text-sm font-medium">O que você vende?</label>
          <input
            id={`${id}-oferta`}
            type="text"
            placeholder="Ex.: sites para comércio local"
            value={oferta}
            disabled={salvando}
            onChange={(e) => {
              tocou.current.oferta = true
              setOferta(e.target.value)
              aoMudarSujo(true)
            }}
            aria-invalid={erroOferta ? true : undefined}
            aria-describedby={erroOferta ? `${id}-oferta-erro` : undefined}
            className="campo w-full min-w-0"
          />
          {erroOferta && <p id={`${id}-oferta-erro`} role="alert" className="mt-1 text-xs text-red-700">{erroOferta}</p>}
        </div>
      </div>
      {erro && !erroNome && !erroOferta && <p role="alert" className="text-sm text-red-700">{erro.message}</p>}
      <div>
        <button type="submit" disabled={salvando} className="botao-principal">
          {salvando ? 'Salvando…' : 'Salvar e escrever'}
        </button>
      </div>
    </form>
  )
}

export function Mensagem({
  lead,
  escrevendo,
  versaoAnalise,
  erroAnalise,
  avisoIa,
  textoRef,
  aoEscrever,
  aoAtualizar,
  aoAbrirWhatsApp,
  aoMudarSujo,
  aoNaoSalvar,
}: {
  lead: Lead
  escrevendo: boolean
  versaoAnalise: number
  erroAnalise: ErroApi | null
  avisoIa: string
  textoRef: RefObject<string>
  aoEscrever: () => void
  aoAtualizar: (lead: Lead, campos?: (keyof Lead)[]) => void
  aoAbrirWhatsApp: () => void
  aoMudarSujo: (sujo: boolean) => void
  /** O salvamento falhou depois que a pessoa já tinha ido para outra empresa. */
  aoNaoSalvar: (lead: Lead) => void
}) {
  const idCampo = useId()
  const [rascunho] = useState(() => lerRascunho(lead.id))
  const campoRef = useRef<HTMLTextAreaElement>(null)
  const [texto, setTexto] = useState(rascunho?.texto ?? lead.mensagem)
  const [focado, setFocado] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [erroSalvar, setErroSalvar] = useState(rascunho?.falhou ?? false)
  const [copiada, setCopiada] = useState(false)
  const [erroCopia, setErroCopia] = useState(false)

  const ultimaSalva = useRef(lead.mensagem)
  const ultimaAnalise = useRef(versaoAnalise)
  const versaoSalvar = useRef(0)
  const fila = useRef(Promise.resolve())
  const vivo = useRef(true)
  const timerSalvo = useRef<ReturnType<typeof setTimeout> | null>(null)
  const timerCopia = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Texto que voltou de um salvamento que falhou.
  useLayoutEffect(() => {
    if (!rascunho) return
    textoRef.current = rascunho.texto
    aoMudarSujo(rascunho.falhou)
  }, [rascunho, textoRef, aoMudarSujo])

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      // Saiu mesmo com o aviso de "Não salvou" na tela: escolheu descartar.
      if (lerRascunho(lead.id)?.falhou) esquecerRascunho(lead.id)
      if (timerSalvo.current) clearTimeout(timerSalvo.current)
      if (timerCopia.current) clearTimeout(timerCopia.current)
    }
  }, [lead.id])

  // Quando a IA escreve uma mensagem nova (ou a mensagem muda por fora), traz o texto para o balão.
  useLayoutEffect(() => {
    const novaAnalise = versaoAnalise !== ultimaAnalise.current
    ultimaAnalise.current = versaoAnalise
    if (!novaAnalise && lead.mensagem === ultimaSalva.current) return
    const escrevendoAgora = !novaAnalise && textoRef.current !== ultimaSalva.current
    ultimaSalva.current = lead.mensagem
    // Não passa por cima do que a pessoa está digitando.
    if (escrevendoAgora) return aoMudarSujo(textoRef.current !== lead.mensagem)
    esquecerRascunho(lead.id)
    textoRef.current = lead.mensagem
    setTexto(lead.mensagem)
    setErroSalvar(false)
    aoMudarSujo(false)
  }, [lead.id, lead.mensagem, versaoAnalise, aoMudarSujo, textoRef])

  // Reserva para navegadores sem field-sizing: content.
  useLayoutEffect(() => {
    const el = campoRef.current
    if (!el || (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content'))) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [texto, escrevendo])

  function salvarAgora(valor: string) {
    if (valor === ultimaSalva.current) return
    const versao = ++versaoSalvar.current
    guardarRascunho(lead.id, valor)
    // O texto já está a caminho: trocar de empresa agora não perde nada, então não precisa perguntar.
    aoMudarSujo(false)
    setSalvando(true)
    setErroSalvar(false)
    setSalvo(false)
    // Um salvamento de cada vez: o texto antigo não pode chegar depois do novo.
    fila.current = fila.current.then(() => enviar(valor, versao))
  }

  async function enviar(valor: string, versao: number) {
    if (versao !== versaoSalvar.current) return
    try {
      const r = await api<{ lead: Lead }>('PATCH', `/leads/${lead.id}`, { mensagem: valor })
      esquecerRascunho(lead.id, valor)
      ultimaSalva.current = r.lead.mensagem
      aoAtualizar(r.lead, ['mensagem'])
      if (!vivo.current || versao !== versaoSalvar.current) return
      const aindaSujo = textoRef.current !== valor
      aoMudarSujo(aindaSujo)
      if (!aindaSujo) {
        setSalvo(true)
        if (timerSalvo.current) clearTimeout(timerSalvo.current)
        timerSalvo.current = setTimeout(() => vivo.current && setSalvo(false), 2000)
      }
    } catch {
      if (!marcarFalha(lead.id, valor)) return
      if (!vivo.current) return aoNaoSalvar(lead)
      aoMudarSujo(true)
      setErroSalvar(true)
    } finally {
      if (vivo.current && versao === versaoSalvar.current) setSalvando(false)
    }
  }

  async function copiar() {
    setErroCopia(false)
    try {
      await navigator.clipboard.writeText(texto)
      if (!vivo.current) return
      setCopiada(true)
      if (timerCopia.current) clearTimeout(timerCopia.current)
      timerCopia.current = setTimeout(() => vivo.current && setCopiada(false), 2000)
    } catch {
      if (!vivo.current) return
      setCopiada(false)
      setErroCopia(true)
    }
  }

  if (!escrevendo && erroAnalise?.codigo === 'perfil_incompleto') {
    return (
      <section className="ficha-conversa" aria-label="Mensagem">
        <CompletarPerfil aoPronto={aoEscrever} aoMudarSujo={aoMudarSujo} />
      </section>
    )
  }

  if (escrevendo) {
    return (
      <section className="ficha-conversa" aria-label="Mensagem">
        <div className="balao">
          <div aria-hidden="true" className="balao-linhas">
            <div className="balao-linha w-[92%]" />
            <div className="balao-linha w-[78%]" />
            <div className="balao-linha w-[54%]" />
          </div>
          <p role="status" className="text-sm text-stone-600">
            Lendo o site e escrevendo. Leva até 1 minuto.
          </p>
        </div>
      </section>
    )
  }

  const temMensagem = Boolean(texto.trim() || focado || erroSalvar || ultimaSalva.current.trim())
  const numero = (lead.whatsapp || lead.telefone || '').replace(/\D/g, '')
  const urlInstagram = linkInstagram(lead.instagram)
  const urlSite = linkSite(lead.site)
  const semTelefone = !numero && (
    <p className="mt-3 text-sm text-stone-600">
      O mapa não tem telefone desta empresa.{' '}
      {urlInstagram
        ? 'Dá para copiar a mensagem e mandar pelo Instagram.'
        : urlSite
          ? 'Dá para copiar a mensagem e mandar pelo site.'
          : 'Se você achar o número, use Corrigir dados.'}
    </p>
  )

  if (!temMensagem) {
    return (
      <section className="ficha-conversa" aria-label="Mensagem">
        <div className="balao">
          <p className="text-stone-700">
            Ainda não escrevi a mensagem. Leio o site da empresa e escrevo em seu nome.
          </p>
          {erroAnalise && <p role="alert" className="mt-2 text-sm text-red-700">{erroAnalise.message}</p>}
        </div>
        {semTelefone}
        <div className="balao-acoes">
          <button type="button" onClick={aoEscrever} className="botao-principal">
            {erroAnalise ? 'Tentar de novo' : 'Escrever a mensagem'}
          </button>
        </div>
      </section>
    )
  }

  const textoWhatsApp = texto ? `?text=${encodeURIComponent(texto)}` : ''

  return (
    <section className="ficha-conversa" aria-label="Mensagem">
      <div className="balao">
        <div className="balao-topo">
          <label htmlFor={idCampo} className="balao-rotulo">Mensagem para mandar</label>
          {salvo && <span role="status" className="font-semibold">Salvo</span>}
        </div>
        <textarea
          ref={campoRef}
          id={idCampo}
          rows={3}
          maxLength={2000}
          value={texto}
          onFocus={() => setFocado(true)}
          onChange={(e) => {
            const novo = e.target.value
            textoRef.current = novo
            setTexto(novo)
            if (salvo) setSalvo(false)
            const igualAoSalvo = novo === ultimaSalva.current
            aoMudarSujo(!igualAoSalvo)
            if (igualAoSalvo && erroSalvar) {
              setErroSalvar(false)
              esquecerRascunho(lead.id)
            }
          }}
          onBlur={() => {
            setFocado(false)
            salvarAgora(textoRef.current)
          }}
          className="balao-campo"
        />
        {erroSalvar && (
          <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-red-700">
            <span>Não salvou.</span>
            <button type="button" onClick={() => salvarAgora(textoRef.current)} disabled={salvando} className="alvo-link font-semibold underline">
              Tentar de novo
            </button>
          </div>
        )}
      </div>

      {avisoIa && (
        <div role="status" className="mt-2 flex flex-wrap items-center gap-2 text-sm text-amber-800">
          <span>{avisoIa}</span>
          <button type="button" onClick={aoEscrever} className="alvo-link font-semibold underline">
            Tentar de novo
          </button>
        </div>
      )}
      {erroAnalise && (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-sm text-red-700">
          <span>{erroAnalise.message}</span>
          <button type="button" onClick={aoEscrever} className="alvo-link font-semibold underline">
            Tentar de novo
          </button>
        </div>
      )}

      {semTelefone}

      <div className="balao-acoes">
        {numero ? (
          <>
            <a
              href={`https://wa.me/${numero}${textoWhatsApp}`}
              target="_blank"
              rel="noreferrer"
              onClick={aoAbrirWhatsApp}
              className="botao-conversa"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5Z" />
              </svg>
              Abrir no WhatsApp
            </a>
            <button type="button" onClick={copiar} disabled={!texto} className="botao">
              {copiada ? 'Copiada' : 'Copiar'}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={copiar} disabled={!texto} className="botao-principal">
              {copiada ? 'Copiada' : 'Copiar a mensagem'}
            </button>
            {urlInstagram ? (
              <a href={urlInstagram} target="_blank" rel="noreferrer" className="botao">
                Abrir Instagram
              </a>
            ) : urlSite ? (
              <a href={urlSite} target="_blank" rel="noreferrer" className="botao">
                Abrir site
              </a>
            ) : null}
          </>
        )}
      </div>
      <span role="status" className="sr-only">{copiada ? 'Mensagem copiada.' : ''}</span>
      {erroCopia && <p role="alert" className="mt-2 text-sm text-red-700">Não consegui copiar a mensagem.</p>}
    </section>
  )
}
