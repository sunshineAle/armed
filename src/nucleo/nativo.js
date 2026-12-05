// Capa Android: agenda os lembretes no próprio Android, para tocarem com o app fechado
// e o celular bloqueado. No navegador nada disto roda (o web app segue com avisos.js).
import { watch, reactive } from 'vue'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { App } from '@capacitor/app'
import { estado, relogio, hoje, agoraMin } from './dados.js'
import { diaComSituacao, fimDaJanela, PERTO_DO_FIM, lembretesValidade } from './motor.js'
import { somaDias, deISO, minutos, horaCurta } from './tempo.js'

export const nativo = Capacitor.isNativePlatform()

const CANAL = 'lembretes'
const DIAS = 3 // hoje e os próximos dias: reagendado toda vez que o app abre ou algo muda
const LIMITE = 60 // o Android aguenta mais, mas não precisa

// Mesmo texto do web app: discreto por padrão, sem o nome do remédio na tela bloqueada.
export function textoDoLembrete(hora, itens, prefs, faltaPouco = false) {
  const temRemedio = itens.some((o) => o.tipo === 'rem')
  const titulo = `${temRemedio ? '💊' : '🔔'} Lembrete ${horaCurta(hora)}${faltaPouco ? ' · falta pouco' : ''}`
  const nomes = itens.filter((o) => o.tipo === 'rot' || prefs.nomeNaNotificacao).map((o) => o.titulo)
  const corpo = nomes.length === itens.length ? nomes.join(', ') : (itens.length > 1 ? `${itens.length} itens` : 'Toque para abrir')
  return { titulo, corpo }
}

const quando = (data, min) => { const d = deISO(data); d.setHours(0, min, 0, 0); return d }

// Número estável por lembrete (o Android pede um id inteiro).
export function idDe(texto) {
  let h = 0
  for (const c of texto) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0
  return Math.abs(h) % 2000000000 + 1
}

// Lista do que deve tocar: na hora marcada (ou na hora do adiamento) e o reforço "falta pouco".
// Função pura, testada em testes/nativo.test.js.
export function planejar(est, diaHoje, minAgora, agoraMs = Date.now()) {
  const lista = []
  for (let n = 0; n < DIAS; n++) {
    const data = somaDias(diaHoje, n)
    const porHora = new Map()
    for (const o of diaComSituacao(est, data, diaHoje, minAgora)) {
      if (!o.hora || !['futuro', 'aberto', 'atencao'].includes(o.sit)) continue
      if (o.tipo === 'rot' && o.nivel === 'marcar') continue
      porHora.set(o.hora, [...(porHora.get(o.hora) || []), o])
    }
    for (const [hora, itens] of porHora) {
      const adiado = est.adiados?.[`${data}:${hora}`]
      const naHora = adiado && adiado > agoraMs ? new Date(adiado) : quando(data, minutos(hora))
      if (naHora.getTime() > agoraMs) {
        lista.push({ chave: `${data}:${hora}`, em: naHora, ...textoDoLembrete(hora, itens, est.prefs), data, hora })
      }
      // Reforço: remédio e "lembrar e cobrar", 15 min antes de a janela fechar.
      const fortes = itens.filter((o) => o.tipo === 'rem' || o.nivel === 'cobrar')
      const fins = fortes.map(fimDaJanela).filter((f) => f !== null && f - PERTO_DO_FIM > minutos(hora))
      if (fins.length) {
        const em = quando(data, Math.min(...fins) - PERTO_DO_FIM)
        if (em.getTime() > agoraMs && em > naHora) {
          lista.push({ chave: `${data}:${hora}#fim`, em, ...textoDoLembrete(hora, fortes, est.prefs, true), data, hora })
        }
      }
    }
  }
  for (const l of lembretesValidade(est, diaHoje, DIAS)) {
    const em = quando(l.data, 9 * 60)
    if (em.getTime() > agoraMs) lista.push({ ...l, em, hora: null })
  }
  return lista.sort((a, b) => a.em - b.em).slice(0, LIMITE)
}

let preparado = false
async function preparar() {
  if (preparado) return true
  let p = await LocalNotifications.checkPermissions()
  if (p.display !== 'granted') p = await LocalNotifications.requestPermissions()
  if (p.display !== 'granted') return false
  await LocalNotifications.createChannel({
    id: CANAL, name: 'Lembretes', description: 'Remédios e rotinas na hora certa',
    importance: 5, visibility: 0, vibration: true, lights: true, lightColor: '#4F7A5A',
  })
  preparado = true
  return true
}

let fila = Promise.resolve()
export function reagendar() {
  if (!nativo || !estado.iniciado) return fila
  fila = fila.then(async () => {
    if (!(await preparar())) return
    const pendentes = await LocalNotifications.getPending()
    if (pendentes.notifications.length) {
      await LocalNotifications.cancel({ notifications: pendentes.notifications.map((n) => ({ id: n.id })) })
    }
    const plano = planejar(estado, hoje.value, agoraMin.value)
    if (!plano.length) return
    await LocalNotifications.schedule({
      notifications: plano.map((l) => ({
        id: idDe(l.chave), title: l.titulo, body: l.corpo, channelId: CANAL,
        schedule: { at: l.em, allowWhileIdle: true },
        smallIcon: 'ic_stat_airmed', iconColor: '#4F7A5A', autoCancel: true,
        extra: { data: l.data, hora: l.hora },
      })),
    })
  }).catch(() => { /* sem agendar: os avisos dentro do app continuam valendo */ })
  return fila
}

