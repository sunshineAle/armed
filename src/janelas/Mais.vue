<script setup>
// Janela do "+": folha que sobe de baixo. Três blocos do mesmo peso (a pergunta é neutra).
import { computed } from 'vue'
import { estado, tomarSOS, desfazer, relogio } from '../nucleo/dados.js'
import { sosInfo } from '../nucleo/motor.js'
import { abrir, fechar, avisar } from '../nucleo/ui.js'
import { horaReal } from '../nucleo/tempo.js'
import { forma, doseTexto, numero, nomeCompleto } from '../nucleo/formas.js'
import Janela from '../componentes/Janela.vue'
import Icone from '../componentes/Icone.vue'

const sos = computed(() => estado.remedios.filter((r) => r.tipo === 'sos'))
const trocar = (nome, props) => { fechar(); abrir(nome, props) }
function tomei(r) {
  const g = tomarSOS(r)
  fechar()
  avisar(`${nomeCompleto(r)}: ${forma(r.forma).verbo.toLowerCase()} às ${horaReal(g.horaReal)}`, { nome: 'Desfazer', fazer: () => desfazer(g.chave) })
}
const OPCOES = [
  { id: 'rem', nome: 'Remédio', texto: 'Um remédio com horário, dose e estoque.', icone: 'capsula', abre: ['remedio', { modo: 'tratamento' }] },
  { id: 'rot', nome: 'Rotina', texto: 'Um hábito ou tarefa que se repete.', icone: 'corpo', abre: ['rotina'] },
  { id: 'sos', nome: 'SOS', texto: 'Um remédio de quando precisar, sem horário.', icone: 'relogio', abre: ['remedio', { modo: 'sos' }] },
]
</script>

<template>
  <Janela titulo="Adicionar">
    <template #topo>
      <div class="mais-topo">
        <div><small>Adicionar</small><h2>Remédio, Rotina ou SOS?</h2></div>
        <button type="button" class="fechar" aria-label="Fechar" @click="fechar()"><Icone nome="fechar" :tam="20" :traco="2" /></button>
      </div>
    </template>
    <button v-for="o in OPCOES" :key="o.id" type="button" class="bloco opcao-grande" @click="trocar(...o.abre)">
      <span class="quadro-icone grande"><Icone :nome="o.icone" :tam="24" /></span>
      <span class="opcao-texto"><b>{{ o.nome }}</b><small>{{ o.texto }}</small></span>
      <Icone nome="direita" :tam="18" :traco="1.8" class="seta" />
    </button>
    <div v-if="sos.length" class="grupo">
      <span class="rotulo">Tomei um SOS agora</span>
      <div v-for="r in sos" :key="r.id" class="bloco sos">
        <div class="sos-linha">
          <button type="button" class="sos-abre" :aria-label="`Abrir ${nomeCompleto(r)} (editar ou apagar)`" @click="trocar('remedio', { id: r.id })">
            <span class="quadro-icone pequeno"><Icone :nome="r.forma" :tam="18" /></span>
            <span class="sos-texto"><strong>{{ nomeCompleto(r) }}</strong><small class="apoio num">{{ doseTexto(r.dose ?? 1, r.forma) }}<template v-if="r.estoque?.tipo === 'contado'"> · {{ numero(r.estoque.qtd) }} no estoque</template></small></span>
          </button>
          <button type="button" class="botao contorno" @click="tomei(r)">{{ forma(r.forma).verbo }} agora</button>
        </div>
        <div class="faixa info solta"><Icone nome="info" :tam="16" :traco="1.6" /><span class="num">{{ sosInfo(estado, r, relogio.agora).texto }}</span></div>
      </div>
    </div>
  </Janela>
</template>

<style scoped>
.sos-abre { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; min-height: 44px; text-align: left; }
.mais-topo { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 12px 16px 8px; flex-shrink: 0; }
.mais-topo small { font-size: 13px; font-weight: 600; color: var(--apoio); }
.mais-topo h2 { font-size: 22px; line-height: 28px; font-weight: 800; letter-spacing: -0.01em; }
.fechar { width: 44px; height: 44px; border-radius: 16px; background: var(--cartao); box-shadow: var(--sombra-leve); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.opcao-grande { flex-direction: row; align-items: center; gap: 14px; min-height: 84px; text-align: left; }
.quadro-icone.grande { width: 52px; height: 52px; border-radius: 16px; }
.opcao-texto { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.opcao-texto b { font-size: 18px; font-weight: 800; }
.opcao-texto small { font-size: 13px; color: var(--apoio); }
.seta { color: var(--apoio); flex-shrink: 0; }
.sos { gap: 10px; }
.sos-linha { display: flex; align-items: center; gap: 12px; }
.sos-texto { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.sos-texto strong { font-size: 15px; font-weight: 800; }
.sos-texto small { font-size: 12px; font-weight: 600; }
</style>
