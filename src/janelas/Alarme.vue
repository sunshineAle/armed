<script setup>
// Alarme dentro do app, no tema que a pessoa escolheu.
// O alarme em tela cheia com o celular bloqueado só existe na capa Android.
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { tocarAlarme, pararAlarme, somPronto, destravarSom } from '../nucleo/som.js'
import { estado, hoje, agoraMin, marcar, desfazer, adiar } from '../nucleo/dados.js'
import { diaComSituacao, fimDaJanela } from '../nucleo/motor.js'
import { deMin, horaCurta, horaReal, dataLonga, minutos, duracao } from '../nucleo/tempo.js'
import { ui, avisar } from '../nucleo/ui.js'
import { iconeCategoria } from '../componentes/icones.js'
import Icone from '../componentes/Icone.vue'
import Roseta from '../componentes/Roseta.vue'
import HeroFolhas from '../componentes/HeroFolhas.vue'

const props = defineProps({ data: String, hora: String })
const itens = computed(() => diaComSituacao(estado, props.data, hoje.value, agoraMin.value)
  .filter((i) => i.hora === props.hora && !(i.tipo === 'rot' && i.nivel === 'marcar')))
const pendentes = computed(() => itens.value.filter((i) => !i.registro))
const soRemedios = computed(() => itens.value.every((i) => i.tipo === 'rem'))
const fimMin = computed(() => {
  const fins = pendentes.value.map(fimDaJanela).filter((f) => f !== null)
  return fins.length ? Math.min(...fins) : null
})
const janela = computed(() => (fimMin.value === null ? '' : fimMin.value >= 1440 ? 'o fim do dia' : horaCurta(deMin(fimMin.value))))
const anotado = computed(() => (fimMin.value === null ? '' : duracao(fimMin.value - minutos(props.hora))))
// Toca e vibra até a primeira resposta. Sem toque anterior na tela, o navegador não deixa sair som: aí aparece o aviso.
const mudo = ref(false)
onMounted(() => { if (estado.prefs.som) { tocarAlarme(); mudo.value = !somPronto() } })
onBeforeUnmount(pararAlarme)
function calar() { if (mudo.value) { destravarSom(); mudo.value = false } pararAlarme() }
const fechar = () => { ui.alarme = null }
function todos() { pendentes.value.forEach((i) => marcar(i, 'feito')) }
function adiar10() { adiar(props.data, props.hora, 10); fechar(); avisar('Adiado: lembro de novo em 10 min') }
function pular() { pendentes.value.forEach((i) => marcar(i, 'pulado')); fechar() }
const icone = (i) => (i.tipo === 'rot' ? iconeCategoria(i.categoria) : i.forma)
const verbo = (i) => (i.tipo === 'rot' ? 'Fiz' : i.verbo)
</script>

