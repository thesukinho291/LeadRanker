// Mensagem usada quando a IA não está disponível.
// Port de src/message_builder.py (tag v1-desktop).
export type DadosMensagem = {
  nicho: string
  cidade: string
  site: string
  instagram: string
  siteIncerto?: boolean
  siteBasico: boolean
  siteMotivos: string[]
}

function contexto(l: DadosMensagem) {
  const nicho = l.nicho ? l.nicho.toLowerCase() : 'empresas locais'
  const cidade = l.cidade || 'sua região'
  return `sobre empresas de ${nicho} em ${cidade}`
}

function oportunidade(l: DadosMensagem) {
  if (!l.site && !l.instagram) return 'criar uma presença digital mais forte para captar clientes locais'
  if (!l.site) return 'ter uma página simples e profissional para facilitar o contato dos clientes'
  if (!l.siteIncerto && l.siteBasico && l.siteMotivos[0]) {
    const motivo = l.siteMotivos[0].toLowerCase().replace(/\.+$/, '')
    return `melhorar o site atual, principalmente porque ${motivo}`
  }
  if (!l.siteIncerto && l.siteBasico) return 'melhorar o site atual e deixar a presença digital mais clara'
  if (!l.instagram) return 'fortalecer a presença digital e melhorar os canais de contato'
  return 'melhorar a captação de clientes pela presença digital'
}

export function mensagemPadrao(l: DadosMensagem): string {
  return (
    `Boa tarde, tudo bem? Estava pesquisando ${contexto(l)} e percebi uma ` +
    `oportunidade de ${oportunidade(l)}. Trabalho com soluções simples para ` +
    'empresas locais e posso te mostrar uma ideia rápida, sem compromisso.'
  )
}
