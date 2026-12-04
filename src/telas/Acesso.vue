<script setup>
// Tela de acesso no Padrão Alt Design (o mesmo do Dagda Capital). Uma tela só, com modos:
// escolher (aparelho sem acesso) | entrar | criar | redefinir (depois de restaurar) | restaurar (lista de cópias) |
// codigo (esqueci a senha) | nova-senha | chave (mostra o código novo) | oferta (depois de restaurar pela nuvem).
// Padrão escrito em: cerebro-central/05-recursos/padroes-alt-design/padrao-acesso-e-backup.md
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import {
  acesso, criarSenha, verificarSenha, validarNovaSenha, validarApelido, esperaAteTentar, gerarNovoCodigo,
  confirmarCodigoGuardado, entrarComCodigo, redefinirSenhaComCodigo, adotarMestra, aplicarRecAdotado, codigoValido,
  apagarAcesso, biometriaMarcada, biometriaSuportada, desbloquearComBiometria, ativarBiometria,
} from '../nucleo/acesso.js'
import { estado, restaurar, apagarTudo, temDados, adiar, hoje, agoraMin } from '../nucleo/dados.js'
import { diaComSituacao } from '../nucleo/motor.js'
import { dataLonga, horaCurta } from '../nucleo/tempo.js'
import { abrirBackup, lerEnvelope } from '../nucleo/backup.js'
import { nuvemDisponivel, prepararNuvem, conectarNuvem, listarNuvem, baixarDaNuvem, esquecerNuvem, temSessaoNuvem } from '../nucleo/nuvem/index.js'
import { fazerBackupEm } from '../nucleo/backupRapido.js'
import { instalacao, instalarApp, ehApple, orientacaoInstalacao } from '../nucleo/instalacao.js'
import { ui, avisar, abrir } from '../nucleo/ui.js'
import { verificar } from '../nucleo/avisos.js'
import Icone from '../componentes/Icone.vue'
import Roseta from '../componentes/Roseta.vue'
import HeroFolhas from '../componentes/HeroFolhas.vue'
import Janela from '../componentes/Janela.vue'
import CodigoRecuperacao from '../componentes/CodigoRecuperacao.vue'

// O Google exige toque direto para abrir a janela: a biblioteca é preparada quando a pessoa encosta no botão.
const migrando = !acesso.configurada && temDados() // quem usava uma versão sem senha: mantém os dados e cria o acesso
const modo = ref(acesso.configurada ? 'boas' : (migrando ? 'criar' : 'escolher'))
const apelido = ref(acesso.apelido || '')
const senha = ref('')
const confirmacao = ref('')
const erro = ref('')
const carregando = ref(false)
const espera = ref(0)
let relogio = null
function iniciarEspera() {
  espera.value = esperaAteTentar()
  clearInterval(relogio)
  if (espera.value > 0) relogio = setInterval(() => { espera.value = esperaAteTentar(); if (espera.value <= 0) clearInterval(relogio) }, 1000)
}
onMounted(iniciarEspera)
onBeforeUnmount(() => clearInterval(relogio))

const boasVindas = computed(() => ['criar', 'escolher'].includes(modo.value))
const orientacao = orientacaoInstalacao()

// Biometria: chamada sozinha ao abrir (se ativada); a senha continua valendo.
const bioDisponivel = ref(false)
const ehPin = computed(() => acesso.pin)
onMounted(async () => {
  bioDisponivel.value = biometriaMarcada() && await biometriaSuportada()
})

