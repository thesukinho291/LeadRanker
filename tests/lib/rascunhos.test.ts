import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  esperarRascunho,
  esquecerRascunho,
  lerRascunho,
  observarRascunhos,
  salvarRascunho,
  temRascunho,
} from '../../src/lib/rascunhos'

/** Servidor de mentira: cada envio só termina quando o teste manda. */
function servidor() {
  const envios: Array<{ texto: string; responder: () => Promise<void>; cair: () => Promise<void> }> = []
  const respirar = () => new Promise<void>((r) => setTimeout(r))
  const enviar = (texto: string) =>
    new Promise<void>((aceitar, recusar) => {
      envios.push({
        texto,
        responder: () => (aceitar(), respirar()),
        cair: () => (recusar(new Error('caiu')), respirar()),
      })
    })
  return { envios, enviar, respirar }
}

// Empresas novas a cada teste: um envio sem resposta segura a fila da empresa.
let n = 0
let a = ''
let b = ''
beforeEach(() => {
  for (const id of [a, b]) esquecerRascunho(id)
  a = `a${++n}`
  b = `b${n}`
})

describe('rascunhos de mensagem', () => {
  it('guarda enquanto o texto está indo, e some quando o servidor confirma', async () => {
    const s = servidor()
    const fim = salvarRascunho(a, 'oi', s.enviar)
    await s.respirar()
    expect(lerRascunho(a)).toEqual({ texto: 'oi', falhou: false })
    expect(temRascunho()).toBe(true)
    await s.envios[0]!.responder()
    expect(await fim).toBe('salvou')
    expect(lerRascunho(a)).toBeUndefined()
    expect(temRascunho()).toBe(false)
  })

  it('falhou: o texto continua guardado, com a marca', async () => {
    const s = servidor()
    const fim = salvarRascunho(a, 'oi', s.enviar)
    await s.respirar()
    await s.envios[0]!.cair()
    expect(await fim).toBe('falhou')
    expect(lerRascunho(a)).toEqual({ texto: 'oi', falhou: true })
  })

  it('um texto de cada vez por empresa: o novo só vai depois da resposta do antigo', async () => {
    const s = servidor()
    const primeiro = salvarRascunho(a, 'um', s.enviar)
    await s.respirar()
    const segundo = salvarRascunho(a, 'dois', s.enviar)
    await s.respirar()
    expect(s.envios.map((e) => e.texto)).toEqual(['um'])
    await s.envios[0]!.responder()
    expect(await primeiro).toBe('passou')
    expect(lerRascunho(a)?.texto).toBe('dois')
    expect(s.envios.map((e) => e.texto)).toEqual(['um', 'dois'])
    await s.envios[1]!.responder()
    expect(await segundo).toBe('salvou')
    expect(temRascunho()).toBe(false)
  })

  it('pula os textos que ficaram velhos na fila e manda só o último', async () => {
    const s = servidor()
    void salvarRascunho(a, 'um', s.enviar)
    await s.respirar()
    const pulado = salvarRascunho(a, 'dois', s.enviar)
    const ultimo = salvarRascunho(a, 'três', s.enviar)
    await s.envios[0]!.responder()
    expect(await pulado).toBe('passou')
    expect(s.envios.map((e) => e.texto)).toEqual(['um', 'três'])
    await s.envios[1]!.responder()
    expect(await ultimo).toBe('salvou')
  })

  it('a falha de um texto antigo não marca o mais novo', async () => {
    const s = servidor()
    const antigo = salvarRascunho(a, 'um', s.enviar)
    await s.respirar()
    void salvarRascunho(a, 'dois', s.enviar)
    await s.envios[0]!.cair()
    expect(await antigo).toBe('passou')
    expect(lerRascunho(a)).toEqual({ texto: 'dois', falhou: false })
  })

  it('uma empresa não espera a outra nem mistura o texto', async () => {
    const s = servidor()
    void salvarRascunho(a, 'oi padaria', s.enviar)
    void salvarRascunho(b, 'oi oficina', s.enviar)
    await s.respirar()
    expect(s.envios.map((e) => e.texto)).toEqual(['oi padaria', 'oi oficina'])
    await s.envios[1]!.cair()
    expect(lerRascunho(a)).toEqual({ texto: 'oi padaria', falhou: false })
    expect(lerRascunho(b)).toEqual({ texto: 'oi oficina', falhou: true })
  })

  it('avisa quem está olhando a cada mudança, até parar de olhar', async () => {
    const s = servidor()
    const olhar = vi.fn()
    const parar = observarRascunhos(olhar)
    void salvarRascunho(a, 'oi', s.enviar)
    expect(olhar).toHaveBeenCalledTimes(1)
    await s.respirar()
    await s.envios[0]!.cair()
    expect(olhar).toHaveBeenCalledTimes(2)
    parar()
    esquecerRascunho(a)
    expect(olhar).toHaveBeenCalledTimes(2)
  })

  it('dá para esperar o que ainda está indo, mesmo que falhe', async () => {
    const s = servidor()
    let livre = false
    void salvarRascunho(a, 'oi', s.enviar)
    await s.respirar()
    void esperarRascunho(a).then(() => (livre = true))
    await s.respirar()
    expect(livre).toBe(false)
    await s.envios[0]!.cair()
    expect(livre).toBe(true)
    await esperarRascunho('empresa sem nada indo')
  })
})
