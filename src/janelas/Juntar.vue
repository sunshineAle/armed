<script setup>
// Juntar repetidos (anotação 11): o app nunca junta sozinho. A pessoa vê os dois e escolhe a quantidade que fica.
import { ref, computed } from 'vue'
import { remedioPor, juntarRemedios } from '../nucleo/dados.js'
import { forma, numero, nomeCompleto } from '../nucleo/formas.js'
import { fechar, avisar } from '../nucleo/ui.js'
import Janela from '../componentes/Janela.vue'
import Icone from '../componentes/Icone.vue'

const props = defineProps({ ficaId: String, saiId: String })
const fica = remedioPor(props.ficaId)
const sai = remedioPor(props.saiId)
const TIPO = { tratamento: 'em tratamento', sos: 'se precisar', guardado: 'guardado, sem tratamento' }
const qtdDe = (r) => (r?.estoque?.tipo === 'contado' ? r.estoque.qtd : null)
const varios = forma(fica?.forma || 'comprimido').varios
const contado = computed(() => qtdDe(fica) !== null || qtdDe(sai) !== null)
const opcoes = computed(() => {
  const a = qtdDe(fica) ?? 0; const b = qtdDe(sai) ?? 0
  return [
    { id: 'soma', nome: `Somar: ${numero(Math.round((a + b) * 100) / 100)} ${varios}`, apoio: 'Os dois cadastros eram caixas diferentes' },
    { id: 'fica', nome: `Ficar com ${numero(a)} ${varios}`, apoio: `O número do cadastro ${TIPO[fica.tipo]}` },
    { id: 'sai', nome: `Ficar com ${numero(b)} ${varios}`, apoio: `O número do cadastro ${TIPO[sai.tipo]}` },
  ]
})
const escolha = ref('soma')
function juntar() {
  juntarRemedios(fica.id, sai.id, escolha.value)
  fechar(); avisar(`${nomeCompleto(fica)}: agora é um cadastro só`)
}
</script>

<template>
  <Janela titulo="Parecem o mesmo remédio" sair="Fechar">
    <template v-if="fica && sai">
      <p class="texto">Você tem dois cadastros com o mesmo nome e a mesma concentração. Juntar deixa um só, com um estoque só.</p>
      <div class="dois">
        <div v-for="r in [fica, sai]" :key="r.id" class="um">
          <span class="quadro-icone pequeno"><Icone :nome="r.forma" :tam="18" /></span>
          <span class="um-texto"><b>{{ nomeCompleto(r) }}</b><small class="num">{{ TIPO[r.tipo] }} · {{ qtdDe(r) !== null ? `${numero(qtdDe(r))} ${varios}` : 'sem quantidade anotada' }}</small></span>
        </div>
      </div>
      <template v-if="contado">
        <span class="titulo-campo">Qual quantidade fica?</span>
        <div class="opcoes-lista" role="radiogroup" aria-label="Qual quantidade fica">
          <button v-for="o in opcoes" :key="o.id" type="button" role="radio" class="opcao-linha" :aria-checked="escolha === o.id" @click="escolha = o.id">
            <span class="bolinha" aria-hidden="true"></span>
            <span class="um-texto"><b class="num">{{ o.nome }}</b><small>{{ o.apoio }}</small></span>
          </button>
        </div>
      </template>
      <p class="nota">Fica o cadastro {{ TIPO[fica.tipo] }}, com os horários dele. O histórico do outro passa para este.</p>
    </template>
    <p v-else class="texto">Um dos cadastros não existe mais.</p>
    <template #pe>
      <button type="button" class="botao suave grande cresce" @click="fechar()">Agora não</button>
      <button v-if="fica && sai" type="button" class="botao cheio grande cresce" @click="juntar">Juntar</button>
    </template>
  </Janela>
</template>

<style scoped>
.texto { font-size: 15px; line-height: 21px; }
.dois { display: flex; flex-direction: column; gap: 8px; }
.um { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 16px; background: var(--cartao-2); }
.um-texto { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.um-texto small { font-size: 13px; color: var(--apoio); }
.opcoes-lista { display: flex; flex-direction: column; gap: 8px; }
.opcao-linha { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 14px; border-radius: 16px; border: 1.5px solid var(--borda); }
.opcao-linha[aria-checked='true'] { border-color: var(--primaria); background: var(--chip); }
.bolinha { width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--apoio); flex-shrink: 0; }
.opcao-linha[aria-checked='true'] .bolinha { border: 6px solid var(--primaria); }
.nota { font-size: 13px; color: var(--apoio); }
</style>
