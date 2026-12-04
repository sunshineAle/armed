import { describe, it, expect } from 'vitest'
import { validadeInfo, proximaValidade } from '../src/nucleo/motor.js'
import { mexerLotes } from '../src/nucleo/dados.js'

const rem = (lotes) => ({ id: 'x', estoque: { tipo: 'contado', qtd: 20, lotes } })

describe('validade', () => {
  it('vale a caixa que vence primeiro', () => {
    expect(proximaValidade(rem([{ v: '2027-05-01', q: 10 }, { v: '2027-02-01', q: 10 }]))).toBe('2027-02-01')
  })
  it('caixa zerada não conta', () => {
    expect(proximaValidade(rem([{ v: '2027-02-01', q: 0 }, { v: '2027-05-01', q: 10 }]))).toBe('2027-05-01')
  })
  it('avisa dentro do prazo e mostra vencido', () => {
    expect(validadeInfo(rem([{ v: '2027-01-03', q: null }]), '2026-12-04').aviso).toBe(true)
    expect(validadeInfo(rem([{ v: '2027-01-04', q: null }]), '2026-12-04').texto).toBe('Vence em 31 dias')
    expect(validadeInfo(rem([{ v: '2027-01-04', q: null }]), '2026-12-04').aviso).toBe(false)
    const v = validadeInfo(rem([{ v: '2026-12-01', q: null }]), '2026-12-04')
    expect(v.vencido).toBe(true); expect(v.texto).toBe('Vencido em 01/12')
    expect(validadeInfo(rem([]), '2026-12-04')).toBe(null)
  })
  it('sem avisos ligados, só mostra vencido', () => {
    expect(validadeInfo(rem([{ v: '2026-12-10', q: null }]), '2026-12-04', []).aviso).toBe(false)
  })
})

describe('estoque por caixa', () => {
  it('tira da caixa que vence antes e remove a vazia', () => {
    const l = mexerLotes([{ v: '2027-05-01', q: 10 }, { v: '2027-02-01', q: 1 }], -1)
    expect(l).toEqual([{ v: '2027-05-01', q: 10 }])
    expect(mexerLotes(l, -2)).toEqual([{ v: '2027-05-01', q: 8 }])
  })
  it('desfazer devolve para a primeira caixa', () => {
    expect(mexerLotes([{ v: '2027-02-01', q: 3 }], 1)).toEqual([{ v: '2027-02-01', q: 4 }])
  })
  it('caixa "o resto" (sem quantidade) não muda', () => {
    expect(mexerLotes([{ v: '2027-02-01', q: null }], -1)).toEqual([{ v: '2027-02-01', q: null }])
  })
})

describe('lembretes de validade', () => {
  const est = (prefs = {}) => ({ prefs, remedios: [{ id: 'a', nome: 'Remédio A', estoque: { tipo: 'contado', qtd: 5, lotes: [{ v: '2027-01-03', q: null }] } }] })
  it('30 dias antes cai hoje; discreto por padrão', async () => {
    const { lembretesValidade } = await import('../src/nucleo/motor.js')
    const l = lembretesValidade(est(), '2026-12-04', 3)
    expect(l.map((x) => x.data)).toEqual(['2026-12-04'])
    expect(l[0].corpo).toMatch(/^Um remédio vence em 30 dias/)
  })
  it('respeita os avisos escolhidos e o nome na notificação', async () => {
    const { lembretesValidade } = await import('../src/nucleo/motor.js')
    expect(lembretesValidade(est({ avisosValidade: [] }), '2026-12-04', 3)).toEqual([])
    expect(lembretesValidade(est({ nomeNaNotificacao: true }), '2026-12-04', 3)[0].corpo).toMatch(/^Remédio A vence/)
  })
})
