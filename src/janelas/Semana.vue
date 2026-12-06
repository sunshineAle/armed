<script setup>
// Semana por dentro (toque na Roseta da tela Hoje).
// Mostra, dia a dia, o que foi marcado, o que foi pulado e o que ficou sem marcação,
// e deixa confirmar depois. "Sem marcação" é informação neutra: não quer dizer que não fez.
import { ref, computed } from 'vue'
import { estado, hoje, agoraMin, marcar, desfazer } from '../nucleo/dados.js'
import { semanaDetalhada, tendenciaRemedios, diasCuidados } from '../nucleo/motor.js'
import { somaDias, inicioSemana, dataCurta, deISO, horaReal, DIAS_NOME, DIAS_LETRA, diaSemana } from '../nucleo/tempo.js'
import { avisar } from '../nucleo/ui.js'
import Janela from '../componentes/Janela.vue'
import Roseta from '../componentes/Roseta.vue'
import Icone from '../componentes/Icone.vue'

const SEMANAS_ATRAS = 8
const volta = ref(0) // 0 = esta semana; 1 = a anterior...
const seg = computed(() => somaDias(inicioSemana(hoje.value), -7 * volta.value))
const dias = computed(() => semanaDetalhada(estado, hoje.value, agoraMin.value, seg.value))
const cuidados = computed(() => diasCuidados(dias.value))
const passaram = computed(() => dias.value.filter((d) => !d.futuro).length)
const semMarcacao = computed(() => dias.value.reduce((n, d) => n + d.semMarcacao, 0))
const tendencias = computed(() => tendenciaRemedios(estado, hoje.value, agoraMin.value, seg.value))
const titulo = computed(() => {
  if (volta.value === 0) return 'Esta semana'
  if (volta.value === 1) return 'Semana passada'
  return `${dataCurta(seg.value)} a ${dataCurta(somaDias(seg.value, 6))}`
})

// Abre o dia de hoje e os dias com algo sem marcação; o resto começa fechado.
const abertos = ref({})
const aberto = (d) => abertos.value[d.data] ?? (d.hoje || d.semMarcacao > 0)
const alternar = (d) => { abertos.value = { ...abertos.value, [d.data]: !aberto(d) } }

function nomeDia(d) {
  const n = DIAS_NOME[diaSemana(d.data)]
  const nome = n.charAt(0).toUpperCase() + n.slice(1)
  if (d.hoje) return `Hoje · ${nome}`
  if (d.data === somaDias(hoje.value, -1)) return `Ontem · ${nome}`
  return nome
}
function selo(d) {
  if (d.futuro) return { texto: 'Ainda vem', classe: 'neutro' }
  if (!d.total && !d.itens.length) return { texto: 'Nada marcado para o dia', classe: 'neutro' }
  if (d.estado === 'cheio') return { texto: 'Dia cuidado', classe: 'ok' }
  if (d.hoje) return { texto: 'Em andamento', classe: 'neutro' }
  if (d.semMarcacao) return { texto: `${d.semMarcacao} sem marcação`, classe: 'info' }
  return { texto: 'Em parte', classe: 'neutro' }
}

const verbo = (oc) => (oc.tipo === 'rem' ? oc.verbo : 'Fiz')
const nao = (oc) => (oc.tipo === 'rem' ? 'Não tomei' : 'Não fiz')
function linha(oc, d) {
  const g = oc.registro
  if (g?.estado === 'feito') return { tipo: 'feito', texto: `${verbo(oc)} às ${horaReal(g.horaReal || oc.hora || '12:00')}${g.confirmadoDepois ? ' · marcado depois' : ''}` }
  if (g?.estado === 'pulado') return { tipo: 'pulado', texto: g.confirmadoDepois ? `${nao(oc)} · marcado depois` : 'Pulado' }
  if (d.hoje && !['atrasado', 'passou'].includes(oc.sit)) return { tipo: 'vem', texto: oc.hora ? `Às ${horaReal(oc.hora)}` : 'Ainda hoje' }
  return { tipo: 'sem', texto: 'Sem marcação' }
}
function confirmar(oc, fez) {
  marcar(oc, fez ? 'feito' : 'pulado', new Date(`${oc.data}T${oc.hora || '12:00'}:00`), { depois: true })
  avisar(`${oc.titulo} (${dataCurta(oc.data)}): ${fez ? verbo(oc).toLowerCase() : nao(oc).toLowerCase()}`, { nome: 'Desfazer', fazer: () => desfazer(oc.chave) })
}
function refazer(oc) {
  desfazer(oc.chave)
  avisar(`${oc.titulo} (${dataCurta(oc.data)}): marcação desfeita`)
}