// ---- Tela de entrada (padrao-montagem-de-apps.md, seção 5): o app já reconhece a pessoa ----
// Nada sensível antes de entrar. Tomei, SOS e Backup pedem a digital (ou PIN) só no toque e depois vão direto para a ação.
const FRASES = ['Cuidar de você,\num dia de cada vez.', 'Seu dia,\nno tempo certo.', 'Cada dose,\num cuidado.']
const frase = FRASES[Math.floor(Math.random() * FRASES.length)]
const saudacao = computed(() => {
  const h = new Date().getHours()
  const s = h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite'
  return acesso.apelido ? `${s}, ${acesso.apelido}` : s
})
const ATALHOS = [
  { id: 'tomei', nome: 'Tomei', icone: 'feito', tranca: true },
  { id: 'sos', nome: 'SOS', icone: 'capsula', tranca: true },
  { id: 'adiar', nome: 'Adiar', icone: 'relogio', tranca: false },
  { id: 'backup', nome: 'Backup', icone: 'nuvem', tranca: true },
]
let acaoAoEntrar = null
const recado = ref('')
// O que está esperando resposta agora (sem nomes): o primeiro horário em aberto de hoje.
function horaEmAberto() {
  const abertos = diaComSituacao(estado, hoje.value, hoje.value, agoraMin.value).filter((o) => o.hora && ['aberto', 'atencao', 'atrasado'].includes(o.sit))
  return abertos.length ? abertos[0].hora : null
}
function atalho(a) {
  recado.value = ''
  if (a.id === 'adiar') {
    const h = horaEmAberto()
    if (!h) { recado.value = 'Nada para adiar agora.'; return }
    adiar(hoje.value, h, 10)
    recado.value = `Lembrete das ${horaCurta(h)} adiado: lembra de novo em 10 min.`
    return
  }
  acaoAoEntrar = a.id
  acessar()
}
// Acessar e os atalhos com cadeado abrem a folha "Confirme que é você" (anotação 18), sem a tela antiga de senha.
const confirma = ref(null) // { etapa: 'digital' | 'pin' }
const PARA = { tomei: 'Para marcar a dose da vez. O nome do remédio só aparece depois.', sos: 'Para ver e marcar seus SOS.', backup: 'Para fazer o backup agora.' }
const paraQue = computed(() => PARA[acaoAtual.value] || 'Para entrar no Airmed.')
const acaoAtual = ref(null)
function acessar() {
  erro.value = ''; senha.value = ''
  acaoAtual.value = acaoAoEntrar
  confirma.value = { etapa: bioDisponivel.value ? 'digital' : 'pin' }
  if (bioDisponivel.value) entrarComBiometria(true)
}
function usarPin() { erro.value = ''; senha.value = ''; confirma.value = { etapa: 'pin' } }
function usarDigital() { erro.value = ''; confirma.value = { etapa: 'digital' }; entrarComBiometria() }
function cancelarConfirma() { confirma.value = null; acaoAoEntrar = null; acaoAtual.value = null; senha.value = ''; erro.value = '' }
function depoisDeEntrar() {
  const a = acaoAoEntrar; acaoAoEntrar = null
  if (a === 'tomei') { const h = horaEmAberto(); if (h) ui.alarme = { data: hoje.value, hora: h }; else avisar('Nada esperando resposta agora.') }
  else if (a === 'sos') abrir('mais')
  else if (a === 'backup') abrir('backupRapido')
}
// Claro ou escuro na entrada, na hora (anotação 18). "Igual ao aparelho" segue o celular.
const sistemaEscuro = ref(window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
const mqEscuro = window.matchMedia?.('(prefers-color-scheme: dark)')
const aoMudarSistema = (e) => { sistemaEscuro.value = e.matches }
onMounted(() => mqEscuro?.addEventListener?.('change', aoMudarSistema))
onBeforeUnmount(() => mqEscuro?.removeEventListener?.('change', aoMudarSistema))
const modoEscuro = computed(() => estado.prefs.modo === 'escuro' || (estado.prefs.modo === 'sistema' && sistemaEscuro.value))
function trocarAparencia() {
  const ordem = ['claro', 'escuro', 'sistema']
  estado.prefs.modo = ordem[(ordem.indexOf(estado.prefs.modo) + 1) % ordem.length]
}
const NOME_MODO = { claro: 'claro', escuro: 'escuro', sistema: 'igual ao aparelho' }
async function entrarComBiometria(automatico = false) {
  erro.value = ''; carregando.value = true
  try { await desbloquearComBiometria(); confirma.value = null; liberar() }
  catch (e) {
    // Na folha, quem cancela a digital (ou toca em "Usar senha ou PIN") vai para o PIN.
    if (confirma.value) { confirma.value = { etapa: 'pin' }; if (!automatico && !/cancel/i.test(e.message || '')) erro.value = e.message }
    else if (!automatico) erro.value = e.message
  } finally { carregando.value = false }
}
// Teclado de PIN na tela (também aceita o teclado físico).
const DIGITOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
function tecla(d) { if (senha.value.length < 12) senha.value += d; erro.value = '' }
function apagarTecla() { senha.value = senha.value.slice(0, -1) }
function teclaFisica(e) {
  const pinAberto = modo.value === 'entrar' || (modo.value === 'boas' && confirma.value?.etapa === 'pin')
  if (!pinAberto || !ehPin.value || folha.value || copia.value) return
  if (/^\d$/.test(e.key)) { tecla(e.key); e.preventDefault() }
  else if (e.key === 'Backspace') { apagarTecla(); e.preventDefault() }
  else if (e.key === 'Enter' && senha.value.length >= 4) { enviar(); e.preventDefault() }
}
onMounted(() => window.addEventListener('keydown', teclaFisica))
onBeforeUnmount(() => window.removeEventListener('keydown', teclaFisica))

function liberar() {
  estado.iniciado = true
  if (!estado.backup.desde) estado.backup.desde = new Date().toISOString()
  ui.liberado = true
  if (avisoAoEntrar) avisar(avisoAoEntrar)
  verificar()
  depoisDeEntrar()
}
let avisoAoEntrar = ''

const titulo = computed(() => ({
  escolher: 'Bem-vindo de volta', entrar: acesso.apelido ? `Olá, ${acesso.apelido}` : 'Entrar', criar: 'Novo acesso',
  redefinir: 'Proteja este aparelho', restaurar: 'Restaurar backup', codigo: 'Esqueci a senha', 'nova-senha': 'Nova senha',
  chave: 'Código de recuperação', oferta: 'Restaurado!',
}[modo.value]))
const subtitulo = computed(() => ({
  entrar: ehPin.value ? 'Digite seu PIN.' : 'Digite sua senha ou PIN.',
  codigo: 'Digite o código de recuperação que você guardou no cadastro.',
  'nova-senha': 'Código aceito. Crie a nova senha.',
  chave: 'Guarde este código. Sem ele e sem a senha, não há como recuperar os dados.',
  criar: recomecoGoogle.value ? 'Crie seu acesso novo: o primeiro backup vai para esta conta Google.'
    : fluxoGoogle.value ? 'Sem backup nesta conta Google. Crie seu acesso: o primeiro backup vai para ela.'
      : migrando ? 'O que você já cadastrou continua aqui. Falta só proteger a entrada.' : '',
  redefinir: 'Dados restaurados. Crie a senha deste aparelho.',
  restaurar: 'Escolha uma cópia para continuar.',
  oferta: 'Seu acesso foi criado. Quer deixar o app mais prático neste aparelho?',
}[modo.value] || ''))
const ajudaCadastro = computed(() => [
  ...(recomecoGoogle.value ? ['Os backups antigos continuam na conta, fechados com a senha antiga. Eles saem sozinhos conforme os novos chegam.'] : []),
  fluxoGoogle.value
    ? 'A senha pode ser um PIN de 4 a 12 números ou uma senha com 6 ou mais caracteres. Ela protege o app e também o backup: prefira um PIN de 6 números ou mais.'
    : 'A senha pode ser um PIN de 4 a 12 números ou uma senha com 6 ou mais caracteres. Ela protege o app neste aparelho. Um PIN de 6 números ou mais é mais seguro.',
  fluxoGoogle.value ? 'Seus dados ficam no aparelho e, criptografados, no seu backup.' : 'Seus dados ficam só no aparelho.',
  'Guarde a senha e o código de recuperação em um cofre. Se perder os dois, não será possível recuperar os dados.',
])
const ajuda = ref(null) // { titulo, texto: [] }

const conferirNova = () => {
  const e = validarNovaSenha(senha.value)
  if (e) throw new Error(e)
  if (senha.value !== confirmacao.value) throw new Error('A confirmação não é igual à senha ou PIN.')
}
async function enviar() {
  erro.value = ''; carregando.value = true
  try {
    if (modo.value === 'entrar' || modo.value === 'boas') {
      if (!(await verificarSenha(senha.value))) { erro.value = ehPin.value ? 'PIN incorreto.' : 'Senha incorreta.'; senha.value = ''; iniciarEspera(); return }
      // Cadastro sem código de recuperação: gera agora e mostra antes de entrar.
      if (acesso.recPendente) { codigoNovo.value = await gerarNovoCodigo(); modo.value = 'chave'; return }
    } else if (modo.value === 'codigo') {
      await entrarComCodigo(codigoDigitado.value)
      senha.value = ''; confirmacao.value = ''; modo.value = 'nova-senha'; return
    } else if (modo.value === 'nova-senha') {
      conferirNova()
      await redefinirSenhaComCodigo(senha.value)
    } else {
      // criar | redefinir
      if (modo.value === 'criar') { const ea = validarApelido(apelido.value); if (ea) throw new Error(ea) }
      conferirNova()
      const restaurado = modo.value === 'redefinir'
      if (restaurado && pendente) { apagarAcesso(); if (pendente.mestra) adotarMestra(pendente.mestra, pendente.rec) }
      await criarSenha(senha.value, restaurado ? (pendente?.dados.perfil?.apelido || 'Eu') : apelido.value.trim())
      if (restaurado) aplicarRecAdotado()
      if (await depoisDoAcesso()) return
    }
    liberar()
  } catch (e) { erro.value = e.message || 'Não foi possível continuar.'; iniciarEspera() } finally { carregando.value = false }
}
// Depois de criar o acesso: oferta (se veio da nuvem) -> código de recuperação (se falta) -> primeiro backup.
// Devolve true quando ainda há uma tela para mostrar antes de entrar.
async function depoisDoAcesso() {
  if (veioDaNuvem.value && !oferta.value && !ofertaFeita) {
    oferta.value = { bioOk: await biometriaSuportada(), bio: true, auto: true }; modo.value = 'oferta'; return true
  }
  if (acesso.recPendente) { codigoNovo.value = await gerarNovoCodigo(); modo.value = 'chave'; return true }
  await primeiroBackupGoogle()
  return false
}

// Código de recuperação recém-gerado
const codigoNovo = ref('')
const codigoDigitado = ref('')
let entrando = false
async function codigoGuardado() {
  if (entrando) return // toque duplo em "Entrar no app"
  entrando = true
  try { confirmarCodigoGuardado(); await primeiroBackupGoogle(); liberar() } catch (e) { entrando = false; throw e }
}

// Depois de restaurar pela nuvem: oferece biometria e backup automático nessa nuvem.
const oferta = ref(null)
let ofertaFeita = false
async function concluirOferta() {
  const o = oferta.value; erro.value = ''; carregando.value = true
  try {
    if (o.bioOk && o.bio) { try { await ativarBiometria() } catch (e) { avisoAoEntrar = e.message + ' Você pode ativar depois em Ajustes.' } }
    if (o.auto) { estado.backup.ultimoDestino = 'google'; estado.backup.automatico = true; if (estado.backup.intervalo === 'desligado') estado.backup.intervalo = 'semanal' }
    ofertaFeita = true; oferta.value = null
    if (await depoisDoAcesso()) return
    liberar()
  } finally { carregando.value = false }
}

// ---- Restaurar backup ----
const folha = ref(false) // folha "Restaurar Backup": Deste aparelho | Conectar nuvem
const nuvensAbertas = ref(false)
const copia = ref(null) // { texto, nome }: cópia escolhida, esperando a senha
const origemRestauro = ref('')
const backups = ref([])
const verTodas = ref(false)
const veioDaNuvem = ref(false)
const googleSemBackup = ref(false) // falta enviar o primeiro backup para a conta conectada
const fluxoGoogle = ref(false)
const recomecoGoogle = ref(false)
let pendente = null // backup aberto com o código (ou senha que não serve): espera a senha nova do aparelho
const fmtData = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

async function entrarGoogle() {
  erro.value = ''; carregando.value = true; copia.value = null
  try {
    await conectarNuvem()
    const itens = await listarNuvem()
    // Primeiro acesso pelo Google sem backup na conta: cadastro, e o primeiro backup vai para essa conta.
    if (!itens.length && !acesso.configurada) {
      googleSemBackup.value = true; fluxoGoogle.value = true; folha.value = false; senha.value = ''; confirmacao.value = ''; modo.value = 'criar'
      return
    }
    if (!itens.length) throw new Error('Não encontramos backups do app na sua conta Google Drive. Confira se entrou na conta certa.')
    backups.value = itens; veioDaNuvem.value = true; verTodas.value = false
    folha.value = false; modo.value = 'restaurar'; origemRestauro.value = 'Google Drive'
  } catch (e) { if (e?.codigo !== 'cancelado') { erro.value = e.message; folha.value = false } } finally { carregando.value = false }
}
async function selecionarBackup(item) {
  erro.value = ''; carregando.value = true
  try { copia.value = { texto: await baixarDaNuvem(item), nome: `Cópia de ${fmtData(item.data)}` } } catch (e) { erro.value = e.message } finally { carregando.value = false }
}
async function escolherArquivo(ev) {
  const f = ev.target.files?.[0]; ev.target.value = ''
  erro.value = ''
  if (!f) return
  folha.value = false; veioDaNuvem.value = false; backups.value = []
  try {
    if (f.size > 20 * 1024 * 1024) throw new Error('Arquivo grande demais para ser um backup do Airmed.')
    const texto = await f.text()
    lerEnvelope(texto)
    copia.value = { texto, nome: f.name }; modo.value = 'restaurar'; origemRestauro.value = 'Arquivo local'
  } catch (e) { erro.value = e.message; modo.value = 'restaurar'; origemRestauro.value = '' }
}

// Janela "Restaurar backup": confere sozinha depois de uma pausa na digitação e mostra o conteúdo antes de mudar algo.
const segredo = ref('')
const resultado = ref(null)
const erroCopia = ref('')
const conferindo = ref(false)
let pausa = null; let versao = 0
watch([segredo, copia], () => {
  versao++; clearTimeout(pausa); resultado.value = null; erroCopia.value = ''; conferindo.value = false
  if (copia.value && segredo.value) pausa = setTimeout(conferir, 700)
})
async function conferir() {
  clearTimeout(pausa)
  const atual = versao; const c = copia.value; const s = segredo.value
  if (!c || !s) return
  conferindo.value = true
  try { const r = await abrirBackup(c.texto, s.trim()); if (atual === versao) resultado.value = r }
  catch (e) { if (atual === versao) erroCopia.value = e.message } finally { if (atual === versao) conferindo.value = false }
}
const conteudo = computed(() => {
  const d = resultado.value?.dados
  if (!d) return []
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
  return [pl(d.remedios.length, 'remédio', 'remédios'), pl(d.rotinas.length, 'rotina', 'rotinas'), pl(d.registros.length, 'registro', 'registros')]
})
function fecharCopia() { if (!carregando.value) { copia.value = null; segredo.value = '' } }
async function restaurarAgora() {
  const r = resultado.value; const s = segredo.value.trim()
  if (!r || carregando.value) return
  erroCopia.value = ''; carregando.value = true
  try {
    // Um código de recuperação não vira senha de acesso. Senha que não serve também pede uma nova.
    const podeReusar = !r.pelaChave && !codigoValido(s) && !validarNovaSenha(s)
    restaurar(r.dados, r.criadoEm)
    copia.value = null; segredo.value = ''
    if (podeReusar) {
      apagarAcesso()
      if (r.mestra) adotarMestra(r.mestra, r.rec)
      await criarSenha(s, r.dados.perfil?.apelido || 'Eu')
      aplicarRecAdotado()
      if (await depoisDoAcesso()) return
      liberar()
    } else {
      pendente = r; senha.value = ''; confirmacao.value = ''; modo.value = 'redefinir'
    }
  } catch (e) { erroCopia.value = e.message || 'Não deu para restaurar.' } finally { carregando.value = false }
}

// O primeiro backup vai para a conta Google já conectada. Se falhar, a entrada não trava: o destino fica marcado
// e o lembrete de backup oferece de novo.
const enviandoPrimeiro = ref(false)
async function primeiroBackupGoogle() {
  if (!googleSemBackup.value || enviandoPrimeiro.value) return
  googleSemBackup.value = false
  enviandoPrimeiro.value = true
  try {
    if (!temSessaoNuvem()) throw new Error('sessão Google expirada')
    await Promise.race([fazerBackupEm('google'), new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), 45000))])
    avisoAoEntrar = 'Primeiro backup guardado no Google Drive.'
  } catch {
    estado.backup.ultimoDestino = 'google'
    avisoAoEntrar = 'Não deu para enviar o primeiro backup agora. O lembrete de backup oferece de novo.'
  } finally { enviandoPrimeiro.value = false }
}

