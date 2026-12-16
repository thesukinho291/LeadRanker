import { useState } from 'react'
import { supabase } from '../lib/supabase'

export function Entrar() {
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function entrarComGoogle() {
    setErro('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) setErro('Não consegui abrir o login do Google. Tente de novo.')
  }

  async function verDemonstracao() {
    setErro('')
    setCarregando(true)
    const { error } = await supabase.auth.signInAnonymously()
    setCarregando(false)
    if (error) setErro('Não consegui abrir a demonstração agora. Tente de novo em instantes.')
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg border border-stone-200 bg-white p-8">
        <h1 className="text-xl font-semibold">LeadRanker</h1>
        <p className="mt-1 text-sm text-stone-600">Acha empresas no mapa, dá uma nota e manda os leads para o CRM.</p>

        <button
          onClick={entrarComGoogle}
          className="mt-8 w-full rounded-md bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-700"
        >
          Entrar com Google
        </button>

        <button
          onClick={verDemonstracao}
          disabled={carregando}
          className="mt-3 w-full rounded-md border border-stone-300 px-4 py-2.5 text-sm font-medium hover:bg-stone-100 disabled:opacity-50"
        >
          {carregando ? 'Abrindo…' : 'Ver demonstração'}
        </button>

        {erro && <p className="mt-4 text-sm text-red-700">{erro}</p>}

        <p className="mt-6 text-xs text-stone-500">
          A demonstração usa dados de exemplo e some em 24 horas. O login com Google é só para o dono.
        </p>
      </div>
    </main>
  )
}
