<script setup>
// Ajustes numa página só, em blocos (padrao-montagem-de-apps.md, seção 3). Sem "Apoie o desenvolvedor" (app será vendido).
import { ref, onMounted } from 'vue'
import { computed } from 'vue'
import { estado, apagarTudo, hoje, agoraMin, relogio } from '../nucleo/dados.js'
import { diasSemBackup, INTERVALOS } from '../nucleo/backup.js'
import { nuvem, nuvemDisponivel, prepararNuvem, conectarNuvem, desconectarNuvem, esquecerNuvem } from '../nucleo/nuvem/index.js'
import { acesso, apagarAcesso, bloquear, minutosAutoBloqueio, definirAutoBloqueio, biometriaSuportada, ativarBiometria, desativarBiometria } from '../nucleo/acesso.js'
import { diaComSituacao } from '../nucleo/motor.js'
import { permEstado, pedirPermissao, notificar } from '../nucleo/avisos.js'
import { ui, avisar, irPara, abrir } from '../nucleo/ui.js'
import { horaDe, dataCurta } from '../nucleo/tempo.js'
import { TEMAS, MODOS } from '../nucleo/temas.js'
import HeroFolhas from '../componentes/HeroFolhas.vue'
import { instalacao, instalarApp, ehApple } from '../nucleo/instalacao.js'
import Icone from '../componentes/Icone.vue'
import { nativo, atualizacao, procurarAtualizacao, baixarAtualizacao } from '../nucleo/nativo.js'
import { VERSAO } from '../config.js'

const perm = permEstado
const confirma = ref('')
const auto = ref(minutosAutoBloqueio())
const mudarAuto = (m) => { auto.value = m; definirAutoBloqueio(m) }
const DESTINO = { arquivo: 'baixado no aparelho', compartilhado: 'enviado para outro app', google: 'no Google Drive' }
const erroNuvem = ref('')
const bioOk = ref(false)
const erroBio = ref('')
onMounted(async () => { bioOk.value = await biometriaSuportada() })
async function alternarBio() {
  erroBio.value = ''
  try { acesso.biometria ? await desativarBiometria() : await ativarBiometria() } catch (e) { erroBio.value = e.message }
}
onMounted(() => { if (nuvemDisponivel() && nuvem.conectado) prepararNuvem() })
async function conectar() {
  erroNuvem.value = ''
  try { await conectarNuvem(); avisar('Google Drive conectado') } catch (e) { if (e.codigo !== 'cancelado') erroNuvem.value = e.message }
}
const ultimoBackup = computed(() => {
  const d = diasSemBackup(estado.backup?.ultimo, relogio.agora)
  if (d === null) return 'Nunca'
  return d === 0 ? 'Hoje' : d === 1 ? 'Ontem' : `Há ${d} dias`
})
const quandoBackup = computed(() => {
  const u = estado.backup?.ultimo
  if (!u) return 'Ainda não tem backup neste aparelho'
  const d = new Date(u)
  const onde = estado.backup.ultimoDestino === 'google' ? 'Google Drive' : estado.backup.ultimoDestino ? 'Arquivo' : ''
  return [onde, `${dataCurta(d.toISOString().slice(0, 10))}, ${horaDe(d).replace(':', 'h')}`].filter(Boolean).join(' · ')
})
const intervaloNome = computed(() => INTERVALOS.find((i) => i.id === estado.backup.intervalo)?.rotulo || '')
const temaAtual = computed(() => estado.prefs.tema || 'ervas')
const TEXTO = { granted: 'Ligadas', denied: nativo ? 'Bloqueadas no Android' : 'Bloqueadas no navegador', default: 'Desligadas', unsupported: 'Este navegador não tem notificações' }
async function ligar() {
  perm.value = await pedirPermissao()
  if (perm.value === 'granted') notificar(horaDe(new Date()), [{ tipo: 'rot', titulo: 'Notificações ligadas' }])
}
function testarAlarme() {
  const doDia = diaComSituacao(estado, hoje.value, hoje.value, agoraMin.value).filter((o) => o.tipo === 'rem')
  const item = doDia.find((o) => !o.registro) || doDia[0]
  if (!item) { avisar('Cadastre um remédio com horário para hoje e teste de novo'); return }
  ui.alarme = { data: hoje.value, hora: item.hora }
}
function zerar() { apagarAcesso(); esquecerNuvem(); apagarTudo(); confirma.value = ''; ui.janelas = []; ui.liberado = false }
const AVISOS_VAL = [{ nome: '60 e 15 dias', dias: [60, 15] }, { nome: '30 e 7 dias', dias: [30, 7] }, { nome: '15 e 3 dias', dias: [15, 3] }, { nome: 'Não avisar', dias: [] }]
</script>

