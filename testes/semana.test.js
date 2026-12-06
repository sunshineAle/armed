import './apoio.js'
import { describe, it, expect } from 'vitest'
import { semanaDetalhada, tendenciaRemedios } from '../src/nucleo/motor.js'

// Nomes inventados. Semana de 23/11 (segunda) a 29/11/2026; hoje = quarta 25/11, 10:00.
const rem = { id: 'r1', tipo: 'tratamento', nome: 'Ervalina', forma: 'comprimido', dose: 1, inicio: '2026-11-01', repete: { tipo: 'diario' }, horarios: [{ h: '08:00' }, { h: '20:00' }], duracao: { tipo: 'continuo' }, janela: 60 }
const feito = (data, hora) => ({ chave: `rem:r1:${data}:${hora}`, tipo: 'rem', refId: 'r1', data, hora, estado: 'feito', horaReal: hora })
const base = (registros) => ({ remedios: [rem], rotinas: [], registros, adiados: {}, prefs: {} })

describe('Semana por dentro (toque na Roseta)', () => {
  const registros = [feito('2026-11-23', '08:00'), feito('2026-11-23', '20:00'), feito('2026-11-25', '08:00')]
  it('mostra cada dia com o que tinha, e conta o que ficou sem marcação', () => {
    const s = semanaDetalhada(base(registros), '2026-11-25', 600)
    expect(s).toHaveLength(7)
    expect(s[0].semMarcacao).toBe(0)
    expect(s[1].semMarcacao).toBe(2) // terça: nada marcado
    expect(s[2].hoje).toBe(true)
    expect(s[2].semMarcacao).toBe(0) // 20:00 de hoje ainda vem
    expect(s[3].futuro).toBe(true)
  })
  it('tendência por remédio: doses marcadas das que já passaram', () => {
    const [t] = tendenciaRemedios(base(registros), '2026-11-25', 600)
    expect(t.tomadas).toBe(3)
    expect(t.passaram).toBe(5) // seg 2 + ter 2 + hoje 08:00
    expect(t.porDia.slice(0, 4)).toEqual(['todas', 'nenhuma', 'todas', 'futuro'])
  })
  it('semana passada também abre (navegação para trás)', () => {
    const s = semanaDetalhada(base([]), '2026-11-25', 600, '2026-11-16')
    expect(s.every((d) => !d.futuro)).toBe(true)
    expect(s.reduce((n, d) => n + d.semMarcacao, 0)).toBe(14)
  })
})
