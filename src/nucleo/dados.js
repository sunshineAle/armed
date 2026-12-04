// Os dados ficam só neste aparelho (armazenamento do navegador). Nada vai para servidor.
import { reactive, watch, computed } from 'vue'
import { dataISO, minDe, horaDe } from './tempo.js'
import { CATEGORIAS_PADRAO, normalizarNome, concTexto } from './formas.js'

const CHAVE = 'airmed-teste:v1'

const vazio = () => ({
  versao: 1, iniciado: false, demo: false,
  remedios: [], rotinas: [], registros: [],
  adiados: {}, avisados: {},
  categorias: [...CATEGORIAS_PADRAO],
  prefs: { modo: 'sistema', tema: 'ervas', nomeNaNotificacao: false, vista: 'periodo', som: true, avisosValidade: [30, 7] },
  backup: { ultimo: null, ultimoDestino: null, intervalo: 'semanal', desde: null },
})

function carregar() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE))
    // Quem estava com dados fictícios (versões de teste antigas) começa limpo.
    if (salvo?.versao === 1 && !salvo.demo) return { ...vazio(), ...salvo, prefs: { ...vazio().prefs, ...salvo.prefs }, backup: { ...vazio().backup, ...salvo.backup } }
  } catch { /* começa do zero */ }
  return vazio()
}

export const estado = reactive(carregar())
watch(estado, () => {
  try { localStorage.setItem(CHAVE, JSON.stringify(estado)) } catch { /* sem espaço: segue em memória */ }
}, { deep: true })

export const relogio = reactive({ agora: new Date() })
export const hoje = computed(() => dataISO(relogio.agora))
export const agoraMin = computed(() => minDe(relogio.agora))

export const novoId = () => Math.random().toString(36).slice(2, 10)
export const remedioPor = (id) => estado.remedios.find((r) => r.id === id)
export const rotinaPor = (id) => estado.rotinas.find((r) => r.id === id)
export const registroDe = (chave) => estado.registros.find((g) => g.chave === chave) || null

// em: hora real em que foi feito (Date). Guarda a hora real, não a marcada.
// depois: confirmado num dia seguinte; a hora real não é conhecida, então fica a hora marcada.
export function marcar(oc, comoFoi, em = new Date(), { depois = false } = {}) {
  desfazer(oc.chave)
  estado.registros.push({
    chave: oc.chave, tipo: oc.tipo, refId: oc.refId, data: oc.data, hora: oc.hora,
    estado: comoFoi, em: em.toISOString(), horaReal: horaDe(em), qtd: oc.qtd ?? null,
    ...(depois ? { confirmadoDepois: true } : {}),
  })
  if (oc.tipo === 'rem' && comoFoi === 'feito') mexerEstoque(oc.refId, -(oc.qtd ?? 1))
  delete estado.adiados[`${oc.data}:${oc.hora}`]
}

export function desfazer(chave) {
  const i = estado.registros.findIndex((g) => g.chave === chave)
  if (i < 0) return
  const [g] = estado.registros.splice(i, 1)
  if ((g.tipo === 'rem' || g.tipo === 'sos') && g.estado === 'feito') mexerEstoque(g.refId, g.qtd ?? 1)
}

function mexerEstoque(id, delta) {
  const r = remedioPor(id)
  if (r?.estoque?.tipo !== 'contado') return
  r.estoque.qtd = Math.max(Math.round((r.estoque.qtd + delta) * 100) / 100, 0)
  if (r.estoque.lotes?.length) r.estoque.lotes = mexerLotes(r.estoque.lotes, delta)
}
// Usa primeiro a caixa que vence antes. Caixa com quantidade zerada sai da lista; "o resto" (q nulo) fica.
export function mexerLotes(lotes, delta) {
  const ord = lotes.map((l) => ({ ...l })).sort((a, b) => (a.v || '9999').localeCompare(b.v || '9999'))
  const conta = ord.find((l) => typeof l.q === 'number' && (delta > 0 || l.q > 0))
  if (conta) conta.q = Math.max(Math.round((conta.q + delta) * 100) / 100, 0)
  return ord.filter((l) => l.q === null || l.q === undefined || l.q > 0)
}

