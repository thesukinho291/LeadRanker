import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { api, ErroApi } from '../lib/api'
import { useSessao } from '../lib/sessao'
import { supabase } from '../lib/supabase'
import '../estilos/conta.css'

type Perfil = {
  nome: string
  oferta: string
  empresa: string
  cidade: string
  exemplosTexto: string
}

const CAMPOS: Array<{ chave: keyof Perfil; rotulo: string; dica: string; grande?: boolean }> = [
  { chave: 'nome', rotulo: 'Seu nome', dica: 'Como você assina.' },
  { chave: 'oferta', rotulo: 'O que você vende?', dica: 'Ex.: sites para comércio local.' },
  { chave: 'empresa', rotulo: 'Nome da sua empresa', dica: 'Opcional.' },
  { chave: 'cidade', rotulo: 'Sua cidade', dica: 'Opcional.' },
  {
    chave: 'exemplosTexto',
    rotulo: 'Exemplos de mensagens suas',
    dica: 'Opcional. Cole uma ou duas mensagens que você já mandou para a IA escrever do seu jeito.',
    grande: true,
  },
]

function limparTrecho(texto: string) {
  return texto.trim().replace(/[.!?]+$/, '').trim()
}

function Trecho({ valor, realcado }: { valor: string; realcado: boolean }) {
  return realcado ? <mark className="realce-previa">{valor}</mark> : <>{valor}</>
}

function PreviaMensagem({ perfil, ativo }: { perfil: Perfil; ativo: keyof Perfil | null }) {
  const nome = limparTrecho(perfil.nome)
  const empresa = limparTrecho(perfil.empresa)
  const oferta = limparTrecho(perfil.oferta)
  const cidade = limparTrecho(perfil.cidade)

  return (
    <section aria-labelledby="titulo-previa" className="min-w-0">
      <h2 id="titulo-previa" className="titulo-parte">Sua mensagem começa assim</h2>
      <div className="balao balao-previa">
        <p>
          {nome && empresa ? (
            <>Oi! Aqui é <Trecho valor={nome} realcado={ativo === 'nome'} />, da <Trecho valor={empresa} realcado={ativo === 'empresa'} />. </>
          ) : nome ? (
            <>Oi! Aqui é <Trecho valor={nome} realcado={ativo === 'nome'} />. </>
          ) : empresa ? (
            <>Oi! Aqui é da <Trecho valor={empresa} realcado={ativo === 'empresa'} />. </>
          ) : (
            <>Oi! </>
          )}
          Vi a Padaria Aurora no mapa.{' '}
          {oferta && cidade ? (
            <>Eu vendo <Trecho valor={oferta} realcado={ativo === 'oferta'} /> aqui em <Trecho valor={cidade} realcado={ativo === 'cidade'} />. </>
          ) : oferta ? (
            <>Eu vendo <Trecho valor={oferta} realcado={ativo === 'oferta'} />. </>
          ) : cidade ? (
            <>Atendo aqui em <Trecho valor={cidade} realcado={ativo === 'cidade'} />. </>
          ) : null}
          Posso te mostrar uma ideia?
        </p>
      </div>
      <p className="text-xs text-stone-500">Exemplo. A IA muda o texto para cada empresa.</p>
    </section>
  )
}

