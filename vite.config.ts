import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import devServer from '@hono/vite-dev-server'

// Em desenvolvimento, o Vite serve as telas e repassa /api para o app Hono.
// Na Vercel, quem atende /api é a função em api/index.ts.
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    devServer({ entry: 'server/app.ts', exclude: [/^(?!\/api).*/] }),
  ],
})
