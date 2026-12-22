import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './componentes/Layout'
import { api } from './lib/api'
import { primeiroNome } from './lib/busca'
import { useSessao } from './lib/sessao'
import { Buscar } from './paginas/Buscar'
import { Inicio } from './paginas/Inicio'
import { Leads } from './paginas/Leads'
import { Integracao } from './paginas/Integracao'
import { CrmTeste } from './paginas/CrmTeste'
import { Api } from './paginas/Api'
import { MeuPerfil } from './paginas/MeuPerfil'
import { Polos } from './paginas/Polos'

const Apresentacao = lazy(() => import('./paginas/Apresentacao'))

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
  if (!sessao) return (
    <Suspense fallback={<div className="min-h-svh bg-cal" />}>
      <Apresentacao />
    </Suspense>
  )
  if (anonimo && demoPronta !== sessao.user.id) {
    return (
      <div className="preparando">
        <div aria-hidden="true" className="preparando-placas">
          {[61, 92, 78].map((nota) => <span key={nota} className="plaquinha">{nota}</span>)}
        </div>
        <p role="status">Montando a rua de exemplo…</p>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <Layout anonimo={anonimo} email={sessao.user.email ?? ''}>
        <Routes>
          <Route path="/" element={<Inicio anonimo={anonimo} />} />
          <Route path="/buscar" element={<Buscar anonimo={anonimo} nomeDoLogin={primeiroNome(sessao.user.user_metadata)} />} />
          <Route path="/polos" element={<Polos anonimo={anonimo} />} />
          <Route path="/leads" element={<Leads />} />
          <Route path="/integracao" element={<Integracao />} />
          <Route path="/crm-teste" element={<CrmTeste />} />
          {/* Não pode ser /api: esse endereço é do servidor. */}
          <Route path="/chaves" element={<Api />} />
          <Route path="/perfil" element={<MeuPerfil />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
