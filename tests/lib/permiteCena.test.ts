import { expect, it } from 'vitest'
import { permiteCena } from '../../src/cena/permiteCena'

const normal = { reduzir: false, webgl: true, falhou: false }

it('aceita aparelhos sem estimativa de memoria ou com 4 GB', () => {
  expect(permiteCena(normal)).toBe(true)
  expect(permiteCena({ ...normal, memoria: 4 })).toBe(true)
})

it.each([{ reduzir: true }, { economizar: true }, { memoria: 2 }, { memoria: 0.5 },
  { webgl: false }, { falhou: true }])('usa fotos com %o', condicao => {
  expect(permiteCena({ ...normal, ...condicao })).toBe(false)
})
