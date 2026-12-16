// Endereços que o servidor nunca deve acessar: a própria máquina, redes internas
// e o endereço de metadados da nuvem. Sem isso, alguém poderia cadastrar um "site"
// apontando para dentro da rede e usar o nosso servidor para espiar lá dentro (SSRF).
import { isIP } from 'node:net'

const FAIXAS_V4: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
]

function v4ParaNumero(ip: string) {
  return ip.split('.').reduce((n, parte) => (n << 8) + Number(parte), 0) >>> 0
}

function v4Bloqueado(ip: string) {
  const n = v4ParaNumero(ip)
  return FAIXAS_V4.some(([base, bits]) => {
    const mascara = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0
    return (n & mascara) === (v4ParaNumero(base) & mascara)
  })
}

export function enderecoBloqueado(ip: string): boolean {
  const tipo = isIP(ip)
  if (tipo === 4) return v4Bloqueado(ip)
  if (tipo !== 6) return true
  const v6 = ip.toLowerCase()
  const mapeado = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapeado) return v4Bloqueado(mapeado[1])
  if (v6 === '::' || v6 === '::1') return true
  if (/^f[cd]/.test(v6)) return true
  if (/^fe[89ab]/.test(v6)) return true
  return false
}
