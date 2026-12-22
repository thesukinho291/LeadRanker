// Mensagem usada quando a IA não está disponível ou escreveu algo que não dá para confirmar.
// Só diz o que é certo: quem escreve, o que oferece e onde achou a empresa.
import type { Perfil } from '../ia/instrucao.js'
import { ofertaDigital } from './calcularNota.js'

export type DadosMensagem = {
  nome: string
  site: string
  perfil: Pick<Perfil, 'nome' | 'empresa' | 'oferta'>
}

function oQueFaz(oferta: string) {
  const texto = oferta.trim().split('\n')[0].replace(/[\s.!;,]+$/, '')
  // "Sites" vira "sites" no meio da frase, mas sigla ("TI") continua igual.
  const frase = /^\p{Lu}\p{Ll}/u.test(texto) ? texto[0].toLowerCase() + texto.slice(1) : texto
  return /^(?:faço|fazemos|crio|criamos|vendo|vendemos|ofereço|oferecemos|trabalho|trabalhamos|sou|somos|cuido|cuidamos)\s/.test(frase) ? frase : 'trabalho com ' + frase
}

export function mensagemPadrao({ nome, site, perfil }: DadosMensagem): string {
  const empresa = perfil.empresa.trim() ? `, da ${perfil.empresa.trim()}` : ''
  const achado = `Encontrei ${nome.trim() || 'vocês'} no mapa`
  const semSite = !site.trim() && ofertaDigital(perfil.oferta) ? ', mas não achei o site de vocês' : ''
  return (
    `Oi, tudo bem? Meu nome é ${perfil.nome.trim()}${empresa}, e ${oQueFaz(perfil.oferta)}. ` +
    `${achado}${semSite}. Posso te mostrar como funciona?`
  )
}

// Até 12/2026 a mensagem padrão era outra e podia falar mal do site da empresa sem ter certeza.
export function ehPadraoAntiga(mensagem: string): boolean {
  return mensagem.startsWith('Boa tarde, tudo bem? Estava pesquisando sobre empresas de ')
}
