// Teste de verdade da IA com um lead inventado. Rode com:
//   npx tsx --env-file=.env scripts/testar-ia.ts
// Leia a mensagem e veja se soa como uma pessoa escrevendo.
import { analisarComIa } from '../server/ia/gemini'
import { calcularNota } from '../server/nota/calcularNota'

const lead = {
  nome: 'Padaria Exemplo do Centro',
  nicho: 'Padaria',
  cidade: 'Sorocaba',
  telefone: '(15) 3000-0001',
  site: '',
  instagram: '',
  endereco: 'Rua Exemplo, 100 - Centro',
}

const nota = calcularNota({
  telefone: lead.telefone, endereco: lead.endereco, site: '', instagram: '', siteBasico: false,
  siteMotivos: [], rede: false, motivoRede: '', camposPreenchidosOsm: 4,
})

const perfis = [
  { nome: 'Mario', empresa: 'PachBann', oferta: 'sites para negócios locais', cidade: 'Sorocaba', exemplosTexto: '' },
  { nome: 'Ana', empresa: '', oferta: 'fotos de produto para cardápio e redes sociais', cidade: 'Sorocaba', exemplosTexto: '' },
]

for (const perfil of perfis) {
  const r = await analisarComIa({ lead, nota, textoSite: '' }, perfil)
  console.log(`\n=== Perfil: ${perfil.nome} (${perfil.oferta}) ===`)
  console.log(r.ok ? JSON.stringify(r.ia, null, 2) : `Falhou: ${r.motivo}`)
}
