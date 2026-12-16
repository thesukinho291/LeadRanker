import { useEffect, useState, type FormEvent } from 'react'
import { api, ErroApi } from '../lib/api'
import { supabase } from '../lib/supabase'

type Perfil = { nome: string; empresa: string; oferta: string; cidade: string; exemplosTexto: string }

const campos: Array<{ chave: keyof Perfil; rotulo: string; dica: string; grande?: boolean }> = [
  { chave: 'nome', rotulo: 'Seu nome', dica: 'Como você assina as mensagens.' },
  { chave: 'empresa', rotulo: 'Empresa', dica: 'Pode ficar em branco.' },
  { chave: 'oferta', rotulo: 'O que você oferece', dica: 'Ex.: sites para comércio local.' },
  { chave: 'cidade', rotulo: 'Sua cidade', dica: 'Pode ficar em branco.' },
  { chave: 'exemplosTexto', rotulo: 'Exemplos de mensagens suas', dica: 'Opcional. A IA copia o seu jeito de escrever.', grande: true },
]

export function MeuPerfil() {
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({})
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    api<{ perfil: Perfil }>('GET', '/perfil').then((r) => setPerfil(r.perfil)).catch((e: ErroApi) => setAviso(e.message))
  }, [])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!perfil) return
    setErrosCampo({})
    setAviso('')
    try {
      const r = await api<{ perfil: Perfil }>('PUT', '/perfil', perfil)
      setPerfil(r.perfil)
      setAviso('Perfil salvo.')
    } catch (erro) {
      if (erro instanceof ErroApi) {
        setErrosCampo(erro.campos ?? {})
        setAviso(erro.message)
      }
    }
  }

  async function copiarToken() {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return setAviso('Você não está logado.')
    await navigator.clipboard.writeText(token)
    setAviso('Token copiado. No Postman: Authorization → Bearer Token → cole. Ele vale por 1 hora.')
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-lg font-semibold">Meu perfil</h1>
      <p className="mt-1 text-sm text-stone-600">A IA usa estes dados para escrever as mensagens em seu nome.</p>

      {perfil && (
        <form onSubmit={salvar} className="mt-6 space-y-4">
          {campos.map((c) => (
            <label key={c.chave} className="block">
              <span className="text-sm font-medium">{c.rotulo}</span>
              {c.grande ? (
                <textarea
                  rows={4}
                  value={perfil[c.chave]}
                  onChange={(e) => setPerfil({ ...perfil, [c.chave]: e.target.value })}
                  className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm"
                />
              ) : (
                <input
                  value={perfil[c.chave]}
                  onChange={(e) => setPerfil({ ...perfil, [c.chave]: e.target.value })}
                  className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm"
                />
              )}
              <span className={`mt-1 block text-xs ${errosCampo[c.chave] ? 'text-red-700' : 'text-stone-500'}`}>
                {errosCampo[c.chave] ?? c.dica}
              </span>
            </label>
          ))}
          <button className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">Salvar</button>
        </form>
      )}

      <section className="mt-10 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="text-sm font-semibold">Testar a API no Postman</h2>
        <p className="mt-1 text-sm text-stone-600">
          Copia o token da sua sessão. Com ele, o Postman faz os pedidos como se fosse você.
        </p>
        <button onClick={copiarToken} className="mt-3 rounded-md border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100">
          Copiar token para o Postman
        </button>
      </section>

      {aviso && <p className="mt-4 text-sm text-stone-700">{aviso}</p>}
    </div>
  )
}
