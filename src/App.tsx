import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './componentes/Layout'
import { useSessao } from './lib/sessao'
import { Entrar } from './paginas/Entrar'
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
  if (sessao === undefined) return null
  if (!sessao) return <Entrar />

  const anonimo = Boolean(sessao.user.is_anonymous)
  return (
    <BrowserRouter>
      <Layout anonimo={anonimo} email={sessao.user.email ?? ''}>
        <Routes>
          <Route path="/" element={<Navigate to="/perfil" replace />} />
          <Route path="/buscar" element={<EmBreve nome="Buscar" />} />
          <Route path="/leads" element={<EmBreve nome="Leads" />} />
          <Route path="/integracao" element={<EmBreve nome="Integração" />} />
          <Route path="/crm-teste" element={<EmBreve nome="CRM de teste" />} />
          <Route path="/api" element={<EmBreve nome="API" />} />
          <Route path="/perfil" element={<MeuPerfil />} />
          <Route path="*" element={<Navigate to="/perfil" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
