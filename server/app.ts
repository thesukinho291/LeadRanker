import { Hono } from 'hono'
import { responderErro } from './http/erro.js'
import type { Ambiente } from './tipos.js'

import { rotasSaude } from './rotas/saude.js'
import { rotasLeads } from './rotas/leads.js'
import { rotasBuscas } from './rotas/buscas.js'
import { rotasPerfil } from './rotas/perfil.js'
import { rotasPolos } from './rotas/polos.js'
import { rotasDemo } from './rotas/demo.js'
import { rotasChaves } from './rotas/chaves.js'
import { rotasEnvios } from './rotas/envios.js'
import { rotasIntegracao } from './rotas/integracao.js'
import { rotasCrmTeste } from './rotas/crmTeste.js'
import { rotasInterno } from './rotas/interno.js'

export const app = new Hono<Ambiente>().basePath('/api')

app.route('/saude', rotasSaude)
app.route('/leads', rotasLeads)
app.route('/buscas', rotasBuscas)
app.route('/perfil', rotasPerfil)
app.route('/polos', rotasPolos)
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
