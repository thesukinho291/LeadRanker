// Tela CRM de teste: escolher como o "CRM de mentira" responde e ver o que chegou nele.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'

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

const MODOS: Array<[string, string, string]> = [
  ['aceitar', 'Aceitar', 'Responde 200 e guarda o lead.'],
  ['erro_500', 'Erro 500', 'Finge que o CRM quebrou. O LeadRanker tenta de novo sozinho.'],
  ['recusar_422', 'Recusar os dados (422)', 'Diz "telefone sem DDD". Só resolve corrigindo o lead.'],
  ['lento', 'Demorar demais', 'Espera 12 s para responder. O LeadRanker desiste em 10 s e tenta de novo.'],
  ['instavel', 'Instável', 'Metade das vezes dá 500.'],
  ['assinatura_401', 'Recusar a assinatura (401)', 'Como se o segredo estivesse diferente nos dois lados.'],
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
    api<{ modo: string }>('GET', '/crm-teste/modo').then((r) => setModo(r.modo))
    carregar()
  }, [carregar])

  async function trocar(m: string) {
    setErro('')
    try {
      setModo((await api<{ modo: string }>('PUT', '/crm-teste/modo', { modo: m })).modo)
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <div className="max-w-4xl space-y-8">
      <section>
        <h1 className="text-lg font-semibold">CRM de teste</h1>
        <p className="mt-1 text-sm text-stone-600">
          Um CRM de mentira, só para ver o webhook chegando. Escolha como ele responde e mande leads pela tela Leads.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {MODOS.map(([valor, nome, explica]) => (
            <label
              key={valor}
              className={`cursor-pointer rounded-lg border p-3 text-sm ${modo === valor ? 'border-stone-900 bg-white' : 'border-stone-200 bg-white hover:border-stone-400'}`}
            >
              <input type="radio" name="modo" checked={modo === valor} onChange={() => trocar(valor)} className="mr-2" />
              <span className="font-medium">{nome}</span>
              <span className="mt-1 block text-stone-600">{explica}</span>
            </label>
          ))}
        </div>
        {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">O que chegou</h2>
          <button onClick={carregar} className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm hover:bg-stone-100">
            Atualizar
          </button>
        </div>
        {recebidos.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">Nada ainda.</p>
        ) : (
          <table className="mt-3 w-full overflow-hidden rounded-lg border border-stone-200 bg-white text-left text-sm">
            <thead className="bg-stone-100 text-xs text-stone-600">
              <tr>
                <th className="px-3 py-2">Hora</th>
                <th className="px-3 py-2">Evento</th>
                <th className="px-3 py-2">Lead</th>
                <th className="px-3 py-2">Assinatura</th>
                <th className="px-3 py-2">Respondeu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {recebidos.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 text-stone-600">{new Date(r.recebido_em).toLocaleTimeString('pt-BR')}</td>
                  <td className="px-3 py-2">{r.evento ?? '-'}</td>
                  <td className="px-3 py-2">
                    {r.payload?.lead?.nome ?? '-'}
                    {r.repetido && <span className="ml-2 rounded bg-stone-200 px-1.5 text-xs">repetido, ignorado</span>}
                  </td>
                  <td className="px-3 py-2">{r.assinatura_ok ? 'conferiu' : <span className="text-red-700">não conferiu</span>}</td>
                  <td className="px-3 py-2">{r.status_respondido}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-2 text-xs text-stone-500">
          "Repetido, ignorado": chegou de novo com a mesma Idempotency-Key de um que já tinha sido aceito, então não virou lead duplicado.
        </p>
      </section>
    </div>
  )
}
