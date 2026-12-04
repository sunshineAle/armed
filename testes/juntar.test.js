import { describe, it, expect, beforeEach } from 'vitest'
import { estado, repetidos, juntarRemedios, corrigirQuantidade } from '../src/nucleo/dados.js'

const rem = (id, tipo, nome, qtd, extra = {}) => ({ id, tipo, nome, forma: 'comprimido', horarios: [], estoque: qtd === null ? null : { tipo: 'contado', qtd }, ...extra })
beforeEach(() => {
  estado.remedios = [rem('a', 'guardado', 'Remédio A', 10), rem('b', 'tratamento', 'remedio  a ', 4), rem('c', 'tratamento', 'Remédio B', 5), rem('d', 'tratamento', 'Remédio B', 7)]
  estado.registros = [{ chave: 'sos:a:1', tipo: 'sos', refId: 'a', estado: 'feito' }]
})

describe('juntar repetidos', () => {
  it('acha o par ignorando acento, maiúscula e espaços; fica o tratamento', () => {
    const p = repetidos()
    expect(p).toHaveLength(1)
    expect(p[0].fica.id).toBe('b'); expect(p[0].sai.id).toBe('a')
  })
  it('dois tratamentos não viram par', () => {
    expect(repetidos().some((x) => x.fica.id === 'c' || x.fica.id === 'd')).toBe(false)
  })
  it('soma as quantidades e passa o histórico', () => {
    juntarRemedios('b', 'a', 'soma')
    expect(estado.remedios.map((r) => r.id)).toEqual(['b', 'c', 'd'])
    expect(estado.remedios[0].estoque.qtd).toBe(14)
    expect(estado.registros[0].refId).toBe('b')
  })
  it('a pessoa escolhe qual quantidade fica', () => {
    juntarRemedios('b', 'a', 'sai')
    expect(estado.remedios[0].estoque.qtd).toBe(10)
  })
})

describe('corrigir quantidade', () => {
  it('troca o número e tira das caixas que vencem antes', () => {
    estado.remedios[0].estoque = { tipo: 'contado', qtd: 10, lotes: [{ v: '2027-01-01', q: 4 }, { v: '2027-09-01', q: null }] }
    corrigirQuantidade('a', 7)
    expect(estado.remedios[0].estoque).toEqual({ tipo: 'contado', qtd: 7, lotes: [{ v: '2027-01-01', q: 1 }, { v: '2027-09-01', q: null }] })
  })
})