// Começar do zero: perdeu a senha E o código. Alerta grave e confirmação digitando APAGAR.
const zerarAberto = ref(false)
const zerarGoogle = ref(false)
const textoZerar = ref('')
const podeZerar = computed(() => textoZerar.value.trim().toUpperCase() === 'APAGAR')
function abrirZerar(google = false) { zerarGoogle.value = google; textoZerar.value = ''; zerarAberto.value = true }
function confirmarZerar() {
  if (!podeZerar.value) return
  zerarAberto.value = false
  // Aparelho sem acesso vindo do Google: não há dado local para apagar. Segue para o cadastro novo;
  // o primeiro backup vai para a conta já conectada.
  if (zerarGoogle.value && !acesso.configurada) {
    backups.value = []; copia.value = null; origemRestauro.value = ''; erro.value = ''; veioDaNuvem.value = false
    googleSemBackup.value = true; fluxoGoogle.value = true; recomecoGoogle.value = true; senha.value = ''; confirmacao.value = ''; modo.value = 'criar'
    return
  }
  apagarAcesso(); esquecerNuvem(); apagarTudo()
  limparFluxo(); apelido.value = ''; modo.value = 'escolher'
}
function limparFluxo() {
  googleSemBackup.value = false; fluxoGoogle.value = false; recomecoGoogle.value = false; veioDaNuvem.value = false
  senha.value = ''; confirmacao.value = ''; backups.value = []; copia.value = null; origemRestauro.value = ''; erro.value = ''; pendente = null
}
function voltar() { limparFluxo(); modo.value = acesso.configurada ? 'boas' : 'escolher' }
function irCodigo() { erro.value = ''; codigoDigitado.value = ''; modo.value = 'codigo' }
</script>

