// Entrada única da API na Vercel. Toda chamada para /api/* cai aqui
// (ver rewrites no vercel.json) e o Hono decide qual rota responde.
import { app } from '../server/app.js'

export default app