<template>
  <div class="alarme" role="alertdialog" aria-modal="true" :aria-label="`Lembrete das ${horaCurta(hora)}`" @pointerdown="calar">
    <div class="alarme-caixa">
      <div class="alarme-topo">
        <span class="marca"><Roseta :tam="20" />Airmed</span>
        <span class="data">{{ dataLonga(data) }}</span>
      </div>

      <section class="hero alarme-hero">
        <HeroFolhas />
        <span class="hero-rotulo">{{ soRemedios ? 'Hora do remédio' : 'Hora do lembrete' }}</span>
        <span class="num relogio">{{ hora }}</span>
        <strong class="alarme-titulo">{{ soRemedios ? 'Remédios' : 'Lembretes' }} das {{ horaCurta(hora) }}</strong>
        <button v-if="pendentes.length" type="button" class="botao cheio enorme" @click="todos">
          {{ pendentes.length === itens.length ? (itens.length > 1 ? (soRemedios ? 'Tomei todos' : 'Fiz todos') : verbo(itens[0])) : `Marcar os outros ${pendentes.length}` }}
        </button>
        <button v-else type="button" class="botao cheio enorme" @click="fechar"><Icone nome="feito" :tam="20" :traco="2.4" />Tudo certo nas {{ horaCurta(hora) }}</button>
      </section>

      <div class="cartao al-lista">
        <div v-for="i in itens" :key="i.chave" class="al-item">
          <span class="quadro-icone" :class="{ neutro: i.registro }"><Icone :nome="icone(i)" /></span>
          <span class="al-nome">
            <strong :class="{ riscado: i.registro?.estado === 'feito' }">{{ i.titulo }}</strong>
            <small v-if="i.registro?.estado === 'feito'" class="feito-em num"><span class="selo feito"><Icone nome="feito" :tam="11" :traco="3" /></span>{{ verbo(i) }} às {{ horaReal(i.registro.horaReal) }}</small>
            <small v-else-if="i.registro" class="apoio">Pulado</small>
            <small v-else class="apoio num">{{ i.detalhe }}</small>
          </span>
          <button v-if="!i.registro" type="button" class="botao suave" @click="marcar(i, 'feito')">{{ verbo(i) }}</button>
          <button v-else type="button" class="desfazer" @click="desfazer(i.chave)">Desfazer</button>
        </div>
      </div>

      <div v-if="janela" class="info-neutra">
        <Icone nome="info" :tam="18" :traco="1.6" />
        <span><b class="num">Você ainda pode {{ soRemedios ? 'tomar' : 'fazer' }} até {{ janela }}</b>
          <span class="num">Você anotou: {{ anotado }} depois do horário. Depois disso, o Airmed ainda deixa marcar "{{ soRemedios ? 'Tomei mais tarde' : 'Fiz mais tarde' }}".</span></span>
      </div>

      <span style="flex:1"></span>
      <template v-if="pendentes.length">
        <p class="nota repete num">Se adiar, vai lembrar de novo em 10 min.</p>
        <div class="linha-botoes">
          <button type="button" class="botao neutro grande cresce" @click="adiar10">Adiar 10 min</button>
          <button type="button" class="botao grande pular" @click="pular">Pular</button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.alarme { position: fixed; inset: 0; z-index: 80; background: var(--fundo); overflow-y: auto; }
.alarme-caixa { min-height: 100dvh; max-width: 480px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; padding: calc(20px + var(--topo-seguro)) 16px calc(24px + var(--base-segura)); }
.alarme-topo { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 32px; }
.marca { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 800; }
.data { font-size: 13px; font-weight: 600; color: var(--apoio); }
.alarme-hero { gap: 6px; padding: 22px 20px 20px; }
.relogio { font-size: 72px; line-height: 78px; font-weight: 800; letter-spacing: -0.04em; }
.alarme-titulo { font-size: 20px; font-weight: 800; margin-bottom: 10px; }
.enorme { min-height: 64px; border-radius: 20px; font-size: 19px; }
.al-lista { display: flex; flex-direction: column; }
.al-item { display: flex; align-items: center; gap: 12px; min-height: 76px; padding: 12px 14px; }
.al-item + .al-item { border-top: 1px solid var(--borda); }
.al-nome { display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0; }
.al-nome strong { font-size: 16px; font-weight: 800; overflow-wrap: anywhere; }
.al-nome small { font-size: 13px; font-weight: 600; }
.feito-em { display: flex; align-items: center; gap: 6px; color: var(--apoio); }
.feito-em .selo { width: 16px; height: 16px; }
.riscado { text-decoration: line-through; color: var(--apoio); }
.al-item .botao { min-width: 92px; }
.desfazer { min-height: 44px; padding: 0 12px; font-size: 14px; font-weight: 800; color: var(--primaria); }
.info-neutra { display: flex; gap: 10px; align-items: flex-start; padding: 14px 16px; border-radius: 20px; background: var(--cartao-2); font-size: 13px; line-height: 18px; }
.info-neutra svg { flex-shrink: 0; margin-top: 1px; }
.info-neutra b { display: block; font-size: 15px; font-weight: 800; margin-bottom: 2px; }
.repete { text-align: center; }
.pular { min-width: 132px; border: 1.5px solid var(--borda); color: var(--apoio); }
</style>
