import './apoio.js'
import { describe, it, expect } from 'vitest'
import { rosetaSemana, diasCuidados } from '../src/nucleo/motor.js'

// Nomes inventados. Semana de 23/11 (segunda) a 29/11/2026 (domingo); hoje = quarta 25/11.
const rem = { id: 'r1', tipo: 'tratamento', nome: 'Ervalina', forma: 'comprimido', dose: 1, inicio: '2026-11-01', repete: { tipo: 'diario' }, horarios: [{ h: '08:00' }, { h: '20:00' }], duracao: { tipo: 'continuo' }, janela: 60 }
const rot = (id, nivel) => ({ id, nome: `Rotina ${id}`, dias: [0, 1, 2, 3, 4, 5, 6], hora: '18:00', nivel })
const feito = (tipo, refId, data, hora) => ({ chave: `${tipo}:${refId}:${data}:${hora}`, tipo, refId, data, hora, estado: 'feito' })
const base = (o) => ({ remedios: [rem], rotinas: [rot('c', 'cobrar'), rot('m', 'marcar'), rot('l', 'lembrar')], registros: [], adiados: {}, prefs: {}, ...o })

describe('Roseta da semana', () => {
  it('cheia com 80% ou mais, meia com algo feito, vazia sem nada', () => {
    // contam 3 por dia: 2 doses + rotina "lembrar e cobrar"
    const registros = [
      feito('rem', 'r1', '2026-11-23', '08:00'), feito('rem', 'r1', '2026-11-23', '20:00'), feito('rot', 'c', '2026-11-23', '18:00'), // 3/3
      feito('rem', 'r1', '2026-11-24', '08:00'), // 1/3
    ]
    const r = rosetaSemana(base({ registros }), '2026-11-25')
    expect(r.map((d) => d.estado)).toEqual(['cheio', 'meio', 'vazio', 'vazio', 'vazio', 'vazio', 'vazio'])
    expect(diasCuidados(r)).toBe(1)
  })
  it('hábito ("só marcar") e "só lembrar" descansam: não contam', () => {
    const registros = [feito('rot', 'm', '2026-11-23', '18:00'), feito('rot', 'l', '2026-11-23', '18:00')]
    const r = rosetaSemana(base({ registros }), '2026-11-25')
    expect(r[0].estado).toBe('vazio')
    expect(r[0].total).toBe(3)
  })
  it('80% exato fecha a folha (4 de 5)', () => {
    const rem3 = { ...rem, horarios: [{ h: '08:00' }, { h: '12:00' }, { h: '16:00' }, { h: '20:00' }] }
    const registros = ['08:00', '12:00', '16:00', '20:00'].map((h) => feito('rem', 'r1', '2026-11-23', h))
    const r = rosetaSemana(base({ remedios: [rem3], registros }), '2026-11-25')
    expect(r[0]).toMatchObject({ estado: 'cheio', feitos: 4, total: 5 })
  })
  it('tracejado só no dia de hoje; dias que ainda não chegaram ficam vazios', () => {
    const r = rosetaSemana(base(), '2026-11-25')
    expect(r.filter((d) => d.hoje).map((d) => d.data)).toEqual(['2026-11-25'])
    expect(r.slice(3).every((d) => d.futuro && d.estado === 'vazio' && !d.hoje)).toBe(true)
  })
})
