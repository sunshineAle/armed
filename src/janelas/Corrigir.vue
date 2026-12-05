<script setup>
// "Corrigir quantidade" rápido (anotação 11): o mesmo número em todo lugar, sem abrir o cadastro inteiro.
import { ref } from 'vue'
import { remedioPor, corrigirQuantidade } from '../nucleo/dados.js'
import { forma, numero, nomeCompleto } from '../nucleo/formas.js'
import { fechar, avisar } from '../nucleo/ui.js'
import Janela from '../componentes/Janela.vue'
import Icone from '../componentes/Icone.vue'

const props = defineProps({ id: String })
const r = remedioPor(props.id)
const varios = forma(r?.forma || 'comprimido').varios
const qtd = ref(r?.estoque?.tipo === 'contado' ? r.estoque.qtd : 0)
const mexer = (d) => { qtd.value = Math.max(Math.round((Number(qtd.value || 0) + d) * 100) / 100, 0) }
function salvar() {
  corrigirQuantidade(r.id, qtd.value)
  fechar(); avisar(`${nomeCompleto(r)}: ${numero(Number(qtd.value))} ${varios} em casa`)
}
</script>

<template>
  <Janela titulo="Corrigir quantidade" sair="Fechar">
    <template v-if="r">
      <p class="texto"><b>{{ nomeCompleto(r) }}</b>. Conte o que tem em casa agora.</p>
      <div class="contador">
        <button type="button" class="passo" aria-label="Menos um" @click="mexer(-1)"><Icone nome="menos" :tam="22" :traco="2" /></button>
        <label class="entrada grande-num"><input v-model="qtd" type="number" min="0" step="0.5" class="num" aria-label="Quantidade em casa" @keyup.enter="salvar"><span class="unidade">{{ varios }}</span></label>
        <button type="button" class="passo" aria-label="Mais um" @click="mexer(1)"><Icone nome="mais" :tam="22" :traco="2" /></button>
      </div>
      <p v-if="r.estoque?.lotes?.length" class="nota">Se diminuir, sai primeiro da caixa que vence antes.</p>
    </template>
    <template #pe>
      <button type="button" class="botao suave grande cresce" @click="fechar()">Cancelar</button>
      <button v-if="r" type="button" class="botao cheio grande cresce" @click="salvar">Salvar</button>
    </template>
  </Janela>
</template>

<style scoped>
.texto { font-size: 15px; line-height: 21px; }
.contador { display: flex; align-items: center; gap: 10px; }
.passo { width: 52px; height: 52px; border-radius: 16px; background: var(--chip); color: var(--sobre-chip); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.grande-num { flex: 1; }
.grande-num input { font-size: 22px; text-align: center; }
.nota { font-size: 13px; color: var(--apoio); }
</style>