// Ícone da tela inicial acompanha o tema (identidade-temas.md, seção 4). Plugin próprio: IconeTemaPlugin.java.
const IconeTema = registerPlugin('IconeTema')
async function iconeDoTema(t) {
  const tema = t || 'ervas'
  try { const r = await IconeTema.atual(); if (r.tema !== tema) await IconeTema.trocar({ tema }) } catch { /* fica o ícone anterior */ }
}

// Atualizar pelo próprio app (anotação 14): confere os lançamentos do GitHub e baixa o APK novo.
// Só faz uma consulta pública ao GitHub; nenhum dado do app sai do aparelho.
const LANCAMENTOS = 'https://api.github.com/repos/sunshineAle/armed/releases?per_page=20'
const AbrirLink = registerPlugin('AbrirLink')
export const atualizacao = reactive({ procurando: false, nova: null, emDia: false, erro: '', versao: '', codigo: 0, baixando: false })
// Escolhe o APK mais novo (maior número de montagem). Versões de teste (das branches) entram se a pessoa quiser.
// Função pura, testada em testes/nativo.test.js.
export function escolherLancamento(lista, comTeste = true) {
  let melhor = null
  for (const l of lista || []) {
    if (l.draft || (l.prerelease && !comTeste)) continue
    const apk = (l.assets || []).find((a) => a.name.endsWith('.apk'))
    const codigo = Number(String(l.tag_name || '').split('-').pop()) || 0
    if (apk && codigo && (!melhor || codigo > melhor.codigo)) {
      melhor = { versao: String(l.tag_name).split('-')[1] || '', codigo, url: apk.browser_download_url, teste: !!l.prerelease }
    }
  }
  return melhor
}
export async function procurarAtualizacao() {
  if (!nativo) return
  atualizacao.procurando = true; atualizacao.erro = ''; atualizacao.emDia = false
  try {
    const info = await App.getInfo()
    atualizacao.versao = info.version; atualizacao.codigo = Number(info.build) || 0
    let r
    try { r = await fetch(LANCAMENTOS, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }) } catch { throw new Error('Sem conexão com o GitHub. Confira a internet e tente de novo.') }
    if (r.status === 403 || r.status === 429) throw new Error('O GitHub pediu uma pausa nas consultas. Tente de novo daqui a uma hora.')
    if (!r.ok) throw new Error(`O GitHub não respondeu (código ${r.status}). Tente de novo mais tarde.`)
    const melhor = escolherLancamento(await r.json(), estado.prefs.versoesTeste !== false)
    if (melhor && melhor.codigo > atualizacao.codigo) atualizacao.nova = melhor
    else { atualizacao.nova = null; atualizacao.emDia = true }
    try { localStorage.setItem('airmed-atualizacao-em', String(Date.now())) } catch { /* ok */ }
  } catch (e) { atualizacao.erro = e?.message || 'Não deu para procurar agora. Tente de novo.' }
  finally { atualizacao.procurando = false }
}
// O WebView não baixa arquivos: o download abre no navegador do aparelho, que oferece instalar.
export async function baixarAtualizacao() {
  if (!atualizacao.nova) return
  atualizacao.erro = ''
  try { await AbrirLink.abrir({ url: atualizacao.nova.url }) }
  catch { atualizacao.erro = 'Não deu para abrir o download. Baixe pelo navegador em github.com/sunshineAle/armed/releases.' }
}

export function iniciarNativo() {
  if (!nativo) return
  watch(() => estado.prefs.tema, iconeDoTema, { immediate: true })
  // No máximo uma consulta por dia, ao abrir o app.
  try { if (Date.now() - Number(localStorage.getItem('airmed-atualizacao-em') || 0) > 864e5) setTimeout(procurarAtualizacao, 4000) } catch { /* ok */ }
  let espera
  const depois = () => { clearTimeout(espera); espera = setTimeout(reagendar, 800) }
  watch(() => [estado.remedios, estado.rotinas, estado.registros, estado.adiados, estado.prefs.nomeNaNotificacao, estado.prefs.avisosValidade, estado.iniciado], depois, { deep: true })
  App.addListener('appStateChange', ({ isActive }) => { relogio.agora = new Date(); if (isActive) reagendar() })
  // Tocar na notificação abre o app; o relógio do app mostra o alarme na tela.
  LocalNotifications.addListener('localNotificationActionPerformed', () => { relogio.agora = new Date() })
  reagendar()
}

// Na capa Android o WebView não baixa arquivos nem tem navigator.share:
// o arquivo é gravado no cache do app e vai para o compartilhamento do Android
// (Google Drive, Arquivos, e-mail…). A pessoa escolhe para onde vai.
export async function compartilharArquivo(nome, texto, titulo = 'Airmed') {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const { uri } = await Filesystem.writeFile({ path: nome, data: texto, directory: Directory.Cache, encoding: Encoding.UTF8 })
  try { await Share.share({ title: titulo, files: [uri], dialogTitle: 'Guardar em…' }) }
  finally { Filesystem.deleteFile({ path: nome, directory: Directory.Cache }).catch(() => {}) }
}

// Permissão de notificação no Android, no mesmo formato do navegador.
export async function permissaoNativa(pedir = false) {
  let p = await LocalNotifications.checkPermissions()
  if (pedir && p.display !== 'granted') p = await LocalNotifications.requestPermissions()
  return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'default'
}

// Teste "Notificações ligadas": sai em 2 segundos pelo próprio Android.
export async function notificarAgora(titulo, corpo = '') {
  if (!(await preparar())) return
  await LocalNotifications.schedule({ notifications: [{ id: 1, title: titulo, body: corpo, channelId: CANAL, schedule: { at: new Date(Date.now() + 2000), allowWhileIdle: true }, smallIcon: 'ic_stat_airmed', iconColor: '#4F7A5A' }] })
}
