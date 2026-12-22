import { describe, expect, it } from 'vitest'
import { daConta } from '../../server/db/daConta'

// Cliente falso que grava cada chamada feita no query builder.
function clienteFalso() {
  const chamadas: Array<[string, unknown[]]> = []
  const builder: Record<string, (...a: unknown[]) => unknown> = {}
  for (const m of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'order', 'range']) {
    builder[m] = (...a: unknown[]) => {
      chamadas.push([m, a])
      return builder
    }
  }
  const cliente = { from: (t: string) => { chamadas.push(['from', [t]]); return builder } }
  return { cliente, chamadas }
}

describe('daConta', () => {
  it('select filtra pelo dono', () => {
    const { cliente, chamadas } = clienteFalso()
    daConta('u1', cliente as never).select('leads')
    expect(chamadas).toContainEqual(['eq', ['owner_id', 'u1']])
  })
  it('insert preenche o dono em cada linha', () => {
    const { cliente, chamadas } = clienteFalso()
    daConta('u1', cliente as never).insert('leads', [{ nome: 'A' }])
    expect(chamadas).toContainEqual(['insert', [[{ nome: 'A', owner_id: 'u1' }]]])
  })
  it('insert não deixa gravar em nome de outra conta', () => {
    const { cliente, chamadas } = clienteFalso()
    daConta('u1', cliente as never).insert('leads', [{ nome: 'A', owner_id: 'u2' }])
    expect(chamadas).toContainEqual(['insert', [[{ nome: 'A', owner_id: 'u1' }]]])
  })
  it('update filtra pelo dono e não deixa trocar o dono', () => {
    const { cliente, chamadas } = clienteFalso()
    daConta('u1', cliente as never).update('leads', { etapa: 'contatado', owner_id: 'u2' })
    expect(chamadas).toContainEqual(['update', [{ etapa: 'contatado' }]])
    expect(chamadas).toContainEqual(['eq', ['owner_id', 'u1']])
  })
  it('delete filtra pelo dono', () => {
    const { cliente, chamadas } = clienteFalso()
    daConta('u1', cliente as never).delete('api_chaves')
    expect(chamadas).toContainEqual(['delete', []])
    expect(chamadas).toContainEqual(['eq', ['owner_id', 'u1']])
  })
  it('upsert preenche o dono', () => {
    const { cliente, chamadas } = clienteFalso()
    daConta('u1', cliente as never).upsert('leads', [{ osm_id: 1 }], 'owner_id,osm_type,osm_id')
    expect(chamadas).toContainEqual(['upsert', [[{ osm_id: 1, owner_id: 'u1' }], { onConflict: 'owner_id,osm_type,osm_id' }]])
  })

  it('ignora conflitos sem usar um dono informado nos dados', () => {
    const { cliente, chamadas } = clienteFalso()
    daConta('u1', cliente as never).upsert('envios', [{ id: 'e1', owner_id: 'u2' }], 'id', { ignoreDuplicates: true })
    expect(chamadas).toContainEqual(['upsert', [[{ id: 'e1', owner_id: 'u1' }], { onConflict: 'id', ignoreDuplicates: true }]])
  })
})
