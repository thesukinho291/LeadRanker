// Tela API: chaves para usar a API de fora (Postman, curl) e exemplos prontos.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'

type Chave = { id: string; prefixo: string; criado_em: string; ultimo_uso_em: string | null }

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca')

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
  const [chaves, setChaves] = useState<Chave[]>([])
  const [nova, setNova] = useState('')
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    api<{ chaves: Chave[] }>('GET', '/chaves')
      .then((r) => setChaves(r.chaves))
      .catch((e: Error) => setErro(e.message))
  }, [])
  useEffect(carregar, [carregar])

  async function gerar() {
    setErro('')
    try {
      setNova((await api<{ chave: string }>('POST', '/chaves')).chave)
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function revogar(id: string) {
    await api('DELETE', `/chaves/${id}`).catch((e: Error) => setErro(e.message))
    carregar()
  }

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-lg font-semibold">API</h1>
        <p className="mt-1 text-sm text-stone-600">
          Tudo o que as telas fazem dá para fazer pela API. Use uma chave no cabeçalho <code>Authorization: Bearer lr_...</code>.
        </p>
        <button onClick={gerar} className="mt-4 rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
          Gerar chave
        </button>
        {nova && (
          <div className="mt-3 rounded-md border border-green-200 bg-green-50 p-3 text-sm">
            <p className="font-medium">Copie agora. Ela não aparece de novo.</p>
            <p className="mt-1 break-all font-mono text-xs">{nova}</p>
            <button onClick={() => navigator.clipboard.writeText(nova)} className="mt-2 underline">
              Copiar
            </button>
          </div>
        )}
        {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
        {chaves.length > 0 && (
          <ul className="mt-4 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white text-sm">
            {chaves.map((c) => (
              <li key={c.id} className="flex items-center gap-4 px-4 py-2">
                <code className="flex-1">lr_{c.prefixo}…</code>
                <span className="text-xs text-stone-500">criada {data(c.criado_em)} · último uso {data(c.ultimo_uso_em)}</span>
                <button onClick={() => revogar(c.id)} className="text-xs text-red-700 underline">
                  Revogar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="font-semibold">Exemplos</h2>
        <div className="mt-3 space-y-3">
          {exemplos(window.location.origin).map(([titulo, cmd]) => (
            <div key={titulo}>
              <p className="text-sm">{titulo}</p>
              <pre className="mt-1 overflow-x-auto rounded-md border border-borda bg-[#16181b] p-3 text-xs text-[#f4f5f6]">{cmd}</pre>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-stone-500">Os erros sempre voltam assim: {'{"erro": {"codigo": "...", "mensagem": "..."}}'}.</p>
      </section>
    </div>
  )
}
