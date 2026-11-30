<script setup>
// Janela que sobe de baixo. Fecha arrastando para baixo (só a janela se move, nunca a página),
// tocando fora ou com Esc. No celular não tem "Cancelar" no topo; no PC aparece um X.
// "Voltar" continua no topo quando a janela tem um passo anterior (ex.: backup).
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { fechar } from '../nucleo/ui.js'
import Icone from './Icone.vue'

const props = defineProps({ titulo: String, sair: { type: String, default: 'Fechar' }, aoFechar: Function })
const sai = () => (props.aoFechar ? props.aoFechar() : fechar())
const caixa = ref(null)
const corpo = ref(null)
const tecla = (e) => { if (e.key === 'Escape') sai() }

// Arrastar para fechar (toque): começa quando o conteúdo está no topo e o dedo desce.
const FECHA_COM = 110
let y0 = 0, t0 = 0, dy = 0, arrastando = false, podeArrastar = false
const ehCampo = (el) => !!el?.closest?.('input, textarea, select, [contenteditable]')
function inicio(e) {
  if (e.touches.length !== 1 || ehCampo(e.target)) { podeArrastar = false; return }
  y0 = e.touches[0].clientY; t0 = Date.now(); dy = 0; arrastando = false
  podeArrastar = !corpo.value || corpo.value.scrollTop <= 0 || !corpo.value.contains(e.target)
}
function move(e) {
  if (!podeArrastar) return
  const d = e.touches[0].clientY - y0
  if (!arrastando) {
    if (d > 8) arrastando = true
    else if (d < -4) { podeArrastar = false; return }
    else return
  }
  e.preventDefault()
  dy = Math.max(0, d)
  caixa.value.style.transition = 'none'
  caixa.value.style.transform = `translateY(${dy}px)`
}
function fim() {
  if (!arrastando) return
  arrastando = false
  const rapido = dy > 40 && dy / Math.max(Date.now() - t0, 1) > 0.6
  caixa.value.style.transition = 'transform 0.2s ease-out'
  if (dy > FECHA_COM || rapido) {
    caixa.value.style.transform = 'translateY(100%)'
    setTimeout(sai, 160)
  } else {
    caixa.value.style.transform = ''
  }
}
onMounted(() => {
  document.addEventListener('keydown', tecla)
  caixa.value?.focus()
  caixa.value?.addEventListener('touchmove', move, { passive: false })
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', tecla)
  caixa.value?.removeEventListener('touchmove', move)
})
</script>

<template>
  <div class="veu" @click.self="sai()">
    <div ref="caixa" class="janela" role="dialog" aria-modal="true" :aria-label="titulo" tabindex="-1"
      @touchstart.passive="inicio" @touchend="fim" @touchcancel="fim">
      <span class="puxador" aria-hidden="true"></span>
      <slot v-if="$slots.topo" name="topo" />
      <div v-else class="janela-topo">
        <button v-if="sair === 'Voltar'" type="button" class="voltar" @click="sai()"><Icone nome="direita" :tam="18" :traco="2" style="transform: rotate(180deg)" />Voltar</button>
        <span v-else class="lado"></span>
        <h2>{{ titulo }}</h2>
        <button type="button" class="fechar-x" :aria-label="sair === 'Voltar' ? 'Fechar' : sair" @click="sai()"><Icone nome="fechar" :tam="20" :traco="2" /></button>
      </div>
      <div ref="corpo" class="janela-corpo"><slot /></div>
      <div v-if="$slots.pe" class="janela-pe"><slot name="pe" /></div>
    </div>
  </div>
</template>
