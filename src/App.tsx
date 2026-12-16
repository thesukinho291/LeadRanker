import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './componentes/Layout'
import { api } from './lib/api'
import { useSessao } from './lib/sessao'
import { Buscar } from './paginas/Buscar'
import { Entrar } from './paginas/Entrar'
import { Leads } from './paginas/Leads'
import { MeuPerfil } from './paginas/MeuPerfil'

function EmBreve({ nome }: { nome: string }) {
  return (
    <div>
      <h1 className="text-lg font-semibold">{nome}</h1>
      <p className="mt-1 text-sm text-stone-600">Esta tela ainda está sendo feita. A rota da API já funciona pelo Postman.</p>
    </div>
  )
}

export function App() {
  const sessao = useSessao()
  const usuarioId = sessao?.user.id
  const anonimo = Boolean(sessao?.user.is_anonymous)

  // Na demonstração, a conta ganha os dados de exemplo antes de a tela abrir.
  const [demoPronta, setDemoPronta] = useState<string | null>(null)
  useEffect(() => {
    if (!usuarioId || !anonimo) return
    let vivo = true
    api('POST', '/demo/iniciar')
      .catch(() => {})
      .finally(() => vivo && setDemoPronta(usuarioId))
    return () => {
      vivo = false
    }
  }, [usuarioId, anonimo])

  if (sessao === undefined) return null
  if (!sessao) return <Entrar />
  if (anonimo && demoPronta !== sessao.user.id) {
    return <p className="p-8 text-sm text-stone-600">Preparando a demonstração…</p>
  }

  return (
    <BrowserRouter>
      <Layout anonimo={anonimo} email={sessao.user.email ?? ''}>
        <Routes>
          <Route path="/" element={<Navigate to="/leads" replace />} />
          <Route path="/buscar" element={<Buscar />} />
          <Route path="/leads" element={<Leads />} />
          <Route path="/integracao" element={<EmBreve nome="Integração" />} />
          <Route path="/crm-teste" element={<EmBreve nome="CRM de teste" />} />
          <Route path="/api" element={<EmBreve nome="API" />} />
          <Route path="/perfil" element={<MeuPerfil />} />
          <Route path="*" element={<Navigate to="/leads" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
