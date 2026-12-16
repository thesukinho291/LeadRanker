// Monta a instrução de sistema do Gemini a partir de prompts/voz.md
// e do perfil de quem vai mandar as mensagens.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export type Perfil = { nome: string; empresa: string; oferta: string; cidade: string; exemplosTexto: string }

let modelo: string | null = null

function lerModelo() {
  if (modelo === null) {
    const arquivo = readFileSync(join(process.cwd(), 'prompts', 'voz.md'), 'utf8')
    // A parte antes do primeiro "---" é explicação para quem programa, não vai para a IA.
    const corte = arquivo.indexOf('\n---\n')
    modelo = corte >= 0 ? arquivo.slice(corte + 5) : arquivo
  }
  return modelo
}

const vazioVira = (v: string) => (v.trim() ? v.trim() : 'não informado')

export function montarInstrucao(p: Perfil): string {
  return lerModelo()
    .replaceAll('{remetente_nome}', vazioVira(p.nome))
    .replaceAll('{remetente_empresa}', vazioVira(p.empresa))
    .replaceAll('{remetente_oferta}', vazioVira(p.oferta))
    .replaceAll('{remetente_cidade}', vazioVira(p.cidade))
    .replaceAll('{remetente_exemplos}', vazioVira(p.exemplosTexto))
}
