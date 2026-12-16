// Transforma o telefone do jeito que vier ("(15) 3232-1010; (15) 99876-5432")
// no formato +55DDNNNNNNNN. Pega o primeiro número válido. Sem DDD, devolve null:
// melhor não ter o número do que inventar um DDD.
export function normalizarTelefone(bruto: string): string | null {
  if (!bruto) return null
  for (const parte of bruto.split(/[;/,]|\bou\b/)) {
    let d = parte.replace(/\D/g, '')
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2)
    if ((d.length === 11 || d.length === 12) && d.startsWith('0')) d = d.slice(1)
    const ddd = Number(d.slice(0, 2))
    const fixo = d.length === 10 && /[2-5]/.test(d[2])
    const celular = d.length === 11 && d[2] === '9'
    if (ddd >= 11 && ddd <= 99 && (fixo || celular)) return `+55${d}`
  }
  return null
}
