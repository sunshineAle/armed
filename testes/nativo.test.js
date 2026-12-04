import './apoio.js'
import { describe, it, expect } from 'vitest'
import { planejar, idDe, textoDoLembrete } from '../src/nucleo/nativo.js'
import { deISO } from '../src/nucleo/tempo.js'

// Nomes inventados: nunca usar nome, dose ou horário real.
const rem = (o) => ({
  id: 'r1', nome: 'Ervalina', forma: 'comprimido', tipo: 'tratamento', dose: 1, inicio: '2026-11-01',
  repete: { tipo: 'diario' }, horarios: [{ h: '08:00' }, { h: '16:00' }, { h: '23:59' }],
  duracao: { tipo: 'continuo' }, janela: 60, ...o,
})
const base = (o = {}) => ({ remedios: [], rotinas: [], registros: [], adiados: {}, prefs: { nomeNaNotificacao: false }, ...o })
const ms = (data, hora) => { const d = deISO(data); const [h, m] = hora.split(':'); d.setHours(+h, +m, 0, 0); return d.getTime() }

describe('capa Android: o que fica agendado', () => {
  it('agenda os horários de hoje que ainda vão chegar e os dos próximos dias', () => {
    const e = base({ remedios: [rem()] })
    const p = planejar(e, '2026-11-29', 9 * 60, ms('2026-11-29', '09:00'))
    const naHora = p.filter((l) => !l.chave.endsWith('#fim')).map((l) => l.chave)
    expect(naHora.slice(0, 2)).toEqual(['2026-11-29:16:00', '2026-11-29:23:59'])
    expect(naHora).toContain('2026-11-30:08:00')
    expect(naHora).toContain('2026-12-01:16:00')
    expect(naHora).not.toContain('2026-11-29:08:00') // já passou
  })

  it('não agenda o que já foi marcado', () => {
    const e = base({ remedios: [rem()], registros: [{ chave: 'rem:r1:2026-11-29:16:00', tipo: 'rem', refId: 'r1', estado: 'feito' }] })
    const p = planejar(e, '2026-11-29', 9 * 60, ms('2026-11-29', '09:00'))
    expect(p.map((l) => l.chave)).not.toContain('2026-11-29:16:00')
  })

  it('reforço "falta pouco" 15 minutos antes de a janela fechar', () => {
    const e = base({ remedios: [rem({ horarios: [{ h: '16:00' }] })] })
    const p = planejar(e, '2026-11-29', 9 * 60, ms('2026-11-29', '09:00'))
    const fim = p.find((l) => l.chave === '2026-11-29:16:00#fim')
    expect(fim.em.getHours() * 60 + fim.em.getMinutes()).toBe(16 * 60 + 45)
    expect(fim.titulo).toContain('falta pouco')
  })

  it('dentro da janela, depois da hora: só o reforço continua agendado', () => {
    const e = base({ remedios: [rem({ horarios: [{ h: '16:00' }] })] })
    const p = planejar(e, '2026-11-29', 16 * 60 + 10, ms('2026-11-29', '16:10'))
    const hoje = p.filter((l) => l.data === '2026-11-29').map((l) => l.chave)
    expect(hoje).toEqual(['2026-11-29:16:00#fim'])
  })

  it('adiado: toca na hora do adiamento', () => {
    const adiadoAte = ms('2026-11-29', '16:10')
    const e = base({ remedios: [rem({ horarios: [{ h: '16:00' }] })], adiados: { '2026-11-29:16:00': adiadoAte } })
    const p = planejar(e, '2026-11-29', 16 * 60 + 1, ms('2026-11-29', '16:01'))
    expect(p.find((l) => l.chave === '2026-11-29:16:00').em.getTime()).toBe(adiadoAte)
  })

  it('rotina "só marcar" não toca; "lembrar" toca', () => {
    const rot = (id, nivel) => ({ id, nome: `Rotina ${id}`, dias: [0, 1, 2, 3, 4, 5, 6], hora: '18:00', nivel })
    const e = base({ rotinas: [rot('a', 'marcar'), rot('b', 'lembrar')] })
    const p = planejar(e, '2026-11-29', 9 * 60, ms('2026-11-29', '09:00')).filter((l) => l.data === '2026-11-29')
    expect(p).toHaveLength(1)
    expect(p[0].corpo).toBe('Rotina b')
  })

  it('discreto: sem o nome do remédio, a não ser que a pessoa peça', () => {
    const itens = [{ tipo: 'rem', titulo: 'Ervalina' }]
    expect(textoDoLembrete('08:00', itens, { nomeNaNotificacao: false })).toEqual({ titulo: '💊 Lembrete 8h', corpo: 'Toque para abrir' })
    expect(textoDoLembrete('08:00', itens, { nomeNaNotificacao: true }).corpo).toBe('Ervalina')
  })

  it('id estável e positivo', () => {
    expect(idDe('2026-11-29:08:00')).toBe(idDe('2026-11-29:08:00'))
    expect(idDe('2026-11-29:08:00')).not.toBe(idDe('2026-11-29:08:00#fim'))
    expect(idDe('x')).toBeGreaterThan(0)
  })
})

describe('atualização pelo app', () => {
  it('escolhe a montagem mais nova e respeita as versões de teste', async () => {
    const { escolherLancamento } = await import('../src/nucleo/nativo.js')
    const apk = [{ name: 'Airmed.apk', browser_download_url: 'https://github.com/sunshineAle/armed/x.apk' }]
    const lista = [
      { tag_name: 'apk-0.9.2-9', prerelease: true, assets: apk },
      { tag_name: 'apk-0.9.1-5', prerelease: false, assets: apk },
      { tag_name: 'apk-0.9.3-12', draft: true, assets: apk },
    ]
    expect(escolherLancamento(lista).codigo).toBe(9)
    expect(escolherLancamento(lista, false).codigo).toBe(5)
    expect(escolherLancamento([])).toBe(null)
  })
})
