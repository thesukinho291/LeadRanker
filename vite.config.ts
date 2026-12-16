import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import devServer from '@hono/vite-dev-server'

// Em desenvolvimento, o Vite serve as telas e repassa /api para o app Hono.
// Na Vercel, quem atende /api é a função em api/index.ts.
export default defineConfig(({ mode }) => {
  // O Vite só entrega às telas as variáveis com prefixo VITE_. A API (que roda no Node)
  // precisa das outras do .env, como a chave do Gemini e a do Supabase: carregamos aqui.
  Object.assign(process.env, { ...loadEnv(mode, process.cwd(), ''), ...process.env })
  return {
    plugins: [
      react(),
      tailwindcss(),
      devServer({ entry: 'server/app.ts', exclude: [/^(?!\/api).*/] }),
    ],
  }
})
