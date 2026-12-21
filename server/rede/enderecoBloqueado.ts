// Endereços que o servidor nunca deve acessar: a própria máquina, redes internas
// e o endereço de metadados da nuvem. Sem isso, alguém poderia cadastrar um "site"
// apontando para dentro da rede e usar o nosso servidor para espiar lá dentro (SSRF).
import { BlockList, isIP } from 'node:net'

const FAIXAS_V4: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24], // uso interno de protocolos
  ['192.0.2.0', 24], // exemplos de documentação
  ['192.168.0.0', 16],
  ['198.18.0.0', 15], // testes de desempenho
  ['198.51.100.0', 24], // exemplos de documentação
  ['203.0.113.0', 24], // exemplos de documentação
  ['224.0.0.0', 4], // envio para vários ao mesmo tempo
  ['240.0.0.0', 4], // reservado, inclui 255.255.255.255
]

const FAIXAS_V6: Array<[string, number]> = [
  ['::', 96], // "::", "::1" e a forma antiga de escrever IPv4 dentro de IPv6
  // Túneis que carregam um IPv4 escondido. Bloquear inteiro também barra alguns
  // endereços públicos, mas nenhum site de empresa depende deles.
  ['::ffff:0:0:0', 96],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['2001::', 32],
  ['2002::', 16],
  ['100::', 64], // descarte
  ['2001:2::', 48], // testes de desempenho
  ['2001:db8::', 32], // exemplos de documentação
  ['3fff::', 20], // exemplos de documentação
  ['fc00::', 7], // redes internas
  ['fe80::', 10], // só dentro do mesmo cabo
  ['fec0::', 10], // redes internas (formato antigo)
  ['ff00::', 8], // envio para vários ao mesmo tempo
]

const bloqueados = new BlockList()
for (const [base, bits] of FAIXAS_V4) bloqueados.addSubnet(base, bits, 'ipv4')
for (const [base, bits] of FAIXAS_V6) bloqueados.addSubnet(base, bits, 'ipv6')

// O BlockList entende todas as formas de escrever o mesmo IPv6 e aplica as regras
// de IPv4 aos endereços "::ffff:...", como ::ffff:7f00:1, que é o 127.0.0.1.
export function enderecoBloqueado(ip: string): boolean {
  const tipo = isIP(ip)
  if (tipo === 0 || ip.includes('%')) return true
  return bloqueados.check(ip, tipo === 6 ? 'ipv6' : 'ipv4')
}