const PONTO = { todas: 'Tomou todas', parte: 'Tomou parte', nenhuma: 'Sem marcação', sem: 'Não tinha', futuro: 'Ainda vem' }
</script>

<template>
  <Janela :titulo="titulo" sair="Fechar">
    <div class="topo">
      <button type="button" class="seta" :disabled="volta >= SEMANAS_ATRAS" aria-label="Semana anterior" @click="volta++">
        <Icone nome="direita" :tam="20" :traco="1.8" style="transform: rotate(180deg)" />
      </button>
      <div class="resumo">
        <Roseta :semana="dias" :tam="96" />
        <div class="resumo-texto">
          <b class="num">{{ cuidados }} de {{ passaram }} {{ passaram === 1 ? 'dia cuidado' : 'dias cuidados' }}</b>
          <span class="num">{{ dataCurta(seg) }} a {{ dataCurta(somaDias(seg, 6)) }}</span>
          <span v-if="semMarcacao" class="num sem-marc"><Icone nome="info" :tam="14" :traco="1.8" />{{ semMarcacao }} {{ semMarcacao === 1 ? 'item' : 'itens' }} sem marcação</span>
        </div>
      </div>
      <button type="button" class="seta" :disabled="volta === 0" aria-label="Próxima semana" @click="volta--">
        <Icone nome="direita" :tam="20" :traco="1.8" />
      </button>
    </div>

    <p v-if="semMarcacao" class="nota">Sem marcação não quer dizer que você não fez. Se fez e esqueceu de marcar, confirme aqui.</p>

    <section v-if="tendencias.length" class="tendencias" aria-label="Remédios na semana">
      <span class="titulo-secao">Remédios na semana</span>
      <div v-for="t in tendencias" :key="t.id" class="tend">
        <span class="tend-nome"><b>{{ t.nome }}</b><small class="num">{{ t.tomadas }} de {{ t.passaram }} {{ t.passaram === 1 ? 'dose marcada' : 'doses marcadas' }}</small></span>
        <span class="pontos" role="img" :aria-label="t.porDia.map((p, i) => `${DIAS_NOME[i]}: ${PONTO[p]}`).join('; ')">
          <span v-for="(p, i) in t.porDia" :key="i" class="ponto-col">
            <span class="ponto" :class="p"></span>
            <small>{{ DIAS_LETRA[i] }}</small>
          </span>
        </span>
      </div>
      <span class="legenda"><span class="ponto todas"></span>todas <span class="ponto parte"></span>parte <span class="ponto nenhuma"></span>sem marcação</span>
    </section>

    <div class="dias">
      <section v-for="d in dias" :key="d.data" class="dia" :class="{ hoje: d.hoje, futuro: d.futuro }">
        <button type="button" class="dia-topo" :aria-expanded="aberto(d)" :disabled="d.futuro || !d.itens.length" @click="alternar(d)">
          <span class="dia-nome"><b>{{ nomeDia(d) }}</b><small class="num">{{ dataCurta(d.data) }}<template v-if="d.total"> · {{ d.feitos }} de {{ d.total }}</template></small></span>
          <span class="selo-dia" :class="selo(d).classe">{{ selo(d).texto }}</span>
          <Icone v-if="!d.futuro && d.itens.length" nome="baixo" :tam="18" :traco="1.8" :style="{ transform: aberto(d) ? 'rotate(180deg)' : 'none' }" />
        </button>
        <div v-if="aberto(d) && d.itens.length" class="itens">
          <div v-for="oc in d.itens" :key="oc.chave" class="item" :class="linha(oc, d).tipo">
            <span class="num hora">{{ oc.hora ? horaReal(oc.hora) : '—' }}</span>
            <span class="item-texto">
              <span class="item-nome">{{ oc.titulo }} <small>{{ oc.detalhe }}</small></span>
              <span class="item-sit">
                <span v-if="linha(oc, d).tipo === 'feito'" class="selo feito pequeno"><Icone nome="feito" :tam="11" :traco="3" /></span>
                <span v-else-if="linha(oc, d).tipo === 'pulado'" class="selo pulado pequeno"><Icone nome="menos" :tam="11" :traco="3" /></span>
                <Icone v-else-if="linha(oc, d).tipo === 'sem'" nome="info" :tam="14" :traco="1.8" />
                {{ linha(oc, d).texto }}
              </span>
            </span>
            <span v-if="linha(oc, d).tipo === 'sem'" class="botoes">
              <button type="button" class="botao suave pequeno" :aria-label="`${verbo(oc)}: ${oc.titulo}, ${nomeDia(d)}, ${oc.hora || 'sem horário'}`" @click="confirmar(oc, true)">{{ verbo(oc) }}</button>
              <button type="button" class="botao pequeno nao" :aria-label="`${nao(oc)}: ${oc.titulo}, ${nomeDia(d)}, ${oc.hora || 'sem horário'}`" @click="confirmar(oc, false)">{{ nao(oc) }}</button>
            </span>
            <button v-else-if="(linha(oc, d).tipo === 'feito' || linha(oc, d).tipo === 'pulado') && !d.hoje" type="button" class="desfazer" :aria-label="`Desfazer a marcação de ${oc.titulo}, ${nomeDia(d)}`" @click="refazer(oc)">Desfazer</button>
          </div>
        </div>
      </section>
    </div>
  </Janela>