<template>
  <header class="cabeca">
    <h1>Ajustes</h1>
    <button v-if="!instalacao.instalado" type="button" class="pilula" @click="instalarApp()"><Icone nome="baixar" :tam="16" :traco="2" />{{ ehApple() ? 'Como instalar' : 'Instalar aplicativo' }}</button>
  </header>

  <section class="hero backup-hero">
    <HeroFolhas />
    <div class="backup-topo">
      <div><span class="hero-rotulo">Último backup</span><strong class="hero-titulo">{{ ultimoBackup }}</strong></div>
      <span v-if="intervaloNome" class="chip">{{ estado.backup.intervalo === 'desligado' ? 'Sem lembrete' : `Lembrete: ${intervaloNome.toLowerCase()}` }}</span>
    </div>
    <span class="hero-sub">{{ quandoBackup }}</span>
    <div class="linha-botoes">
      <button type="button" class="botao cheio cresce" @click="abrir('backup', { modo: 'fazer' })">Fazer backup</button>
      <button type="button" class="botao contorno" @click="abrir('backup', { modo: 'restaurar' })">Restaurar</button>
    </div>
  </section>

  <section class="bloco lista-bloco">
    <h3>Onde fica o backup</h3>
    <template v-if="nuvemDisponivel()">
      <button v-if="nuvem.conectado" type="button" class="linha" @click="abrir('copias')">
        <span class="quadro-icone pequeno"><Icone nome="nuvem" :tam="18" /></span>
        <span class="linha-texto"><b>Google Drive</b><small>{{ nuvem.precisaReconectar ? 'Precisa reconectar' : 'Conectado · ver as cópias guardadas' }}</small></span>
        <Icone nome="direita" :tam="18" class="seta" />
      </button>
      <div v-else class="linha">
        <span class="quadro-icone pequeno"><Icone nome="nuvem" :tam="18" /></span>
        <span class="linha-texto"><b>Google Drive</b><small>Não conectado</small></span>
      </div>
      <div class="linha-botoes">
        <button v-if="!nuvem.conectado || nuvem.precisaReconectar" type="button" class="botao suave cresce" :disabled="nuvem.ocupado" @pointerdown="prepararNuvem()" @click="conectar">{{ nuvem.ocupado ? 'Conectando…' : (nuvem.conectado ? 'Reconectar' : 'Conectar o Google Drive') }}</button>
        <button v-if="nuvem.conectado" type="button" class="botao nao cresce" @click="desconectarNuvem()">Desconectar</button>
      </div>
      <p v-if="erroNuvem" class="erro" role="alert">{{ erroNuvem }}</p>
      <p class="nota">As cópias ficam numa área oculta do seu Drive, que só este app enxerga. Ficam até 4, e cada envio é baixado de volta e conferido. Por enquanto a conexão é a mesma do Dagda Capital, então a tela do Google mostra esse nome.</p>
    </template>
    <button type="button" class="linha" @click="abrir('backup', { modo: 'fazer' })">
      <span class="quadro-icone pequeno"><Icone nome="arquivo" :tam="18" /></span>
      <span class="linha-texto"><b>Arquivo deste aparelho</b><small>Salvar ou abrir um arquivo .airmed</small></span>
      <Icone nome="direita" :tam="18" class="seta" />
    </button>
    <label class="linha">
      <span class="quadro-icone pequeno"><Icone nome="lembrar" :tam="18" /></span>
      <span class="linha-texto"><b>Lembrar de fazer backup</b></span>
      <select v-model="estado.backup.intervalo" class="escolha" aria-label="Lembrar de fazer backup">
        <option v-for="i in INTERVALOS" :key="i.id" :value="i.id">{{ i.rotulo }}</option>
      </select>
    </label>
    <p class="nota">O backup é um arquivo trancado. Ele abre com a sua senha de acesso ou com o código de recuperação.</p>
  </section>

  <section class="bloco">
    <div class="titulo-linha">
      <h3>Aparência</h3>
    </div>
    <div class="segmento pequeno dentro-bloco" role="radiogroup" aria-label="Claro ou escuro">
      <button v-for="m in MODOS" :key="m.id" type="button" role="radio" :aria-checked="estado.prefs.modo === m.id" @click="estado.prefs.modo = m.id">{{ m.nome }}</button>
    </div>
    <div class="temas" role="radiogroup" aria-label="Tema">
      <button v-for="t in TEMAS" :key="t.id" type="button" role="radio" class="tema" :aria-checked="temaAtual === t.id" @click="estado.prefs.tema = t.id">
        <span class="amostra" aria-hidden="true"><i :style="{ background: t.amostra[0] }"></i><i :style="{ background: t.amostra[1] }"></i></span>
        <span>{{ t.nome }}</span>
        <span v-if="temaAtual === t.id" class="marcado"><Icone nome="feito" :tam="11" :traco="3" /></span>
      </button>
    </div>
  </section>

  <section class="bloco lista-bloco">
    <h3>Notificações e alarme</h3>
    <div class="linha">
      <span class="quadro-icone pequeno"><Icone nome="sino" :tam="18" /></span>
      <span class="linha-texto"><b>Notificações</b><small>{{ TEXTO[perm] }}{{ perm === 'granted' ? ' neste aparelho' : '' }}</small></span>
      <button v-if="perm === 'default'" type="button" class="botao suave pequeno" @click="ligar">Ligar</button>
    </div>
    <label class="linha" style="cursor:pointer">
      <span class="quadro-icone pequeno"><Icone nome="som" :tam="18" /></span>
      <span class="linha-texto"><b>Som e vibração do alarme</b><small>Toca e vibra até você responder</small></span>
      <input v-model="estado.prefs.som" type="checkbox" class="interruptor">
    </label>
    <label class="linha" style="cursor:pointer">
      <span class="quadro-icone pequeno"><Icone nome="capsula" :tam="18" /></span>
      <span class="linha-texto"><b>Nome do remédio na notificação</b><small>Desligado, aparece só "Lembrete" na tela bloqueada</small></span>
      <input v-model="estado.prefs.nomeNaNotificacao" type="checkbox" class="interruptor">
    </label>
    <div class="linha validade-linha">
      <span class="quadro-icone pequeno"><Icone nome="agenda" :tam="18" /></span>
      <span class="linha-texto"><b>Aviso de validade</b><small>Quando avisar antes de um remédio vencer</small></span>
    </div>
    <div class="segmento pequeno" role="radiogroup" aria-label="Aviso de validade">
      <button v-for="o in AVISOS_VAL" :key="o.nome" type="button" role="radio" :aria-checked="String(estado.prefs.avisosValidade ?? [30, 7]) === String(o.dias)" @click="estado.prefs.avisosValidade = [...o.dias]">{{ o.nome }}</button>
    </div>
    <button type="button" class="botao suave" @click="testarAlarme">Ver como é o alarme</button>
    <p class="nota">{{ nativo ? 'No app Android, o lembrete toca na hora mesmo com o app fechado e o celular bloqueado.' : 'O alarme toca e vibra com o Airmed aberto na tela. Com o app fechado ou o celular bloqueado, o navegador não deixa tocar: sai só a notificação, e só se o app ainda estiver aberto em segundo plano. O alarme de verdade, com o celular bloqueado, vem com o app Android.' }}</p>
  </section>

  <section class="bloco lista-bloco">
    <div class="titulo-linha"><h3>Acesso e segurança</h3><span class="miudo">Entrada de {{ acesso.apelido || 'você' }} · {{ acesso.pin ? 'PIN' : 'senha' }}</span></div>
    <button type="button" class="linha" @click="abrir('seguranca', { modo: 'apelido' })">
      <span class="quadro-icone pequeno"><Icone nome="pessoal" :tam="18" /></span>
      <span class="linha-texto"><b>Apelido</b><small>{{ acesso.apelido || 'Sem apelido' }}</small></span>
      <Icone nome="direita" :tam="18" class="seta" />
    </button>
    <button type="button" class="linha" @click="abrir('seguranca', { modo: 'senha' })">
      <span class="quadro-icone pequeno"><Icone nome="cadeado" :tam="18" /></span>
      <span class="linha-texto"><b>Trocar {{ acesso.pin ? 'PIN ou senha' : 'senha ou PIN' }}</b><small>Pede {{ acesso.pin ? 'o PIN' : 'a senha' }} atual</small></span>
      <Icone nome="direita" :tam="18" class="seta" />
    </button>
    <button type="button" class="linha" @click="abrir('seguranca', { modo: 'chave' })">
      <span class="quadro-icone pequeno"><Icone nome="chave" :tam="18" /></span>
      <span class="linha-texto"><b>Código de recuperação</b><small>{{ acesso.recPendente ? 'Falta guardar' : 'Guardado · ver o atual ou gerar um novo' }}</small></span>
      <Icone nome="direita" :tam="18" class="seta" />
    </button>
    <label v-if="bioOk" class="linha" style="cursor:pointer">
      <span class="quadro-icone pequeno"><Icone nome="digital" :tam="18" /></span>
      <span class="linha-texto"><b>Desbloquear com biometria</b><small>{{ acesso.pin ? 'O PIN' : 'A senha' }} continua valendo</small></span>
      <input type="checkbox" class="interruptor" :checked="acesso.biometria" @click.prevent="alternarBio">
    </label>
    <p v-if="erroBio" class="erro" role="alert">{{ erroBio }}</p>
    <div class="linha sem-toque">
      <span class="quadro-icone pequeno"><Icone nome="relogio" :tam="18" /></span>
      <span class="linha-texto"><b>Bloqueio automático</b><small>Depois de ficar fora do app por</small></span>
    </div>
    <div class="segmento pequeno dentro-bloco" role="radiogroup" aria-label="Bloqueio automático">
      <button v-for="o in [[1, '1 min'], [5, '5 min'], [15, '15 min'], [0, 'Nunca']]" :key="o[0]" type="button" role="radio" :aria-checked="auto === o[0]" @click="mudarAuto(o[0])">{{ o[1] }}</button>
    </div>
    <div class="linha-botoes">
      <button type="button" class="botao suave cresce" @click="bloquear()"><Icone nome="cadeado" :tam="18" />Bloquear agora</button>
      <button type="button" class="botao perigo cresce" @click="confirma = 'zerar'"><Icone nome="lixeira" :tam="18" />Apagar dados</button>
    </div>
    <div v-if="confirma" class="confirma">
      <p><strong>Apagar tudo?</strong> O que está cadastrado neste aparelho será apagado, junto com a senha, a biometria e o código de recuperação. Se quiser guardar, faça um backup antes.</p>
      <div class="linha-botoes">
        <button type="button" class="botao nao cresce" @click="confirma = ''">Manter</button>
        <button type="button" class="botao perigo cresce" @click="zerar()">Apagar</button>
      </div>
    </div>
    <p class="nota">Tudo fica guardado só neste aparelho. Nada é enviado para servidor.</p>
  </section>

  <section v-if="nativo" class="bloco lista-bloco">
    <h3>Atualização</h3>
    <div class="linha sem-toque">
      <span class="quadro-icone pequeno"><Icone nome="baixar" :tam="18" /></span>
      <span class="linha-texto">
        <b>{{ atualizacao.nova ? `Versão nova: ${atualizacao.nova.versao}${atualizacao.nova.teste ? ' de teste' : ''} (montagem ${atualizacao.nova.codigo})` : 'Versão deste app' }}</b>
        <small class="num">{{ VERSAO }}{{ atualizacao.codigo ? ` · montagem ${atualizacao.codigo}` : '' }}</small>
      </span>
    </div>
    <button v-if="atualizacao.nova" type="button" class="botao cheio" @click="baixarAtualizacao">Baixar e atualizar</button>
    <button v-else type="button" class="botao suave" :disabled="atualizacao.procurando" @click="procurarAtualizacao">{{ atualizacao.procurando ? 'Procurando…' : 'Procurar atualização' }}</button>
    <p v-if="atualizacao.emDia" class="nota forte" role="status">Você já tem a versão mais nova.</p>
    <p v-if="atualizacao.erro" class="erro" role="alert">{{ atualizacao.erro }}</p>
    <label class="linha" style="cursor:pointer">
      <span class="quadro-icone pequeno"><Icone nome="info" :tam="18" /></span>
      <span class="linha-texto"><b>Receber versões de teste</b><small>Inclui as versões que ainda não foram para a principal</small></span>
      <input v-model="estado.prefs.versoesTeste" type="checkbox" class="interruptor" @change="atualizacao.nova = null; atualizacao.emDia = false">
    </label>
    <p class="nota">O download abre no navegador. Depois, toque no arquivo e em "Atualizar": seus dados continuam no aparelho.</p>
  </section>

  <section class="sobre">
    <p class="nota">O Airmed é um organizador e lembrete. Ele não indica, não calcula e não bloqueia dose, e não substitui a orientação do seu médico ou da bula.</p>
    <p class="nota versao">Versão de teste {{ VERSAO }}{{ nativo ? ' · Android' : '' }} · um projeto <strong>Alt Design Creative</strong></p>
  </section>
