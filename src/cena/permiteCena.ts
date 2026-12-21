type Condicoes = {
  reduzir: boolean
  economizar?: boolean
  memoria?: number
  webgl: boolean
  falhou: boolean
}

export function permiteCena({ reduzir, economizar, memoria, webgl, falhou }: Condicoes) {
  return !reduzir && !economizar && (memoria === undefined || memoria > 2) && webgl && !falhou
}