<template>
  <main v-if="modo === 'boas'" class="tela-entrada" :class="modoEscuro ? 'escura' : 'clara'">
    <section class="painel">
      <div class="painel-topo">
        <span class="painel-marca"><Roseta :tam="24" :sobre="modoEscuro" />Airmed</span>
        <span class="utilidades">
          <button type="button" class="util" :aria-label="`Aparência: ${NOME_MODO[estado.prefs.modo]}. Trocar`" @click="trocarAparencia"><Icone nome="contraste" :tam="20" :traco="1.8" /></button>
          <button type="button" class="util" aria-label="Ajuda" @click="ajuda = { titulo: 'Entrada', texto: ['Tomei, SOS e Backup pedem a sua digital, PIN ou senha só no toque. Depois vão direto para o que você escolheu.', 'Adiar não mostra nada: só deixa o lembrete da vez para daqui a 10 minutos.', 'Nada do que você cadastrou aparece nesta tela.'] }"><Icone nome="ajuda" :tam="20" :traco="1.8" /></button>
        </span>
      </div>
      <div class="saudacao">
        <small>{{ dataLonga(hoje) }}</small>
        <h1>{{ saudacao }}</h1>
      </div>
      <span class="meio"></span>
      <div class="frase-bloco">
        <p class="frase-grande">{{ frase }}</p>
        <p class="frase-sub">Remédios e rotinas, só no seu aparelho.</p>
      </div>
      <div class="atalhos" role="group" aria-label="Atalhos">
        <button v-for="a in ATALHOS" :key="a.id" type="button" class="atalho" :aria-label="a.tranca ? `${a.nome} (pede a digital ou o PIN)` : a.nome" @click="atalho(a)">
          <span class="atalho-icone"><Icone :nome="a.icone" :tam="22" :traco="1.8" /><Icone v-if="a.tranca" nome="cadeado" :tam="11" :traco="2" class="cadeadinho" /></span>
          <span>{{ a.nome }}</span>
        </button>
      </div>
      <p v-if="recado" class="recado" role="status">{{ recado }}</p>
    </section>
    <div class="lado-acessar">
      <p class="pc-rotulo">Atalhos</p>
      <div class="atalhos pc" role="group" aria-label="Atalhos">
        <button v-for="a in ATALHOS" :key="a.id" type="button" class="atalho" :aria-label="a.tranca ? `${a.nome} (pede a digital ou o PIN)` : a.nome" @click="atalho(a)">
          <span class="atalho-icone"><Icone :nome="a.icone" :tam="22" :traco="1.8" /></span>
          <Icone v-if="a.tranca" nome="cadeado" :tam="12" :traco="2" class="cadeadinho" />
          <span>{{ a.nome }}</span>
        </button>
      </div>
      <button type="button" class="acessar" @click="acessar"><Icone nome="inicio" :tam="22" :traco="1.8" /><span>Acessar</span><Icone nome="direita" :tam="20" :traco="2" /></button>
      <p v-if="recado" class="recado pc" role="status">{{ recado }}</p>
      <p class="pc-nota">O cadeado pede a digital, o PIN ou a senha só no toque.</p>
    </div>
    <div v-if="confirma" class="confirma-veu" @click.self="cancelarConfirma">
      <form class="confirma" role="dialog" aria-modal="true" aria-labelledby="confirma-titulo" @submit.prevent="enviar">
        <span class="confirma-alca" aria-hidden="true"></span>
        <h2 id="confirma-titulo">Confirme que é você</h2>
        <p class="confirma-sub">{{ paraQue }}</p>
        <template v-if="confirma.etapa === 'digital'">
          <button type="button" class="confirma-digital" aria-label="Usar a digital" :disabled="carregando" @click="entrarComBiometria()"><Icone nome="digital" :tam="46" :traco="1.8" /></button>
          <p class="confirma-dica">{{ carregando ? 'Esperando o leitor…' : 'Toque no leitor de digital' }}</p>
          <p v-if="erro" class="erro" role="alert">{{ erro }}</p>
          <div class="confirma-botoes">
            <button type="button" class="botao suave grande cresce" @click="usarPin">{{ ehPin ? 'Usar PIN' : 'Usar senha' }}</button>
            <button type="button" class="botao suave grande cresce" @click="cancelarConfirma">Cancelar</button>
          </div>
        </template>
        <template v-else>
          <template v-if="ehPin">
            <div class="pontos claros" :class="{ falhou: !!erro }" aria-live="polite" :aria-label="`${senha.length} dígitos digitados`">
              <span v-for="n in Math.max(4, senha.length)" :key="n" :class="{ cheio: n <= senha.length }"></span>
            </div>
            <div class="teclado confirma-teclado" role="group" aria-label="Teclado do PIN">
              <button v-for="d in DIGITOS" :key="d" type="button" class="tecla num" :disabled="carregando || espera > 0" @click="tecla(d)">{{ d }}</button>
              <button v-if="bioDisponivel" type="button" class="tecla" aria-label="Usar a digital" :disabled="carregando" @click="usarDigital"><Icone nome="digital" :tam="24" :traco="1.8" /></button>
              <span v-else></span>
              <button type="button" class="tecla num" :disabled="carregando || espera > 0" @click="tecla('0')">0</button>
              <button type="button" class="tecla" aria-label="Apagar" :disabled="!senha" @click="apagarTecla"><Icone nome="apagar" :tam="22" :traco="1.8" /></button>
            </div>
          </template>
          <label v-else class="entrada confirma-senha"><span class="so-leitor">Senha</span><input v-model="senha" type="password" autocomplete="current-password" placeholder="Sua senha" autofocus></label>
          <p v-if="espera > 0" class="erro">Muitas tentativas. Aguarde {{ espera }}s.</p>
          <p v-else-if="erro" class="erro" role="alert">{{ erro }}</p>
          <div class="confirma-botoes">
            <button type="button" class="botao suave grande cresce" @click="cancelarConfirma">Cancelar</button>
            <button type="submit" class="botao cheio grande cresce" :disabled="carregando || espera > 0 || senha.length < 4">{{ carregando ? 'Aguarde…' : 'Entrar' }}</button>
          </div>
          <button type="button" class="link" @click="confirma = null; irCodigo()">Esqueci {{ ehPin ? 'o PIN' : 'a senha' }}</button>
        </template>
      </form>
    </div>
  </main>
  <main v-else class="acesso">
    <section class="topo" :class="{ compacto: modo === 'entrar' }">
      <div class="marca"><Roseta :tam="modo === 'entrar' ? 30 : 60" sobre /></div>
      <strong class="nome-app">Airmed</strong>
      <p v-if="boasVindas" class="frase">Remédios e rotinas, só no seu aparelho.</p>
      <button v-if="boasVindas && !instalacao.instalado" type="button" class="instalar" @click="instalarApp()">
        <Icone nome="baixar" :tam="18" :traco="2" />{{ ehApple() ? 'Como instalar' : 'Instalar aplicativo' }}
      </button>
    </section>

    <section class="miolo" :class="{ alto: ['escolher', 'entrar'].includes(modo) }">
      <!-- Aparelho sem acesso -->
      <template v-if="modo === 'escolher'">
        <div class="hero acesso-hero">
          <HeroFolhas />
          <h1>{{ titulo }}</h1>
          <p class="hero-sub">Seus dados ficam só neste aparelho. Já usa o Airmed? Traga o que você tem.</p>
          <template v-if="nuvemDisponivel()">
            <button type="button" class="botao cheio grande" :disabled="carregando" @pointerdown="prepararNuvem()" @click="entrarGoogle"><Icone nome="nuvem" :tam="18" :traco="1.8" />{{ carregando ? 'Buscando backups…' : 'Entrar com Google' }}</button>
            <p class="nota centro">Com a senha do seu backup.<button type="button" class="interroga" aria-label="Ajuda: restaurar pelo Google" @click="ajuda = { titulo: 'Restaurar pelo Google', texto: ['O Google localiza suas cópias na área oculta do app no Drive. Isso não substitui a senha do backup.', 'Nenhum novo cadastro é necessário para restaurar.'] }">?</button></p>
          </template>
        </div>
        <button type="button" class="cartao restaurar" @click="folha = true">
          <span class="quadro-icone"><Icone nome="restaurar" :tam="20" /></span>
          <span class="origem-texto"><b>Restaurar meu Airmed</b><small class="apoio">De um arquivo deste aparelho ou da nuvem</small></span>
          <Icone nome="direita" :tam="18" :traco="1.8" />
        </button>
        <button type="button" class="link sublinhado" @click="modo = 'criar'">Criar acesso novo</button>
        <p v-if="erro" class="erro" role="alert">{{ erro }}</p>
      </template>

      <!-- Entrar: PIN na tela ou senha; biometria chamada sozinha -->
      <form v-else-if="modo === 'entrar'" class="formulario" @submit.prevent="enviar">
        <div class="hero acesso-hero">
          <HeroFolhas />
          <h1>{{ titulo }}</h1>
          <p class="hero-sub">{{ subtitulo }}</p>
          <div v-if="ehPin" class="pontos" :class="{ falhou: !!erro }" aria-live="polite" :aria-label="`${senha.length} dígitos digitados`">
            <span v-for="n in Math.max(4, senha.length)" :key="n" :class="{ cheio: n <= senha.length }"></span>
          </div>
          <p v-if="bioDisponivel" class="hero-sub">A digital abre sozinha. {{ ehPin ? 'O PIN' : 'A senha' }} sempre vale.</p>
        </div>
        <template v-if="ehPin">
          <div class="teclado" role="group" aria-label="Teclado do PIN">
            <button v-for="d in DIGITOS" :key="d" type="button" class="tecla num" :disabled="carregando || espera > 0" @click="tecla(d)">{{ d }}</button>
            <button v-if="bioDisponivel" type="button" class="tecla" aria-label="Entrar com biometria" :disabled="carregando" @click="entrarComBiometria()"><Icone nome="digital" :tam="24" :traco="1.8" /></button>
            <span v-else></span>
            <button type="button" class="tecla num" :disabled="carregando || espera > 0" @click="tecla('0')">0</button>
            <button type="button" class="tecla" aria-label="Apagar" :disabled="!senha" @click="apagarTecla"><Icone nome="apagar" :tam="22" :traco="1.8" /></button>
          </div>
        </template>
        <div v-else class="com-bio">
          <label class="tela-entrada"><span class="so-leitor">Senha ou PIN</span><input v-model="senha" type="password" autocomplete="current-password" placeholder="Senha ou PIN" autofocus></label>
          <button v-if="bioDisponivel" type="button" class="bio-mini" aria-label="Entrar com biometria" :disabled="carregando" @click="entrarComBiometria()"><Icone nome="digital" :tam="22" :traco="1.8" /></button>
        </div>
        <p v-if="espera > 0" class="erro">Muitas tentativas. Aguarde {{ espera }}s.</p>
        <p v-else-if="erro" class="erro" role="alert">{{ erro }}</p>
        <button type="submit" class="botao cheio grande" :disabled="carregando || espera > 0 || (ehPin && senha.length < 4)">{{ carregando ? 'Aguarde…' : 'Entrar' }}</button>
        <div class="links">
          <button type="button" class="link" @click="voltar">Voltar</button>
          <button type="button" class="link" @click="irCodigo">Esqueci a senha</button>
          <button type="button" class="link" @click="folha = true">Restaurar backup</button>
        </div>
      </form>

      <!-- Criar / redefinir depois de restaurar / nova senha pelo código -->
      <form v-else-if="['criar', 'redefinir', 'nova-senha'].includes(modo)" class="formulario" @submit.prevent="enviar">
        <h1>{{ titulo }}<button type="button" class="interroga" aria-label="Ajuda: sobre a senha" @click="ajuda = { titulo: 'Sobre a senha', texto: ajudaCadastro }">?</button></h1>
        <p v-if="subtitulo" class="apoio">{{ subtitulo }}</p>
        <div v-if="modo === 'criar'" class="campo"><label for="ac-apelido">Apelido</label><div class="tela-entrada"><input id="ac-apelido" v-model="apelido" autocomplete="nickname" maxlength="30" placeholder="Seu nome no app" autofocus></div></div>
        <div class="campo"><label for="ac-senha">Senha ou PIN</label><div class="tela-entrada"><input id="ac-senha" v-model="senha" type="password" autocomplete="new-password" placeholder="4+ números ou 6+ caracteres"></div></div>
        <div class="campo"><label for="ac-repete">Repita a senha ou PIN</label><div class="tela-entrada"><input id="ac-repete" v-model="confirmacao" type="password" autocomplete="new-password" placeholder="••••••••"></div></div>
        <p v-if="erro" class="erro" role="alert">{{ erro }}</p>
        <button type="submit" class="botao cheio grande" :disabled="carregando">{{ carregando ? 'Aguarde…' : 'Salvar senha e entrar' }}</button>
        <button v-if="modo === 'criar' && !migrando" type="button" class="link" @click="voltar">Voltar</button>
        <button v-if="modo === 'nova-senha'" type="button" class="link" @click="voltar">Cancelar</button>
      </form>

      <!-- Esqueci a senha: código de recuperação -->
      <form v-else-if="modo === 'codigo'" class="formulario" @submit.prevent="enviar">
        <h1>{{ titulo }}</h1>
        <p class="apoio">{{ subtitulo }}</p>
        <div class="campo"><label for="ac-codigo">Código de recuperação</label><div class="tela-entrada"><input id="ac-codigo" v-model="codigoDigitado" class="num" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH-JKLM-NPQR-STUV-WXYZ" autofocus></div></div>
        <p v-if="espera > 0" class="erro">Muitas tentativas. Aguarde {{ espera }}s.</p>
        <p v-else-if="erro" class="erro" role="alert">{{ erro }}</p>
        <button type="submit" class="botao cheio grande" :disabled="carregando || espera > 0 || !codigoDigitado">{{ carregando ? 'Conferindo…' : 'Continuar' }}</button>
        <p class="nota centro">Não tem o código? Restaure um backup.<button type="button" class="interroga" aria-label="Ajuda: sem senha e sem código" @click="ajuda = { titulo: 'Sem senha e sem código', texto: ['O backup abre com a senha da época ou com o código de recuperação.', 'Se você não tem nenhum dos dois, só resta começar do zero: os dados deste aparelho são apagados. O Airmed não guarda cópia em servidor.'] }">?</button></p>
        <div class="links">
          <button type="button" class="link" @click="voltar">Voltar</button><span aria-hidden="true">·</span>
          <button type="button" class="link" @click="folha = true">Restaurar backup</button>
        </div>
        <button type="button" class="link perigo" @click="abrirZerar(false)">Começar do zero</button>
      </form>

      <!-- Código de recuperação recém-gerado -->
      <template v-else-if="modo === 'chave'">
        <h1>{{ titulo }}</h1>
        <CodigoRecuperacao :codigo="codigoNovo" rotulo-continuar="Entrar no app" @guardado="codigoGuardado" />
        <p v-if="enviandoPrimeiro" class="nota centro" role="status">Guardando o primeiro backup na sua conta Google…</p>
      </template>

      <template v-else-if="modo === 'oferta' && oferta">
        <h1>{{ titulo }}</h1>
        <p class="apoio">{{ subtitulo }}</p>
        <label v-if="oferta.bioOk" class="oferta"><input v-model="oferta.bio" type="checkbox"><span><b>Desbloquear com biometria</b><small>digital, rosto ou PIN do celular; a senha continua valendo</small></span></label>
        <label class="oferta"><input v-model="oferta.auto" type="checkbox"><span><b>Backup automático no Google Drive</b><small>o lembrete abre sozinho quando passar o prazo e você confirma com um toque</small></span></label>
        <p v-if="erro" class="erro" role="alert">{{ erro }}</p>
        <button type="button" class="botao cheio grande" :disabled="carregando" @click="concluirOferta">Continuar</button>
      </template>

      <!-- Restaurar: lista de cópias da nuvem ou arquivo -->
      <template v-else>
        <h1>{{ titulo }}</h1>
        <p class="apoio">{{ subtitulo }}</p>
        <p v-if="origemRestauro" class="nota">Origem: {{ origemRestauro }}</p>
        <div v-if="backups.length" class="copias" aria-label="Cópias de backup disponíveis">
          <p class="nota">Para gerenciar ou excluir cópias, entre no app e abra Ajustes. Antes de excluir, o Airmed precisa comprovar que outra cópia é recuperável com seu acesso.</p>
          <span class="rotulo">Cópias recentes</span>
          <div class="cartao lista-linhas">
            <button v-for="i in (verTodas ? backups : backups.slice(0, 4))" :key="i.id" type="button" class="copia" :disabled="carregando" @click="selecionarBackup(i)"><b class="num">{{ fmtData(i.data) }}</b><small class="apoio num">{{ Math.ceil(i.tamanho / 1024) }} KB</small></button>
          </div>
          <button v-if="backups.length > 4 && !verTodas" type="button" class="link" @click="verTodas = true">Ver outras cópias</button>
        </div>
        <label v-if="!veioDaNuvem" class="botao tracejado arquivo">Escolher o arquivo de backup<input type="file" class="so-leitor" @change="escolherArquivo"></label>
        <p v-if="erro" class="erro" role="alert">{{ erro }}</p>
        <button v-if="veioDaNuvem && backups.length" type="button" class="link perigo" :disabled="carregando" @click="abrirZerar(true)">Não lembro a senha deste backup</button>
        <button type="button" class="link" @click="voltar">Voltar</button>
      </template>
    </section>

    <p class="assinatura">Airmed · um projeto <strong>Alt Design Creative</strong></p>

    <!-- Folha "Restaurar Backup": os mesmos dois botões do app -->
    <Janela v-if="folha" titulo="Restaurar Backup" :ao-fechar="() => (folha = false)">
      <label class="origem">
        <span class="quadro-icone"><Icone nome="celular" /></span>
        <span class="origem-texto"><b>Deste aparelho</b><small class="apoio">escolha o arquivo de backup em qualquer pasta</small></span>
        <!-- Sem "accept": em iPhone e em vários Android, tipo desconhecido deixa o arquivo cinza. O conteúdo é conferido depois. -->
        <input type="file" class="so-leitor" :disabled="carregando" @change="escolherArquivo">
      </label>
      <template v-if="nuvemDisponivel()">
        <button type="button" class="origem" :aria-expanded="nuvensAbertas" @click="nuvensAbertas = !nuvensAbertas">
          <span class="quadro-icone"><Icone nome="nuvem" /></span>
          <span class="origem-texto"><b>Conectar nuvem</b><small class="apoio">Google Drive</small></span>
          <Icone nome="baixo" :tam="18" :traco="2" :style="{ transform: nuvensAbertas ? 'rotate(180deg)' : 'none' }" />
        </button>
        <button v-if="nuvensAbertas" type="button" class="origem dentro-nuvem" :disabled="carregando" @pointerdown="prepararNuvem()" @click="entrarGoogle">
          <span class="quadro-icone"><Icone nome="nuvem" /></span>
          <span class="origem-texto"><b>Google Drive</b><small class="apoio">{{ carregando ? 'buscando…' : 'entrar e buscar o backup' }}</small></span>
        </button>
      </template>
      <p v-if="erro" class="erro" role="alert">{{ erro }}</p>
    </Janela>

    <!-- Janela "Restaurar backup": senha, conferência e conteúdo -->
    <Janela v-if="copia" titulo="Restaurar backup" sair="Voltar" :ao-fechar="fecharCopia">
      <p class="texto">Digite a senha desta cópia.</p>
      <div class="campo"><label for="ac-segredo">Senha do backup ou código de recuperação</label><div class="tela-entrada"><input id="ac-segredo" v-model="segredo" type="password" autocomplete="off" placeholder="Senha da época do backup ou o código" :disabled="carregando" @keyup.enter="conferir"></div></div>
      <p v-if="conferindo" class="apoio" role="status" aria-live="polite">Conferindo backup…</p>
      <div v-if="resultado" class="cartao conteudo">
        <b>Conteúdo do backup</b>
        <ul><li v-for="c in conteudo" :key="c" class="num">{{ c }}</li></ul>
        <small class="apoio">Feito em {{ fmtData(resultado.criadoEm) }}. Seus dados só serão alterados quando você confirmar a restauração.</small>
      </div>
      <p v-if="erroCopia" class="erro" role="alert">{{ erroCopia }}</p>
      <template v-if="resultado" #pe>
        <button type="button" class="botao cheio grande cresce" :disabled="carregando || conferindo" @click="restaurarAgora">{{ carregando ? 'Restaurando…' : 'Restaurar e continuar' }}</button>
      </template>
    </Janela>

    <!-- Começar do zero -->
    <Janela v-if="zerarAberto" titulo="Começar do zero" sair="Cancelar" :ao-fechar="() => (zerarAberto = false)">
      <div class="alerta-grave" role="alert"><Icone nome="atencao" :tam="40" :traco="2" /><b>Você vai perder todos os seus dados.</b><span>Não dá para desfazer.</span></div>
      <p class="texto">O Airmed guarda tudo <b>só neste aparelho</b>. Não existe cópia em servidor.</p>
      <p v-if="zerarGoogle" class="texto">Sem a senha ou o código, os <b>backups desta conta Google não abrem mais</b>. Você começa um cadastro novo.</p>
      <p v-else class="texto">Sem a senha ou o código, os <b>backups que você já fez também não abrem</b>.</p>
      <div class="campo"><label for="ac-apagar">Digite <b>APAGAR</b> para confirmar</label><div class="tela-entrada"><input id="ac-apagar" v-model="textoZerar" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="APAGAR" @keyup.enter="confirmarZerar"></div></div>
      <template #pe>
        <button type="button" class="botao suave grande cresce" @click="zerarAberto = false">Cancelar</button>
        <button type="button" class="botao perigo grande cresce" :disabled="!podeZerar" @click="confirmarZerar">Apagar tudo</button>
      </template>
    </Janela>

    <!-- Passos de instalação por aparelho -->
    <Janela v-if="instalacao.instrucoes" :titulo="orientacao.titulo" :ao-fechar="() => (instalacao.instrucoes = false)">
      <p class="texto">Para deixar o Airmed {{ orientacao.onde }} e acessá-lo como aplicativo, siga os passos abaixo usando o recurso do seu navegador.</p>
      <ol class="passos"><li v-for="p in orientacao.passos" :key="p">{{ p }}</li></ol>
      <template #pe><button type="button" class="botao cheio grande cresce" @click="instalacao.instrucoes = false">Entendi</button></template>
    </Janela>

    <Janela v-if="ajuda" :titulo="ajuda.titulo" :ao-fechar="() => (ajuda = null)">
      <p v-for="t in ajuda.texto" :key="t" class="texto">{{ t }}</p>
    </Janela>
  </main>
