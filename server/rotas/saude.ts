// A rota mais simples da API: serve para saber se o servidor está de pé.
// Não pede login. Bom primeiro teste no Postman.
import { Hono } from 'hono'
import type { Ambiente } from '../tipos.js'

export const rotasSaude = new Hono<Ambiente>()

rotasSaude.get('/', (c) => c.json({ ok: true, versao: '2.0.0', hora: new Date().toISOString() }))