</template>

<style scoped>
.topo { display: flex; align-items: center; gap: 4px; }
.seta { width: 44px; height: 44px; border-radius: 14px; display: flex; align-items: center; justify-content: center; color: var(--primaria); flex-shrink: 0; }
.seta:disabled { color: var(--borda); }
.resumo { flex: 1; display: flex; align-items: center; gap: 14px; min-width: 0; }
.resumo-texto { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.resumo-texto b { font-size: 18px; font-weight: 800; }
.resumo-texto span { font-size: 13px; color: var(--apoio); }
.sem-marc { display: flex; align-items: center; gap: 5px; color: var(--texto) !important; font-weight: 600; }
.nota { font-size: 13px; line-height: 18px; color: var(--apoio); padding: 10px 12px; border-radius: 14px; background: var(--cartao-2); }
.titulo-secao { font-size: 12px; font-weight: 700; letter-spacing: 0.6px; text-transform: uppercase; color: var(--apoio); }
.tendencias { display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: 18px; background: var(--cartao); border: 1px solid var(--borda); }
.tend { display: flex; align-items: center; gap: 10px; }
.tend-nome { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.tend-nome b { font-size: 15px; font-weight: 800; overflow-wrap: anywhere; }
.tend-nome small { font-size: 12px; color: var(--apoio); }
.pontos { display: flex; gap: 4px; flex-shrink: 0; }
.ponto-col { display: flex; flex-direction: column; align-items: center; gap: 2px; }
.ponto-col small { font-size: 10px; font-weight: 700; color: var(--apoio); }
.ponto { width: 14px; height: 14px; border-radius: 50%; box-sizing: border-box; display: inline-block; flex-shrink: 0; }
.ponto.todas { background: var(--primaria); }
.ponto.parte { background: linear-gradient(90deg, var(--primaria) 50%, transparent 50%); border: 1.5px solid var(--primaria); }
.ponto.nenhuma { border: 1.5px solid var(--apoio); }
.ponto.sem { border: 1.5px dashed var(--borda); }
.ponto.futuro { border: 1.5px dotted var(--borda); }
.legenda { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; color: var(--apoio); }
.legenda .ponto { margin-left: 6px; }
.legenda .ponto:first-child { margin-left: 0; }
.dias { display: flex; flex-direction: column; gap: 8px; }
.dia { border-radius: 18px; background: var(--cartao); border: 1px solid var(--borda); overflow: hidden; }
.dia.hoje { border-color: var(--primaria); }
.dia.futuro { opacity: 0.7; }
.dia-topo { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 58px; padding: 8px 14px; color: var(--texto); text-align: left; }
.dia-topo:disabled { cursor: default; }
.dia-nome { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dia-nome b { font-size: 15px; font-weight: 800; }
.dia-nome small { font-size: 12px; color: var(--apoio); }
.selo-dia { font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
.selo-dia.ok { background: var(--chip); color: var(--sobre-chip); }
.selo-dia.info { background: var(--cartao-2); color: var(--texto); }
.selo-dia.neutro { color: var(--apoio); }
.itens { display: flex; flex-direction: column; border-top: 1px solid var(--borda); }
.item { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 14px; flex-wrap: wrap; }
.item + .item { border-top: 1px solid var(--borda); }
.hora { width: 40px; font-size: 13px; font-weight: 700; flex-shrink: 0; }
.item-texto { flex: 1; min-width: 150px; display: flex; flex-direction: column; gap: 3px; }
.item-nome { font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
.item-nome small { font-size: 12px; font-weight: 500; color: var(--apoio); }
.item-sit { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--apoio); }
.item.feito .item-nome { color: var(--apoio); }
.botoes { display: flex; gap: 6px; margin-left: auto; }
.botao.pequeno { min-height: 40px; padding: 0 12px; font-size: 14px; border-radius: 14px; }
.botao.nao { background: var(--cartao-2); color: var(--apoio); }
.desfazer { min-height: 44px; padding: 0 8px; font-size: 13px; font-weight: 800; color: var(--primaria); margin-left: auto; }
.selo.pequeno { width: 20px; height: 20px; }
</style>