</template>

<style scoped>
/* Entrada clara (anotação 18): degradê claro do tema, texto escuro, atalhos em cartões. A faixa Acessar fica na cor da marca. */
.tela-entrada { --faixa: color-mix(in srgb, var(--hero-a) 55%, var(--hero-b)); }
.tela-entrada.clara .painel { color: var(--texto); box-shadow: 0 10px 24px rgba(0, 0, 0, 0.10);
  background: linear-gradient(180deg, var(--fundo) 0%, color-mix(in srgb, var(--hero-b) 14%, var(--fundo)) 34%, color-mix(in srgb, var(--hero-b) 20%, var(--fundo)) 52%, color-mix(in srgb, var(--hero-b) 14%, var(--fundo)) 70%, var(--fundo) 100%); }
.tela-entrada.clara .util { color: var(--texto); background: color-mix(in srgb, var(--texto) 7%, transparent); border-radius: 999px; }
.tela-entrada.clara .atalho { color: var(--texto); }
.tela-entrada.clara .painel .atalho-icone { background: var(--cartao); box-shadow: var(--sombra-leve); color: var(--texto); }
.tela-entrada.clara .recado { background: var(--cartao); color: var(--texto); }
/* Folha "Confirme que é você" */
.confirma-veu { position: fixed; inset: 0; z-index: 30; background: rgba(0, 0, 0, 0.45); display: flex; align-items: flex-end; justify-content: center; }
.confirma { width: 100%; max-width: 520px; background: var(--cartao); color: var(--texto); border-radius: 30px 30px 0 0; padding: 14px 22px calc(24px + var(--base-segura)); display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; box-shadow: 0 -8px 30px rgba(0, 0, 0, 0.2); }
.confirma-alca { width: 44px; height: 5px; border-radius: 999px; background: var(--borda); }
.confirma h2 { font-size: 22px; font-weight: 800; }
.confirma-sub { font-size: 14px; color: var(--apoio); }
.confirma-digital { width: 92px; height: 92px; border-radius: 50%; background: var(--chip); color: var(--sobre-chip); display: flex; align-items: center; justify-content: center; margin-top: 4px; }
.confirma-dica { font-size: 14px; font-weight: 800; color: var(--primaria); }
.confirma-botoes { display: flex; gap: 10px; width: 100%; }
.confirma .pontos span { border-color: var(--apoio); }
.confirma .pontos span.cheio { background: var(--primaria); border-color: var(--primaria); }
.confirma .pontos.falhou span { border-color: var(--atrasado); }
.confirma-teclado .tecla { height: 54px; }
.confirma-senha { width: 100%; }
@media (min-width: 900px) { .confirma-veu { align-items: center; } .confirma { border-radius: 30px; padding-bottom: 24px; } }

