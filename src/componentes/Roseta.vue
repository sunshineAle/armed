<script setup>
// Roseta de 7 (identidade-temas.md, seção 4): 7 folhas em volta de uma esfera de luz.
// Como gráfico da semana: folha cheia = 80% ou mais feito; meia folha = algo feito; vazia = nada feito;
// contorno tracejado só no dia de hoje. A situação vem pela forma, nunca pelo acento.
// Sem "semana", desenha o ícone (todas as folhas cheias, em degradê do tema).
import { computed } from 'vue'
import { DIAS_NOME } from '../nucleo/tempo.js'

const props = defineProps({ semana: Array, tam: { type: Number, default: 64 }, legenda: { type: Boolean, default: false }, sobre: { type: Boolean, default: false } })
const uid = `r${Math.random().toString(36).slice(2, 8)}`
const FOLHA = 'M0 0 C10 -9.6 10 -24 0 -32 C-10 -24 -10 -9.6 0 0Z'
const MEIA = 'M0 0 C5 -4.8 7.5 -10.8 7.5 -16.6 L-7.5 -16.6 C-7.5 -10.8 -5 -4.8 0 0Z'
const NOME = { cheio: 'cuidado', meio: 'meio cuidado', vazio: 'nada feito' }

const folhas = computed(() => Array.from({ length: 7 }, (_, i) => {
  const d = props.semana?.[i]
  return { rot: `rotate(${(i * 360 / 7).toFixed(2)} 60 60)`, estado: d ? d.estado : 'icone', hoje: !!d?.hoje }
}))
const descricao = computed(() => {
  if (!props.semana) return undefined
  return 'Semana: ' + props.semana.map((d, i) => `${DIAS_NOME[i]} ${d.futuro ? 'ainda não chegou' : NOME[d.estado]}${d.hoje ? ' (hoje, em aberto)' : ''}`).join('; ')
})
</script>

<template>
  <svg :width="tam" :height="tam" viewBox="0 0 120 120" :role="semana ? 'img' : undefined" :aria-label="descricao" :aria-hidden="semana ? undefined : 'true'">
    <defs>
      <radialGradient :id="`${uid}-luz`" cx="0.4" cy="0.35" r="0.7">
        <stop offset="0" style="stop-color: #FFFFFF" />
        <stop offset="0.5" style="stop-color: var(--acento)" />
        <stop offset="1" :style="`stop-color: ${sobre ? 'var(--acento)' : 'var(--primaria)'}`" />
      </radialGradient>
      <linearGradient :id="`${uid}-folha`" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" :style="`stop-color: ${sobre ? 'var(--chip)' : 'var(--primaria)'}`" />
        <stop offset="1" :style="`stop-color: ${sobre ? '#FFFFFF' : 'var(--acento)'}`" />
      </linearGradient>
    </defs>
    <g v-for="(f, i) in folhas" :key="i" :transform="f.rot">
      <path v-if="f.estado === 'icone'" transform="translate(60 47)" :d="FOLHA" :fill="`url(#${uid}-folha)`" />
      <path v-else-if="f.estado === 'cheio'" transform="translate(60 47)" :d="FOLHA" fill="var(--primaria)"
        :stroke="f.hoje ? 'var(--primaria)' : 'none'" stroke-width="1.6" />
      <template v-else-if="f.estado === 'meio'">
        <path transform="translate(60 47)" :d="FOLHA"  fill="none" stroke="var(--primaria)" stroke-width="1.6" :stroke-dasharray="f.hoje ? '3 2' : 'none'" />
        <path transform="translate(60 47)" :d="MEIA" fill="var(--primaria)" />
      </template>
      <path v-else transform="translate(60 47)" :d="FOLHA" :fill="f.hoje ? 'none' : 'var(--vazio)'"
        :stroke="f.hoje ? 'var(--apoio)' : 'none'" stroke-width="1.6" stroke-dasharray="3 2" />
    </g>
    <circle cx="60" cy="60" r="12" :fill="`url(#${uid}-luz)`" />
  </svg>
  <div v-if="legenda && semana" class="roseta-legenda" aria-hidden="true">
    <span><svg width="9" height="13" viewBox="-11 -33 22 34"><path :d="FOLHA" fill="var(--primaria)" /></svg>cuidado</span>
    <span><svg width="9" height="13" viewBox="-11 -33 22 34"><path :d="FOLHA" fill="none" stroke="var(--primaria)" stroke-width="2.4" /><path :d="MEIA" fill="var(--primaria)" /></svg>meio</span>
    <span><svg width="9" height="13" viewBox="-11 -33 22 34"><path :d="FOLHA" fill="none" stroke="var(--apoio)" stroke-width="2.4" stroke-dasharray="4 3" /></svg>hoje</span>
  </div>
</template>

<style scoped>
.roseta-legenda { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 10px; font-size: 11px; font-weight: 700; color: var(--apoio); }
.roseta-legenda span { display: inline-flex; align-items: center; gap: 3px; }
</style>