export function tomarSOS(r, em = new Date()) {
  const g = {
    chave: `sos:${r.id}:${em.getTime()}`, tipo: 'sos', refId: r.id, data: dataISO(em), hora: null,
    estado: 'feito', em: em.toISOString(), horaReal: horaDe(em), qtd: r.dose ?? 1,
  }
  estado.registros.push(g)
  mexerEstoque(r.id, -(r.dose ?? 1))
  return g
}

export function salvarRemedio(r) {
  const i = estado.remedios.findIndex((x) => x.id === r.id)
  if (i >= 0) estado.remedios[i] = r
  else estado.remedios.push({ ...r, id: novoId(), paraQuem: 'eu', criadoEm: new Date().toISOString() })
}
// "Um remédio, um estoque" (anotação 11): acha o mesmo remédio já cadastrado.
// Mesmo nome (sem acento, maiúscula e espaços sobrando) e mesma concentração. Nunca junta sozinho.
export function mesmoRemedio(nome, conc, excetoId = null) {
  const n = normalizarNome(nome)
  if (!n) return null
  const c = concTexto(conc)
  return estado.remedios.find((r) => r.id !== excetoId && normalizarNome(r.nome) === n && concTexto(r.conc) === c) || null
}
// Sugestões ao digitar: nomes que começam com o que foi digitado (qualquer concentração).
export function sugestoesDeNome(texto, excetoId = null) {
  const n = normalizarNome(texto)
  if (n.length < 2) return []
  return estado.remedios.filter((r) => r.id !== excetoId && normalizarNome(r.nome).startsWith(n)).slice(0, 4)
}
export function apagarRemedio(id) {
  estado.remedios = estado.remedios.filter((r) => r.id !== id)
  estado.registros = estado.registros.filter((g) => !(g.refId === id && g.tipo !== 'rot'))
}
export function salvarRotina(t) {
  if (t.categoria && !estado.categorias.includes(t.categoria)) estado.categorias.push(t.categoria)
  const i = estado.rotinas.findIndex((x) => x.id === t.id)
  if (i >= 0) estado.rotinas[i] = t
  else estado.rotinas.push({ ...t, id: novoId(), criadoEm: new Date().toISOString() })
}
export function apagarRotina(id) {
  estado.rotinas = estado.rotinas.filter((r) => r.id !== id)
  estado.registros = estado.registros.filter((g) => !(g.refId === id && g.tipo === 'rot'))
}

export function adiar(data, hora, min = 10) {
  estado.adiados[`${data}:${hora}`] = Date.now() + min * 60000
}

export function comecar() {
  Object.assign(estado, vazio(), { iniciado: true, prefs: estado.prefs })
  estado.backup.desde = new Date().toISOString()
}
export function apagarTudo() {
  Object.assign(estado, vazio(), { prefs: estado.prefs })
}

// O que vai para o arquivo de backup: tudo, menos o que é só deste momento (adiados e avisos do dia).
// O apelido viaja DENTRO do conteúdo trancado, nunca por fora.
export function paraBackup(apelido = '') {
  const { adiados, avisados, backup, ...resto } = JSON.parse(JSON.stringify(estado))
  return { ...resto, perfil: { apelido } }
}
export function backupFeito(destino, quando = new Date()) {
  estado.backup = { ...estado.backup, ultimo: quando.toISOString(), ultimoDestino: destino }
}
// Troca o que está no aparelho pelo conteúdo do backup.
export function restaurar(dados, feitoEm) {
  const { perfil, ...resto } = dados
  Object.assign(estado, vazio(), resto, {
    iniciado: true, demo: false, adiados: {}, avisados: {},
    prefs: { ...vazio().prefs, ...(dados.prefs || {}) },
    backup: { ...estado.backup, ultimo: feitoEm || null, desde: estado.backup.desde || new Date().toISOString() },
  })
}
export const temDados = () => estado.remedios.length + estado.rotinas.length > 0