/* Tela de entrada (padrão Alt Design, seção 5) */
/* Celular e tablet em pé (print 1 da prancha): a faixa "Acessar" é o fundo da tela, por baixo do painel. */
.tela-entrada { width: 100%; min-height: 100dvh; display: flex; flex-direction: column; align-items: stretch; gap: 0; padding: 0; background: var(--faixa); }
.painel { position: relative; z-index: 1; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.22); flex: 1; display: flex; flex-direction: column; gap: 14px; padding: calc(18px + var(--topo-seguro)) 22px 22px; border-radius: 0 0 32px 32px; color: #FFFFFF;
  background: linear-gradient(180deg, color-mix(in srgb, var(--hero-a) 70%, #000) 0%, var(--hero-b) 45%, color-mix(in srgb, var(--hero-a) 55%, #000) 100%); }
.painel-topo { display: flex; align-items: center; justify-content: space-between; min-height: 44px; }
.painel-marca { display: flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 800; }
.utilidades { display: flex; gap: 4px; }
.util { width: 44px; height: 44px; border-radius: 14px; display: flex; align-items: center; justify-content: center; color: #FFFFFF; }
.saudacao { display: flex; flex-direction: column; gap: 4px; padding-top: 18px; }
.saudacao small { font-size: 14px; font-weight: 600; opacity: 0.85; }
.saudacao small::first-letter { text-transform: uppercase; }
.saudacao h1 { font-size: 32px; line-height: 38px; font-weight: 800; letter-spacing: -0.02em; }
.meio { flex: 1; min-height: 24px; }
.frase-grande { white-space: pre-line; font-size: 32px; line-height: 36px; font-weight: 800; letter-spacing: -0.02em; }
.frase-sub { font-size: 14px; opacity: 0.85; margin-top: 6px; }
.atalhos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.atalho { display: flex; flex-direction: column; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: #FFFFFF; min-height: 44px; }
.atalho-icone { position: relative; width: 100%; max-width: 76px; aspect-ratio: 1; border-radius: 20px; background: rgba(255, 255, 255, 0.14); display: flex; align-items: center; justify-content: center; }
.cadeadinho { position: absolute; top: 7px; right: 7px; opacity: 0.85; }
.recado { font-size: 13px; font-weight: 700; background: rgba(255, 255, 255, 0.16); padding: 10px 12px; border-radius: 14px; }
.lado-acessar { padding: 0; display: flex; flex-direction: column; gap: 10px; }
.lado-acessar .pc-rotulo, .lado-acessar .atalhos.pc, .lado-acessar .pc-nota, .recado.pc { display: none; }
.acessar { display: flex; align-items: center; gap: 14px; width: 100%; min-height: calc(84px + var(--base-segura)); padding: 0 28px var(--base-segura); border-radius: 0; background: transparent; color: #FFFFFF; font-size: 19px; font-weight: 800; }
.acessar span { flex: 1; text-align: left; }
@media (min-width: 900px) {
  .tela-entrada { flex-direction: row; align-items: stretch; gap: 0; padding: 24px; min-height: 100dvh; background: var(--fundo); }
  .painel { box-shadow: none; }
  .painel { flex: 1.15; border-radius: 32px; padding: 40px 48px 48px; }
  .painel .atalhos, .painel .recado { display: none; }
  .frase-grande { font-size: 56px; line-height: 60px; }
  .lado-acessar { flex: 1; justify-content: center; padding: 0 clamp(24px, 6vw, 96px); max-width: 640px; }
  .lado-acessar .pc-rotulo { display: block; font-size: 13px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--apoio); }
  .lado-acessar .atalhos.pc { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
  .atalhos.pc .atalho { position: relative; color: var(--texto); background: var(--cartao); border-radius: 22px; box-shadow: var(--sombra-leve); padding: 22px 12px 18px; font-size: 15px; }
  .atalhos.pc .atalho-icone { width: 52px; max-width: none; border-radius: 16px; background: var(--chip); color: var(--sobre-chip); }
  .atalhos.pc .cadeadinho { position: absolute; top: 12px; right: 12px; color: var(--apoio); }
  .lado-acessar .acessar { min-height: 60px; padding: 0 20px; border-radius: 18px; background: var(--primaria); color: var(--sobre-primaria); box-shadow: none; margin-top: 6px; }
  .lado-acessar .pc-nota { display: block; text-align: center; font-size: 13px; color: var(--apoio); }
  .recado.pc { display: block; color: var(--texto); background: var(--cartao-2); }
}
@media (min-width: 600px) and (max-width: 899px) {
  .painel { padding-left: 40px; padding-right: 40px; }
  .acessar { padding-left: 40px; padding-right: 40px; }
  .atalho-icone { max-width: 96px; }
}

.acesso { min-height: 100dvh; max-width: 440px; margin: 0 auto; padding: calc(24px + var(--topo-seguro)) 20px 20px; display: flex; flex-direction: column; gap: 22px; }
.topo { display: flex; flex-direction: column; align-items: center; gap: 8px; padding-top: 12px; }
.marca { width: 96px; height: 96px; border-radius: 28px; background: var(--hero); box-shadow: var(--sombra-hero); display: flex; align-items: center; justify-content: center; }
.nome-app { font-size: 30px; font-weight: 800; letter-spacing: -0.02em; }
.frase { font-size: 14px; color: var(--apoio); text-align: center; }
.topo.compacto { flex-direction: row; justify-content: flex-start; gap: 10px; padding-top: 0; }
.topo.compacto .marca { width: 44px; height: 44px; border-radius: 14px; box-shadow: none; }
.topo.compacto .nome-app { font-size: 20px; }
.instalar { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 999px; background: var(--cartao); box-shadow: var(--sombra-leve); color: var(--texto); font-size: 14px; font-weight: 800; }
.miolo, .formulario { display: flex; flex-direction: column; gap: 14px; }
.miolo { flex: 1; justify-content: center; }
.miolo.alto { justify-content: flex-start; }
h1 { display: flex; align-items: center; gap: 8px; font-size: 26px; line-height: 32px; font-weight: 800; letter-spacing: -0.3px; }
.acesso-hero { gap: 12px; }
.acesso-hero .nota { color: var(--sobre-hero); opacity: 0.9; }
.acesso-hero .interroga { border-color: rgba(255, 255, 255, 0.7); color: var(--sobre-hero); }
.restaurar { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 76px; padding: 12px 16px; text-align: left; color: var(--texto); }
.restaurar > svg { color: var(--apoio); flex-shrink: 0; }
.sublinhado { text-decoration: underline; text-underline-offset: 4px; }
.centro { text-align: center; }
.interroga { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; margin-left: 6px; border-radius: 12px; border: 1.5px solid var(--apoio); color: var(--apoio); font-size: 13px; font-weight: 800; flex-shrink: 0; vertical-align: middle; }
.link { min-height: 44px; text-align: center; font-weight: 700; color: var(--primaria); }
.link.perigo { color: var(--atrasado); }
.links { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--apoio); padding: 0 6px; }
.pontos { display: flex; gap: 14px; padding: 6px 0; }
.pontos span { width: 14px; height: 14px; border-radius: 7px; border: 1.5px solid rgba(255, 255, 255, 0.75); }
.pontos span.cheio { background: var(--sobre-hero); border-color: var(--sobre-hero); }
.pontos.falhou span { border-color: var(--atrasado-fundo); background: transparent; }
.teclado { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; width: 100%; }
.tecla { height: 60px; border-radius: 18px; background: var(--cartao); box-shadow: var(--sombra-leve); display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 700; color: var(--texto); }
.teclado .tecla[aria-label='Entrar com biometria'] { background: var(--chip); color: var(--sobre-chip); box-shadow: none; }
.teclado .tecla[aria-label='Apagar'] { background: transparent; box-shadow: none; }
.tecla:disabled { opacity: 0.5; }
.com-bio { display: flex; gap: 8px; }
.com-bio .entrada { flex: 1; }
.bio-mini { width: 52px; height: 52px; border-radius: 14px; border: 1px solid var(--borda); background: var(--cartao); display: flex; align-items: center; justify-content: center; color: var(--primaria); }
.oferta { display: flex; gap: 12px; padding: 14px; border-radius: 16px; background: var(--cartao); border: 1px solid var(--borda); }
.oferta input { width: 22px; height: 22px; accent-color: var(--primaria); flex-shrink: 0; margin-top: 2px; }
.oferta span { display: flex; flex-direction: column; gap: 2px; }
.oferta small { font-size: 13px; color: var(--apoio); }
.copias { display: flex; flex-direction: column; gap: 8px; }
.copia { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-height: 56px; padding: 0 14px; }
.copia b { font-size: 15px; font-weight: 750; }
.copia small { font-size: 12px; font-weight: 600; }
.arquivo { cursor: pointer; }
.assinatura { text-align: center; font-size: 12px; color: var(--apoio); }
.origem { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 68px; padding: 10px 14px; border-radius: 16px; background: var(--cartao); border: 1px solid var(--borda); cursor: pointer; }
.origem:focus-within { outline: 2px solid var(--primaria); outline-offset: 2px; }
.origem-texto { display: flex; flex-direction: column; gap: 2px; flex: 1; text-align: left; }
.origem-texto b { font-size: 15px; font-weight: 800; }
.origem-texto small { font-size: 12px; }
.dentro-nuvem { margin-left: 16px; width: auto; }
.texto { font-size: 15px; line-height: 21px; }
.conteudo { padding: 14px; display: flex; flex-direction: column; gap: 6px; }
.conteudo ul { margin: 0; padding-left: 18px; font-weight: 700; }
.conteudo small { font-size: 12px; line-height: 17px; }
.alerta-grave { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 18px; border-radius: 16px; border: 2px solid var(--atrasado); background: var(--atrasado-fundo); color: var(--atrasado); text-align: center; }
.alerta-grave b { font-size: 17px; }
.passos { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 10px; font-size: 15px; line-height: 21px; }
</style>
