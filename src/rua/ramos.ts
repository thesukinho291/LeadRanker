const familias = {
  pet: /\b(pet|pets|petshop|veterin|banho e tosa|agropecu)/,
  farmacia: /\b(farmac|drogari|drogas|manipulacao)/,
  pao: /\b(padari|panific|pao|paes|confeit|doceri|bolo|bakery)/,
  beleza: /\b(salao|beleza|barbear|barber|cabeleir|esmalter|manicure|estetic|unhas|sobrancelh|spa\b)/,
  treino: /\b(academi|musculac|pilates|crossfit|fitness|treino|yoga|ginastica)/,
  carro: /\b(auto|oficin|mecanic|funilar|pneu|borrachar|lava[ -]?rapido|veicul|moto|carro|lanternag|concessionari)/,
  saude: /\b(saude|medic|clinic|hospital|dent|odont|fisioter|psicolog|laboratorio|otica|nutricion)/,
  roupa: /\b(roup|moda|vestuari|boutique|calcado|sapat|confecc|lingerie|brecho)/,
  flor: /\b(flor|jardin|paisag|plantas|viveiro)/,
  papel: /\b(papelari|livrari|grafic|copiador|material escolar|impressao)/,
  mercado: /\b(mercad|supermerc|minimerc|horti|acougue|merceari|emporio|armazem|quitanda|frutaria|atacada)/,
  comida: /\b(restaur|lanch|pizz|bar\b|bares\b|boteco|cafe|hamburg|sushi|sorvet|acai|churrasc|marmit|comida|pastel|bistro|esfiha|adega)/,
}

export function ramoDaRua(texto: string) {
  const limpo = texto.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  for (const ramo of Object.keys(familias) as (keyof typeof familias)[]) {
    if (familias[ramo].test(limpo)) return ramo
  }
  return 'geral' as const
}

export type Familia = ReturnType<typeof ramoDaRua>