export function MeuPerfil() {
  const sessao = useSessao()
  const local = useLocation()
  const idBase = useId()
  const [salvo, setSalvo] = useState<Perfil | null>(null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [campoAtivo, setCampoAtivo] = useState<keyof Perfil | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [salvoAgora, setSalvoAgora] = useState(false)
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({})
  const [erroGeral, setErroGeral] = useState('')
  const formRef = useRef<HTMLFormElement>(null)

  const mudou = Boolean(
    perfil && salvo && CAMPOS.some(({ chave }) => perfil[chave] !== salvo[chave]),
  )
  const mudouRef = useRef(false)
  mudouRef.current = mudou

  useEffect(() => {
    let vivo = true
    api<{ perfil: Perfil }>('GET', '/perfil')
      .then((r) => {
        if (!vivo) return
        setSalvo(r.perfil)
        setPerfil(r.perfil)
      })
      .catch((e: Error) => {
        if (vivo) setErroGeral(e.message)
      })
    return () => {
      vivo = false
    }
  }, [])

  // Protege contra sair sem salvar por menu, links, botão Voltar, fechar aba ou Sair.
  useEffect(() => {
    const indice = window.history.state?.idx
    let restaurando = false
    const confirmar = () => !mudouRef.current || window.confirm('Descartar as alterações ainda não salvas?')

    function aoVoltar(evento: PopStateEvent) {
      if (restaurando) {
        restaurando = false
        evento.stopImmediatePropagation()
        return
      }
      const destino = evento.state?.idx
      if (!Number.isInteger(indice) || !Number.isInteger(destino) || indice === destino || confirmar()) return
      evento.stopImmediatePropagation()
      restaurando = true
      window.history.go(indice - destino)
    }

    function aoClicar(evento: MouseEvent) {
      const alvo = evento.target instanceof Element && evento.target.closest('a[href]:not([target]), [data-sair]')
      if (!alvo || evento.ctrlKey || evento.metaKey || evento.shiftKey) return
      if (/^(tel|mailto):/.test(alvo.getAttribute('href') ?? '') || confirmar()) return
      evento.preventDefault()
      evento.stopPropagation()
    }

    function aoSair(evento: BeforeUnloadEvent) {
      if (!mudouRef.current) return
      evento.preventDefault()
      evento.returnValue = ''
    }

    window.addEventListener('popstate', aoVoltar, true)
    document.addEventListener('click', aoClicar, true)
    window.addEventListener('beforeunload', aoSair)
    return () => {
      window.removeEventListener('popstate', aoVoltar, true)
      document.removeEventListener('click', aoClicar, true)
      window.removeEventListener('beforeunload', aoSair)
    }
  }, [local.key])

  function atualizarCampo(chave: keyof Perfil, valor: string) {
    setPerfil((atual) => atual && { ...atual, [chave]: valor })
    setSalvoAgora(false)
    setErroGeral('')
    if (errosCampo[chave]) {
      const copia = { ...errosCampo }
      delete copia[chave]
      setErrosCampo(copia)
    }
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    if (!perfil || !mudou || salvando) return
    setSalvando(true)
    setSalvoAgora(false)
    setErrosCampo({})
    setErroGeral('')
    try {
      const r = await api<{ perfil: Perfil }>('PUT', '/perfil', perfil)
      setSalvo(r.perfil)
      // Fica o que a pessoa digitou enquanto salvava.
      setPerfil((atual) => {
        const junto = { ...r.perfil }
        for (const { chave } of CAMPOS) if (atual && atual[chave] !== perfil[chave]) junto[chave] = atual[chave]
        return junto
      })
      setSalvoAgora(true)
    } catch (erro) {
      if (erro instanceof ErroApi) {
        const campos = erro.campos ?? {}
        setErrosCampo(campos)
        const primeiroComErro = CAMPOS.find(({ chave }) => Boolean(campos[chave]))
        if (primeiroComErro) {
          formRef.current?.querySelector<HTMLElement>(`[name="${primeiroComErro.chave}"]`)?.focus()
        } else {
          setErroGeral(erro.message)
        }
      } else {
        setErroGeral('Não consegui salvar seus dados. Tente de novo.')
      }
    } finally {
      setSalvando(false)
    }
  }

  const anonimo = Boolean(sessao?.user.is_anonymous)
  const email = sessao?.user.email ?? ''

  return (
    <div className="tela-conta">
      <header className="cabecalho-conta">
        <h1 className="titulo-tela">Meus dados</h1>
        <p>Uso isto para dar a nota e escrever as mensagens em seu nome.</p>
      </header>

      {perfil ? (
        <div className="grade-perfil">
          <form ref={formRef} onSubmit={salvar} noValidate className="cartao min-w-0 space-y-4">
            {CAMPOS.map((c) => {
              const erro = errosCampo[c.chave]
              const idCampo = `${idBase}-${c.chave}`
              const idAjuda = `${idCampo}-ajuda`
              const propsComuns = {
                id: idCampo,
                name: c.chave,
                value: perfil[c.chave],
                onChange: (e: { target: { value: string } }) => atualizarCampo(c.chave, e.target.value),
                onFocus: () => setCampoAtivo(c.chave),
                onBlur: () => setCampoAtivo((atual) => (atual === c.chave ? null : atual)),
                'aria-invalid': Boolean(erro) || undefined,
                'aria-describedby': idAjuda,
                className: `campo mt-1 w-full ${erro ? 'campo-invalido' : ''}`,
              }
              return (
                <div key={c.chave}>
                  <label htmlFor={idCampo} className="text-sm font-semibold">{c.rotulo}</label>
                  {c.grande ? <textarea rows={4} {...propsComuns} /> : <input {...propsComuns} />}
                  <p
                    id={idAjuda}
                    role={erro ? 'alert' : undefined}
                    className={`mt-1 text-xs ${erro ? 'font-medium text-red-700' : 'text-stone-500'}`}
                  >
                    {erro ?? c.dica}
                  </p>
                </div>
              )
            })}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="submit" disabled={!mudou || salvando} className="botao-principal">
                Salvar meus dados
              </button>
              {salvoAgora && !mudou && (
                <span role="status" className="text-sm font-medium text-stone-700">
                  Dados salvos.
                </span>
              )}
              {erroGeral && (
                <span role="alert" className="text-sm text-red-700">
                  {erroGeral}
                </span>
              )}
            </div>
          </form>

          <PreviaMensagem perfil={perfil} ativo={campoAtivo} />
        </div>
      ) : erroGeral ? (
        <p role="alert" className="text-sm text-red-700">{erroGeral}</p>
      ) : (
        <p role="status" className="text-sm text-concreto">Carregando seus dados…</p>
      )}

      {sessao && (
        <footer className="rodape-conta">
          <p className="text-stone-600">
            {anonimo ? 'Você está na demonstração.' : email ? `Você entrou como ${email}` : 'Você entrou na sua conta.'}
          </p>
          <button type="button" data-sair onClick={() => supabase.auth.signOut()} className="botao">
            Sair
          </button>
        </footer>
      )}
    </div>
  )
}
