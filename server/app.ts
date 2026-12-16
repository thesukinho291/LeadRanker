import { Hono } from 'hono'
import { responderErro } from './http/erro'
import type { Ambiente } from './tipos'

import { rotasSaude } from './rotas/saude'
import { rotasLeads } from './rotas/leads'
import { rotasBuscas } from './rotas/buscas'
import { rotasPerfil } from './rotas/perfil'
import { rotasDemo } from './rotas/demo'
import { rotasChaves } from './rotas/chaves'
import { rotasEnvios } from './rotas/envios'
import { rotasIntegracao } from './rotas/integracao'
import { rotasCrmTeste } from './rotas/crmTeste'
import { rotasInterno } from './rotas/interno'

export const app = new Hono<Ambiente>().basePath('/api')

app.route('/saude', rotasSaude)
app.route('/leads', rotasLeads)
app.route('/buscas', rotasBuscas)
app.route('/perfil', rotasPerfil)
app.route('/demo', rotasDemo)
app.route('/chaves', rotasChaves)
app.route('/envios', rotasEnvios)
app.route('/integracao', rotasIntegracao)
app.route('/crm-teste', rotasCrmTeste)
app.route('/interno', rotasInterno)

app.notFound((c) => responderErro(c, 404, 'rota_nao_encontrada', 'Essa rota não existe.'))

app.onError((erro, c) => {
  console.error(erro)
  return responderErro(c, 500, 'erro_interno', 'Algo deu errado do nosso lado. Tente de novo.')
})

export default app
