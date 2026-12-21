// Port de filtros_osm_por_nicho (tag v1-desktop): traduz o nicho digitado
// para as etiquetas que o OpenStreetMap usa.
// Cada palavra leva só às etiquetas do próprio nicho: "padaria" não pode trazer supermercado.
import { normalizarTexto } from './texto.js'

const COMIDA_PRONTA = '["amenity"~"^(restaurant|fast_food)$"]'
const MERCADOS = '["shop"~"^(supermarket|convenience|greengrocer)$"]'
const LOJA = '["shop"]'

const MAPAS: Array<[string[], string]> = [
  [['restaurante'], '["amenity"="restaurant"]'],
  [['lanchonete', 'lanche', 'hamburguer', 'hamburgueria'], '["amenity"="fast_food"]'],
  [['pizza', 'pizzaria'], `${COMIDA_PRONTA}["cuisine"~"pizza"]`],
  [['pizza', 'pizzaria'], `${COMIDA_PRONTA}["name"~"pizz",i]`],
  [['cafe', 'cafeteria'], '["amenity"="cafe"]'],
  [['bar', 'boteco', 'pub'], '["amenity"~"^(bar|pub)$"]'],
  [['padaria', 'panificadora'], '["shop"~"^(bakery|pastry)$"]'],
  // Muita padaria está marcada no mapa como café: entra só se o nome disser que é padaria.
  [['padaria', 'panificadora'], '["amenity"="cafe"]["name"~"padaria|panificadora|panificação",i]'],
  [['confeitaria', 'doceria'], '["shop"~"^(pastry|confectionery)$"]'],
  [['mercado', 'supermercado', 'minimercado', 'mercearia', 'hortifruti'], MERCADOS],
  [['acougue'], '["shop"="butcher"]'],
  [['clinica', 'saude'], '["amenity"="clinic"]'],
  [['clinica', 'saude'], '["healthcare"="clinic"]'],
  [['medico', 'consultorio', 'saude'], '["amenity"="doctors"]'],
  [['medico', 'consultorio', 'saude'], '["healthcare"="doctor"]'],
  [['dentista', 'odontologia', 'odontologica', 'saude'], '["amenity"="dentist"]'],
  [['dentista', 'odontologia', 'odontologica', 'saude'], '["healthcare"="dentist"]'],
  [['fisioterapia', 'fisioterapeuta', 'saude'], '["healthcare"="physiotherapist"]'],
  [['estetica', 'beleza'], '["shop"~"^(beauty|cosmetics)$"]'],
  [['salao'], '["shop"~"^(hairdresser|beauty)$"]'],
  [['barbearia', 'cabeleireiro', 'cabeleireira'], '["shop"="hairdresser"]'],
  [['academia', 'fitness', 'musculacao', 'crossfit'], '["leisure"="fitness_centre"]'],
  [['pet', 'petshop'], '["shop"="pet"]'],
  [['veterinario', 'veterinaria'], '["amenity"="veterinary"]'],
  [['farmacia', 'drogaria'], '["amenity"="pharmacy"]'],
  [['farmacia', 'drogaria'], '["shop"="chemist"]'],
  [['hotel'], '["tourism"="hotel"]'],
  [['pousada'], '["tourism"="guest_house"]'],
  [['hostel', 'albergue'], '["tourism"="hostel"]'],
  [['escola', 'colegio'], '["amenity"="school"]'],
  [['curso', 'idiomas', 'faculdade'], '["amenity"~"^(college|language_school|driving_school)$"]'],
  [['oficina', 'mecanica', 'mecanico'], '["shop"~"^(car_repair|tyres)$"]'],
  [['borracharia'], '["shop"="tyres"]'],
  [['floricultura'], '["shop"="florist"]'],
  [['papelaria'], '["shop"="stationery"]'],
  [['roupa', 'moda', 'boutique'], '["shop"~"^(clothes|boutique)$"]'],
  [['otica'], '["shop"="optician"]'],
  [['imobiliaria'], '["office"="estate_agent"]'],
  [['advogado', 'advocacia'], '["office"="lawyer"]'],
  [['contabilidade', 'contador'], '["office"="accountant"]'],
  [['loja', 'comercio'], LOJA],
]

function escaparRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\"]/g, '\\$&')
}

// Compara palavra por palavra (aceitando plural), para "barbearia" não virar "bar".
function temPalavra(palavras: string[], chave: string) {
  return palavras.some((p) => p === chave || p === `${chave}s` || p === `${chave}es`)
}

export function filtrosPorNicho(nicho: string): string[] {
  const palavras = normalizarTexto(nicho).split(/[^a-z0-9]+/).filter(Boolean)
  const filtros = MAPAS.filter(([chaves]) => chaves.some((c) => temPalavra(palavras, c))).map(([, f]) => f)
  if (filtros.length === 0) filtros.push(`["name"~"${escaparRegex(nicho.trim())}",i]`)
  const especificos = filtros.filter((f) => f !== LOJA)
  return [...new Set(especificos.length ? especificos : filtros)]
}

// Supermercado e atacadista quase nunca são bons leads, e às vezes aparecem marcados como
// padaria (a padaria de dentro do mercado). Reconhece pelas etiquetas ou pelo nome.
const TIPOS_SUPERMERCADO = new Set(['supermarket', 'hypermarket', 'wholesale', 'department_store'])
const NOMES_SUPERMERCADO = ['supermercado', 'hipermercado', 'atacad', 'assai', 'pao de acucar', 'carrefour']

export function pareceSupermercado(tags: Record<string, string>): boolean {
  if (TIPOS_SUPERMERCADO.has(tags.shop ?? '')) return true
  const textos = [tags.name, tags.brand, tags.operator].map((t) => normalizarTexto(t ?? ''))
  return textos.some((t) => NOMES_SUPERMERCADO.some((n) => t.includes(n)))
}

// O nicho aceita supermercado quando é o próprio mercado, quando é "loja" em geral
// ou quando a busca é pelo nome (a pessoa pode estar procurando um mercado pelo nome).
export function nichoAceitaSupermercado(nicho: string): boolean {
  return filtrosPorNicho(nicho).some((f) => f === MERCADOS || f === LOJA || f.startsWith('["name"'))
}