</template>

<style scoped>
.backup-topo { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.backup-topo > div { display: flex; flex-direction: column; gap: 2px; }
.backup-topo .chip { white-space: normal; text-align: center; padding: 6px 12px; }
.backup-hero .linha-botoes { flex-wrap: nowrap; margin-top: 4px; }
.lista-bloco { gap: 4px; }
.bloco h3 { font-size: 16px; font-weight: 800; padding-bottom: 4px; }
.titulo-linha { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.linha { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; text-align: left; }
.linha.sem-toque { min-height: 48px; }
.linha-texto { display: flex; flex-direction: column; gap: 1px; flex: 1; min-width: 0; }
.linha-texto b { font-size: 15px; font-weight: 800; }
.linha-texto small { font-size: 12px; color: var(--apoio); }
.seta { color: var(--apoio); flex-shrink: 0; }
.escolha { border: 0; background: transparent; font-weight: 800; color: var(--primaria); text-align: right; max-width: 45%; min-height: 44px; }
.interruptor { appearance: none; -webkit-appearance: none; width: 50px; height: 30px; border-radius: 15px; background: var(--borda); position: relative; flex-shrink: 0; cursor: pointer; transition: background 0.15s; margin: 0; }
.interruptor::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 12px; background: var(--cartao); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); transition: transform 0.15s; }
.interruptor:checked { background: var(--primaria); }
.interruptor:checked::after { transform: translateX(20px); }
@media (prefers-reduced-motion: reduce) { .interruptor, .interruptor::after { transition: none; } }
.botao.pequeno { min-height: 40px; padding: 0 14px; font-size: 14px; flex-shrink: 0; }
.botao.nao { background: var(--cartao-2); color: var(--apoio); }
.temas { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.tema { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; min-height: 76px; padding: 10px 4px; border-radius: 18px; background: var(--cartao-2); border: 2px solid transparent; font-size: 12px; font-weight: 700; text-align: center; line-height: 14px; }
.tema[aria-checked='true'] { border-color: var(--primaria); background: var(--cartao); }
.amostra { display: flex; }
.amostra i { width: 22px; height: 22px; border-radius: 11px; border: 2px solid var(--cartao); }
.amostra i + i { margin-left: -8px; }
.marcado { position: absolute; top: 6px; right: 6px; width: 18px; height: 18px; border-radius: 9px; background: var(--primaria); color: var(--sobre-primaria); display: flex; align-items: center; justify-content: center; }
.confirma { display: flex; flex-direction: column; gap: 12px; padding: 14px; border-radius: 16px; background: var(--cartao-2); font-size: 14px; }
.sobre { display: flex; flex-direction: column; gap: 8px; padding: 4px 6px 0; }
.versao { text-align: center; }
</style>
