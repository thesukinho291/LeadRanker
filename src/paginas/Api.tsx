// Tela API: chaves de acesso externo, token de sessão para o Postman e exemplos prontos.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useConfirmacao } from '../componentes/Confirmacao'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import '../estilos/conta.css'

type Chave = { id: string; prefixo: string; criado_em: string; ultimo_uso_em: string | null }

const formatarData = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function exemplos(base: string) {
  const auth = '-H "Authorization: Bearer lr_SUA_CHAVE"'
  return [
    ['Listar os leads quentes', `curl "${base}/api/leads?classificacao=quente" ${auth}`],
    ['Ver um lead', `curl ${base}/api/leads/ID_DO_LEAD ${auth}`],
    ['Buscar empresas', `curl -X POST ${base}/api/buscas ${auth} -H "Content-Type: application/json" -d '{"cidade":"Sorocaba","nicho":"padaria","quantidade":10}'`],
    ['Mudar a etapa', `curl -X PATCH ${base}/api/leads/ID_DO_LEAD ${auth} -H "Content-Type: application/json" -d '{"etapa":"contatado"}'`],
    ['Enviar para o CRM', `curl -X POST ${base}/api/leads/enviar ${auth} -H "Content-Type: application/json" -d '{"lead_ids":["ID_DO_LEAD"]}'`],
    ['Ver os envios com erro', `curl "${base}/api/envios?status=erro_definitivo" ${auth}`],
    ['Reenviar', `curl -X POST ${base}/api/envios/ID_DO_ENVIO/reenviar ${auth}`],
  ]
}

export function Api() {
  const { confirmar, janela } = useConfirmacao()
  const [chaves, setChaves] = useState<Chave[]>([])
  const [nova, setNova] = useState('')
  const [gerando, setGerando] = useState(false)
  const [copiouChave, setCopiouChave] = useState(false)
  const [copiouToken, setCopiouToken] = useState(false)
  const [erro, setErro] = useState('')
  const timerChave = useRef<ReturnType<typeof setTimeout> | null>(null)
  const timerToken = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timerChave.current) clearTimeout(timerChave.current)
    if (timerToken.current) clearTimeout(timerToken.current)
  }, [])

  const carregar = useCallback(() => {
    api<{ chaves: Chave[] }>('GET', '/chaves')
      .then((r) => setChaves(r.chaves))
      .catch((e: Error) => setErro(e.message))
  }, [])

  useEffect(carregar, [carregar])

  async function gerar() {
    setGerando(true)
    setErro('')
    setCopiouChave(false)
    try {
      setNova((await api<{ chave: string }>('POST', '/chaves')).chave)
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setGerando(false)
    }
  }

  async function copiarChaveNova() {
    try {
      await navigator.clipboard.writeText(nova)
      setCopiouChave(true)
      if (timerChave.current) clearTimeout(timerChave.current)
      timerChave.current = setTimeout(() => setCopiouChave(false), 2000)
    } catch {
      setErro('Não consegui copiar a chave.')
    }
  }

  async function copiarToken() {
    setErro('')
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) {
      setErro('Você não está conectado.')
      return
    }
    try {
      await navigator.clipboard.writeText(token)
      setCopiouToken(true)
      if (timerToken.current) clearTimeout(timerToken.current)
      timerToken.current = setTimeout(() => setCopiouToken(false), 2000)
    } catch {
      setErro('Não consegui copiar o token.')
    }
  }

  async function revogar(chave: Chave) {
    const sim = await confirmar({
      titulo: 'Revogar esta chave?',
      texto: `A chave lr_${chave.prefixo}… para de funcionar na hora em qualquer lugar onde estiver configurada.`,
      acao: 'Revogar chave',
      manter: 'Manter chave',
    })
    if (!sim) return
    setErro('')
    await api('DELETE', `/chaves/${chave.id}`).catch((e: Error) => setErro(e.message))
    carregar()
  }

  return (
    <div className="tela-conta">
      <header className="cabecalho-conta">
        <h1 className="titulo-tela">API</h1>
        <p>
          Tudo o que as telas fazem dá para fazer pela API. Use uma chave no cabeçalho{' '}
          <code className="font-mono text-xs">Authorization: Bearer lr_...</code>.
        </p>
      </header>

      <section aria-labelledby="titulo-chaves" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="titulo-chaves" className="titulo-parte">Suas chaves</h2>
          <button type="button" onClick={gerar} disabled={gerando} className="botao-principal">
            Gerar chave
          </button>
        </div>

        {nova && (
          <div role="status" className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm">
            <p className="font-semibold">Copie agora. Ela não aparece de novo.</p>
            <p className="mt-1 break-all font-mono text-xs">{nova}</p>
            <button type="button" aria-live="polite" onClick={copiarChaveNova} className="botao mt-3">
              {copiouChave ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        )}

        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}

        {chaves.length > 0 && (
          <ul className="cartao-lista divide-y divide-borda text-sm">
            {chaves.map((c) => (
              <li
                key={c.id}
                className="grid items-center gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              >
                <code className="break-all font-mono font-medium">lr_{c.prefixo}…</code>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-stone-500">
                  <span>Criada em {formatarData(c.criado_em)}</span>
                  <span>Último uso: {c.ultimo_uso_em ? formatarData(c.ultimo_uso_em) : 'nunca'}</span>
                </div>
                <div className="justify-self-start sm:justify-self-end">
                  <button type="button" onClick={() => revogar(c)} className="botao-perigo">
                    Revogar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-postman" className="cartao min-w-0 space-y-2 text-sm">
        <h2 id="titulo-postman" className="titulo-parte">Testar a API no Postman</h2>
        <p className="text-stone-600">
          Copie o token da sua sessão atual para o Postman fazer os pedidos como se fosse você. Ele vale por 1 hora. No Postman, abra a aba Authorization, escolha Bearer Token e cole o valor.
        </p>
        <div className="pt-1">
          <button type="button" aria-live="polite" onClick={copiarToken} className="botao">
            {copiouToken ? 'Copiado' : 'Copiar token para o Postman'}
          </button>
        </div>
      </section>

      <section aria-labelledby="titulo-exemplos" className="min-w-0 space-y-3">
        <h2 id="titulo-exemplos" className="titulo-parte">Exemplos</h2>
        <div className="space-y-3">
          {exemplos(window.location.origin).map(([titulo, cmd]) => (
            <div key={titulo} className="min-w-0">
              <p className="text-sm font-medium">{titulo}</p>
              <pre className="codigo-bloco mt-1">{cmd}</pre>
            </div>
          ))}
        </div>
        <p className="text-xs text-stone-500">
          Os erros sempre voltam assim: <code className="font-mono">{'{"erro": {"codigo": "...", "mensagem": "..."}}'}</code>.
        </p>
      </section>

      {janela}
    </div>
  )
}
