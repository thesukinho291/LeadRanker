// Regras de contato usadas por todas as fontes: o que é perfil do Instagram e quem aparece primeiro.
import { normalizarTelefone } from '../qualidade/telefone.js'
import type { EmpresaBruta } from './tipos.js'

const CAMINHOS_INSTAGRAM = new Set(['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'direct', 'about', 'legal', 'developer', 'challenge', 'embed'])

export function perfilInstagram(site: string) {
  const perfil = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([\w.]{1,30})\/?(?:[?#].*)?$/i.exec(site)
  return perfil !== null && !/^\.|\.\.|\.$/.test(perfil[1]) && !CAMINHOS_INSTAGRAM.has(perfil[1].toLowerCase())
}

export function prioridadeContato(empresa: EmpresaBruta) {
  if (normalizarTelefone(empresa.telefoneBruto)) return 0
  if (empresa.instagram || empresa.email) return 1
  if (empresa.site) return 2
  return 3
}
