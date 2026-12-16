// O Python arredonda a metade para o número par: round(12.5) = 12, round(13.5) = 14.
// O Math.round do JavaScript sempre sobe. Para a nota ficar igual à da versão
// desktop, usamos a regra do Python.
export function arredondarComoPython(x: number): number {
  const piso = Math.floor(x)
  const resto = x - piso
  if (Math.abs(resto - 0.5) < 1e-9) return piso % 2 === 0 ? piso : piso + 1
  return Math.round(x)
}
