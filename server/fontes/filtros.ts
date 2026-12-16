// Port de filtros_osm_por_nicho (tag v1-desktop): traduz o nicho digitado
// para as etiquetas que o OpenStreetMap usa.
import { normalizarTexto } from './texto.js'

const MAPAS: Array<[string[], string]> = [
  [['restaurante', 'lanchonete', 'pizza', 'hamburguer', 'cafe'], '["amenity"~"restaurant|fast_food|cafe|bar|pub"]'],
  [['clinica', 'medico', 'dentista', 'saude'], '["healthcare"~"clinic|doctor|dentist|physiotherapist"]'],
  [['clinica', 'medico', 'dentista', 'saude'], '["amenity"~"clinic|doctors|dentist"]'],
  [['estetica', 'beleza', 'salao', 'barbearia'], '["shop"~"beauty|hairdresser|cosmetics"]'],
  [['academia', 'fitness', 'musculacao'], '["leisure"="fitness_centre"]'],
  [['pet', 'veterinario', 'veterinaria'], '["shop"="pet"]'],
  [['pet', 'veterinario', 'veterinaria'], '["amenity"="veterinary"]'],
  [['mercado', 'supermercado', 'padaria', 'acougue'], '["shop"~"supermarket|convenience|bakery|butcher"]'],
  [['farmacia', 'drogaria'], '["amenity"="pharmacy"]'],
  [['farmacia', 'drogaria'], '["shop"="chemist"]'],
  [['hotel', 'pousada'], '["tourism"~"hotel|guest_house|hostel"]'],
  [['escola', 'curso'], '["amenity"~"school|college|language_school"]'],
  [['loja', 'comercio'], '["shop"]'],
]

function escaparRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\"]/g, '\\$&')
}

export function filtrosPorNicho(nicho: string): string[] {
  const texto = normalizarTexto(nicho)
  const filtros = MAPAS.filter(([palavras]) => palavras.some((p) => texto.includes(p))).map(([, f]) => f)
  if (filtros.length === 0) filtros.push(`["name"~"${escaparRegex(nicho.trim())}",i]`)
  return [...new Set(filtros)]
}
