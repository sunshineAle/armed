<script setup>
import { computed, ref } from 'vue'
import { estado, relogio, hoje, agoraMin, tomarSOS, desfazer, repetidos } from '../nucleo/dados.js'
import { diaComSituacao, terminado, frequenciaTexto, duracaoTexto, estoqueInfo, sosInfo, validadeInfo, TEXTO_DESCARTE } from '../nucleo/motor.js'
import { horaCurta, horaReal, dataCurta } from '../nucleo/tempo.js'
import { forma, doseTexto, numero, NIVEIS_ESTOQUE, nomeCompleto } from '../nucleo/formas.js'
import { abrir, avisar } from '../nucleo/ui.js'
import Icone from '../componentes/Icone.vue'
import { usarDeslizar } from '../nucleo/deslizar.js'
import HeroFolhas from '../componentes/HeroFolhas.vue'

const aba = ref('tratamentos')
usarDeslizar(aba, ['tratamentos', 'estoque'])
const terminadosAbertos = ref(false)
const val = (r) => validadeInfo(r, hoje.value, estado.prefs.avisosValidade ?? [30, 7])
const doDia = computed(() => diaComSituacao(estado, hoje.value, hoje.value, agoraMin.value))

function cartao(r) {
  const ocs = doDia.value.filter((o) => o.tipo === 'rem' && o.refId === r.id)
  const est = estoqueInfo(estado, r, hoje.value)
  return {
    r, est, nome: nomeCompleto(r), val: val(r),
    feitasHoje: ocs.filter((o) => o.sit === 'feito').length, dosesHoje: ocs.length,
    dur: duracaoTexto(estado, r, hoje.value), freqDose: `${frequenciaTexto(r)} · ${doseTexto(r.dose ?? 1, r.forma)}`,
    estoquePe: estoquePe(r, est),
    freq: frequenciaTexto(r),
    horas: r.horarios.map((h) => ({ h: horaCurta(h.h), dose: h.dose !== undefined && h.dose !== (r.dose ?? 1) ? (h.dose === 0.5 ? 'meio' : numero(h.dose)) : '' })),
    hoje: ocs.length ? `${ocs.filter((o) => o.sit === 'feito').length} de ${ocs.length} hoje` : 'Não tem hoje',
    pe: `${doseTexto(r.dose ?? 1, r.forma)} por dose · ${duracaoTexto(estado, r, hoje.value)}`,
  }
}
// Rodapé do cartão: "30 no estoque · ~12 dias", "6 no estoque · dá até o fim" ou o nível marcado.
function estoquePe(r, est) {
  const e = r.estoque
  if (!e) return ''
  if (e.tipo === 'nivel') return { cheio: 'Frasco cheio', metade: 'Frasco pela metade', acabando: 'Frasco acabando' }[e.nivel] || ''
  const q = `${numero(e.qtd)} no estoque`
  if (est.texto.includes('até o fim')) return `${q} · dá até o fim`
  return est.dias !== null && est.dias !== undefined ? `${q} · ~${est.dias} ${est.dias === 1 ? 'dia' : 'dias'}` : q
}
const tratamentos = computed(() => estado.remedios.filter((r) => r.tipo === 'tratamento'))
const ativos = computed(() => tratamentos.value.filter((r) => !terminado(estado, r, hoje.value)))
const grupos = computed(() => [
  { nome: 'Uso contínuo', itens: ativos.value.filter((r) => (r.duracao?.tipo || 'continuo') === 'continuo').map(cartao) },
  { nome: 'Com data para acabar', itens: ativos.value.filter((r) => ['dias', 'doses'].includes(r.duracao?.tipo)).map(cartao) },
].filter((g) => g.itens.length))
// Bloco em degradê: o tratamento que precisa de você (estoque na hora de repor), um só.
const destaque = computed(() => {
  const todos = grupos.value.flatMap((g) => g.itens.map((c) => ({ ...c, grupo: g.nome })))
  return todos.filter((c) => c.est.repor).sort((a, b) => (a.est.dias ?? 0) - (b.est.dias ?? 0))[0] || null
})
const terminados = computed(() => tratamentos.value.filter((r) => terminado(estado, r, hoje.value)))
const sos = computed(() => estado.remedios.filter((r) => r.tipo === 'sos'))

const comEstoque = computed(() => estado.remedios.filter((r) => r.estoque && !(r.tipo === 'tratamento' && terminado(estado, r, hoje.value))))
const sub = (r) => `${forma(r.forma).nome.toLowerCase()} · ${r.tipo === 'sos' ? 'se precisar' : r.tipo === 'guardado' ? 'guardado, sem tratamento' : duracaoTexto(estado, r, hoje.value).toLowerCase()}`
const contados = computed(() => comEstoque.value.filter((r) => r.estoque.tipo === 'contado').map((r) => {
  const est = estoqueInfo(estado, r, hoje.value)
  const unid = r.tipo === 'tratamento'
    ? (est.texto.includes('até o fim') ? 'dá até o fim' : (est.dias !== null && est.dias !== undefined ? `~${est.dias} ${est.dias === 1 ? 'dia' : 'dias'}` : forma(r.forma).varios))
    : forma(r.forma).varios
  return { r, nome: nomeCompleto(r), sub: sub(r), qtd: numero(r.estoque.qtd), unid, repor: est.repor, acabando: est.acabando, dias: est.dias, varios: forma(r.forma).varios, val: val(r) }
}))
const niveis = computed(() => comEstoque.value.filter((r) => r.estoque.tipo === 'nivel').map((r) => ({ r, nome: nomeCompleto(r), sub: sub(r), val: val(r) })))
const pares = computed(() => repetidos(estado.remedios))
const vencidos = computed(() => estado.remedios.filter((r) => val(r)?.vencido).map(nomeCompleto))
const destaqueEstoque = computed(() => contados.value.filter((e) => e.repor).sort((a, b) => (a.dias ?? 0) - (b.dias ?? 0))[0] || null)

function tomei(r) {
  const g = tomarSOS(r)
  avisar(`${nomeCompleto(r)}: ${forma(r.forma).verbo.toLowerCase()} às ${horaReal(g.horaReal)}`, { nome: 'Desfazer', fazer: () => desfazer(g.chave) })
}
const resumo = computed(() => {
  const t = ativos.value.length
  const s = sos.value.length
  return [`${t} ${t === 1 ? 'tratamento' : 'tratamentos'}`, s ? `${s} se precisar` : ''].filter(Boolean).join(' · ')
})
</script>

<template>
  <header class="cabeca"><div><small>{{ resumo }}</small><h1>Remédios</h1></div></header>

  <div class="segmento" role="tablist" aria-label="Partes de Remédios">
    <button type="button" role="tab" :aria-selected="aba === 'tratamentos'" @click="aba = 'tratamentos'">Tratamentos</button>
    <button type="button" role="tab" :aria-selected="aba === 'estoque'" @click="aba = 'estoque'">Estoque</button>
  </div>

  <div v-if="aba === 'tratamentos'" class="pilha">
    <div v-if="!tratamentos.length && !sos.length" class="cartao vazio">
      <strong>Nenhum remédio ainda</strong>
      <span>Cadastre o primeiro: nome, horários e por quanto tempo.</span>
      <button type="button" class="botao cheio" @click="abrir('remedio', { modo: 'tratamento' })">Novo remédio</button>
    </div>

    <section v-if="destaque" class="hero">
      <HeroFolhas />
      <span class="hero-rotulo">O que precisa de você agora · {{ destaque.grupo.toLowerCase() }}</span>
      <div class="destaque-meio">
        <div class="destaque-texto">
          <strong class="hero-titulo">{{ destaque.nome }}</strong>
          <span class="hero-sub">{{ forma(destaque.r.forma).nome.toLowerCase() }} · {{ destaque.freqDose }}</span>
          <span class="horas"><span v-for="h in destaque.horas" :key="h.h" class="chip num">{{ h.h }}<template v-if="h.dose"> · {{ h.dose }}</template></span></span>
          <span class="hero-sub num"><b v-if="destaque.dur !== 'Uso contínuo'" class="chip">{{ destaque.dur }}</b> {{ destaque.estoquePe }}</span>
        </div>
        <span v-if="destaque.dosesHoje" class="destaque-num num"><b>{{ destaque.feitasHoje }} de {{ destaque.dosesHoje }}</b>doses hoje</span>
      </div>
      <span class="chip atencao destaque-aviso"><Icone nome="atencao" :tam="14" :traco="1.8" /><span class="num">Atenção · {{ destaque.est.repor }}</span></span>
      <div class="linha-botoes">
        <button type="button" class="botao cheio cresce" @click="abrir('remedio', { id: destaque.r.id, compra: true })">Registrar compra</button>
        <button type="button" class="botao contorno" @click="abrir('remedio', { id: destaque.r.id })">Ver tratamento</button>
      </div>
    </section>

    <section v-for="g in grupos" :key="g.nome" class="grupo">
      <span class="rotulo">{{ g.nome }}</span>
      <div class="lista-cartoes">
        <button v-for="c in g.itens" :key="c.r.id" type="button" class="bloco rem" :aria-label="`Abrir ${c.nome}: ${c.freq}, ${c.hoje}`" @click="abrir('remedio', { id: c.r.id })">
          <span class="rem-cabeca">
            <span class="quadro-icone"><Icone :nome="c.r.forma" :tam="20" /></span>
            <span class="rem-titulo">
              <span class="rem-nome">{{ c.nome }}</span>
              <span class="rem-sub">{{ forma(c.r.forma).nome }} · {{ c.freqDose }}</span>
            </span>
            <span v-if="c.dosesHoje" class="rem-doses num" :class="{ completo: c.feitasHoje === c.dosesHoje }"><b>{{ c.feitasHoje }}/{{ c.dosesHoje }}</b>hoje</span>
            <span v-else class="rem-doses"><small>Não tem hoje</small></span>
          </span>
          <span class="rem-meio">
            <span class="horas"><span v-for="h in c.horas" :key="h.h" class="bloco-hora num">{{ h.h }}<i v-if="h.dose">· {{ h.dose }}</i></span></span>
            <span v-if="c.dur !== 'Uso contínuo'" class="chip contorno num">{{ c.dur }}</span>
          </span>
          <span v-if="c.estoquePe || c.est.repor || c.est.acabando || c.val?.aviso" class="rem-pe">
            <span class="num">{{ c.estoquePe || 'Sem estoque anotado' }}</span>
            <span v-if="c.est.repor" class="chip atencao"><Icone nome="atencao" :tam="13" :traco="1.8" />Hora de repor</span>
            <span v-else-if="c.est.acabando" class="chip contorno"><Icone nome="info" :tam="13" :traco="1.6" />Acabando</span>
            <span v-if="c.val?.aviso" class="chip" :class="c.val.vencido ? 'atrasado' : 'atencao'"><Icone nome="agenda" :tam="13" :traco="1.8" /><span class="num">{{ c.val.texto }}</span></span>
          </span>
        </button>
      </div>
    </section>

    <section v-if="sos.length" class="bloco sos-bloco">
      <h3>Se precisar (SOS)</h3>
      <div v-for="r in sos" :key="r.id" class="sos-item">
        <div class="sos-linha">
          <button type="button" class="sos-abre" :aria-label="`Abrir ${nomeCompleto(r)}`" @click="abrir('remedio', { id: r.id })">
            <span class="quadro-icone pequeno"><Icone :nome="r.forma" :tam="18" /></span>
            <span class="sos-texto">
              <strong>{{ nomeCompleto(r) }}</strong>
              <small class="apoio">{{ forma(r.forma).nome.toLowerCase() }}</small>
              <small class="apoio num">Sem horário · {{ doseTexto(r.dose ?? 1, r.forma) }}<template v-if="r.estoque?.tipo === 'contado'"> · {{ numero(r.estoque.qtd) }} no estoque</template></small>
            </span>
          </button>
          <button type="button" class="botao contorno" @click="tomei(r)">{{ forma(r.forma).verbo }} agora</button>
        </div>
        <div class="faixa info solta"><Icone nome="info" :tam="16" :traco="1.6" /><span class="num">{{ sosInfo(estado, r, relogio.agora).texto }}</span></div>
      </div>
    </section>

    <section v-if="terminados.length" class="grupo">
      <button type="button" class="recolhe" :aria-expanded="terminadosAbertos" @click="terminadosAbertos = !terminadosAbertos">
        <span>{{ terminados.length }} {{ terminados.length === 1 ? 'terminado' : 'terminados' }}<span class="apoio" style="font-weight:500"> · ficam guardados para consulta</span></span>
        <span class="ver">{{ terminadosAbertos ? 'Ocultar' : 'Ver' }}<Icone nome="baixo" :tam="18" :traco="1.8" :style="{ transform: terminadosAbertos ? 'rotate(180deg)' : 'none' }" /></span>
      </button>
      <div v-if="terminadosAbertos" class="cartao lista-linhas">
        <button v-for="r in terminados" :key="r.id" type="button" class="linha-escolha" @click="abrir('remedio', { id: r.id })">
          {{ nomeCompleto(r) }}<b class="apoio num" style="color:var(--apoio);font-weight:600">começou em {{ dataCurta(r.inicio) }}</b>
        </button>
      </div>
    </section>
  </div>

  <div v-else class="pilha">
    <p class="nota explica">Comprimidos e cápsulas descontam sozinhos a cada dose. Gotas, xarope e colírio: você marca o nível.</p>

    <section v-if="destaqueEstoque" class="hero">
      <HeroFolhas />
      <span class="hero-rotulo">O que precisa de você agora · contado</span>
      <div class="estoque-hero">
        <b class="num">{{ destaqueEstoque.qtd }}</b>
        <span><strong>no estoque<template v-if="destaqueEstoque.dias !== null && destaqueEstoque.dias !== undefined"> · ~{{ destaqueEstoque.dias }} {{ destaqueEstoque.dias === 1 ? 'dia' : 'dias' }}</template></strong><small>{{ destaqueEstoque.nome }} · {{ destaqueEstoque.sub }}</small></span>
      </div>
      <span class="chip atencao destaque-aviso"><Icone nome="atencao" :tam="14" :traco="1.8" /><span class="num">Atenção · {{ destaqueEstoque.repor }}</span></span>
      <div class="linha-botoes">
        <button type="button" class="botao cheio cresce" @click="abrir('remedio', { id: destaqueEstoque.r.id, compra: true })">Registrar compra</button>
        <button type="button" class="botao contorno" @click="abrir('remedio', { id: destaqueEstoque.r.id })">Ver detalhes</button>
      </div>
    </section>

    <button v-for="p in pares" :key="p.sai.id" type="button" class="bloco repetido" @click="abrir('juntar', { ficaId: p.fica.id, saiId: p.sai.id })">
      <span class="quadro-icone"><Icone nome="etiqueta" :tam="20" /></span>
      <span class="rem-titulo"><span class="rem-nome">Parecem o mesmo remédio</span><span class="rem-sub">{{ nomeCompleto(p.fica) }} aparece duas vezes. Juntar?</span></span>
      <Icone nome="direita" :tam="18" :traco="2" />
    </button>

    <div v-if="vencidos.length" class="faixa atrasado solta" role="status"><Icone nome="agenda" :tam="16" :traco="1.8" /><span><b>Vencido: {{ vencidos.join(', ') }}.</b> <span class="descarte">{{ TEXTO_DESCARTE }}</span></span></div>

    <section v-if="contados.length" class="grupo">
      <span class="rotulo">Contados</span>
      <div class="lista-cartoes">
        <div v-for="e in contados" :key="e.r.id" class="bloco est">
          <button type="button" class="est-abre" :aria-label="`${e.nome}: ${e.qtd}, ${e.unid}. Abrir`" @click="abrir('remedio', { id: e.r.id })">
          <span class="quadro-icone"><Icone :nome="e.r.forma" :tam="20" /></span>
          <span class="rem-titulo">
            <span class="rem-nome">{{ e.nome }}</span>
            <span class="rem-sub">{{ e.sub }}</span>
            <span v-if="e.repor" class="chip atencao est-aviso"><Icone nome="atencao" :tam="13" :traco="1.8" />Hora de repor</span>
            <span v-else-if="e.acabando" class="chip atencao est-aviso"><Icone nome="atencao" :tam="13" :traco="1.8" />Acabando</span>
            <span v-if="e.val?.aviso" class="chip est-aviso" :class="e.val.vencido ? 'atrasado' : 'atencao'"><Icone nome="agenda" :tam="13" :traco="1.8" /><span class="num">{{ e.val.texto }}</span></span>
          </span>
          </button>
          <button type="button" class="est-qtd" :aria-label="`Corrigir quantidade de ${e.nome}`" @click="abrir('corrigir', { id: e.r.id })"><b class="num">{{ e.qtd }}</b><small class="num">{{ e.unid }}</small><small class="corrigir">Corrigir</small></button>
        </div>
      </div>
    </section>

    <section v-if="niveis.length" class="grupo">
      <span class="rotulo">Por nível</span>
      <div class="bloco niveis">
        <div v-for="n in niveis" :key="n.r.id" class="nivel">
          <span class="nivel-topo">
            <span class="quadro-icone pequeno"><Icone :nome="n.r.forma" :tam="18" /></span>
            <span class="est-texto"><strong>{{ n.nome }}</strong><small class="apoio">{{ n.sub }}</small><span v-if="n.val?.aviso" class="chip est-aviso" :class="n.val.vencido ? 'atrasado' : 'atencao'"><Icone nome="agenda" :tam="13" :traco="1.8" /><span class="num">{{ n.val.texto }}</span></span></span>
          </span>
          <div class="opcoes" role="radiogroup" :aria-label="`Nível de ${n.nome}`">
            <button v-for="o in NIVEIS_ESTOQUE" :key="o.id" type="button" role="radio" class="opcao" style="flex:1" :aria-checked="n.r.estoque.nivel === o.id" @click="n.r.estoque.nivel = o.id">{{ o.nome }}</button>
          </div>
        </div>
      </div>
    </section>

    <button type="button" class="botao tracejado" @click="abrir('remedio', { modo: 'guardado' })"><Icone nome="mais" :tam="18" :traco="2" />Guardar um remédio sem tratamento</button>
  </div>
</template>

<style scoped>
.explica { font-size: 13px; line-height: 19px; padding: 0 4px; }
.destaque-meio { display: flex; align-items: flex-end; gap: 12px; }
.destaque-texto { display: flex; flex-direction: column; gap: 8px; flex: 1; min-width: 0; }
.destaque-num { display: flex; flex-direction: column; align-items: flex-end; font-size: 12px; opacity: 0.9; flex-shrink: 0; }
.destaque-num b { font-size: 28px; line-height: 32px; font-weight: 800; opacity: 1; }
.destaque-aviso { align-self: flex-start; white-space: normal; }
.hero .linha-botoes { flex-wrap: nowrap; }
.hero .linha-botoes .botao { padding: 0 14px; font-size: 14px; }
.hero .horas { display: flex; flex-wrap: wrap; gap: 6px; }
.estoque-hero { display: flex; align-items: center; gap: 12px; }
.estoque-hero b { font-size: 56px; line-height: 56px; font-weight: 800; letter-spacing: -0.03em; }
.estoque-hero span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.estoque-hero strong { font-size: 18px; font-weight: 800; }
.estoque-hero small { font-size: 13px; opacity: 0.85; }

.lista-cartoes { display: grid; grid-template-columns: 1fr; gap: 10px; }
@media (min-width: 640px) { .lista-cartoes { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 1200px) { .lista-cartoes { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.rem { text-align: left; gap: 12px; padding: 14px 16px; }
.rem-cabeca { display: flex; align-items: center; gap: 12px; }
.rem-titulo { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.rem-nome { font-size: 16px; line-height: 20px; font-weight: 800; overflow-wrap: anywhere; }
.rem-sub { font-size: 13px; color: var(--apoio); }
.rem-doses { display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 54px; min-height: 48px; padding: 4px 8px; border-radius: 14px; background: var(--cartao-2); font-size: 11px; font-weight: 700; color: var(--apoio); flex-shrink: 0; text-align: center; }
.rem-doses b { font-size: 17px; line-height: 20px; font-weight: 800; color: var(--texto); }
.rem-doses.completo { background: var(--chip); color: var(--sobre-chip); }
.rem-doses.completo b { color: var(--sobre-chip); }
.rem-doses small { font-size: 11px; line-height: 14px; }
.rem-meio { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.horas { display: flex; flex-wrap: wrap; gap: 6px; }
.rem-pe { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 10px; border-top: 1px solid var(--borda); font-size: 13px; font-weight: 600; color: var(--apoio); }

.sos-bloco { gap: 12px; }
.sos-item { display: flex; flex-direction: column; gap: 10px; }
.sos-linha { display: flex; align-items: center; gap: 12px; }
.sos-abre { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; }
.sos-texto { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.sos-texto strong { font-size: 15px; font-weight: 800; }
.sos-texto small { font-size: 12px; font-weight: 600; }
.sos-linha .botao { flex-shrink: 0; }

.est { flex-direction: row; align-items: center; gap: 12px; text-align: left; padding: 14px 16px; }
.est-aviso { align-self: flex-start; margin-top: 4px; }
.est-qtd { display: flex; flex-direction: column; align-items: flex-end; flex-shrink: 0; text-align: right; }
.est-qtd b { font-size: 28px; line-height: 30px; font-weight: 800; letter-spacing: -0.02em; }
.est-qtd small { font-size: 12px; font-weight: 600; color: var(--apoio); }
.est-abre { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0; min-height: 44px; text-align: left; }
.est-qtd { min-height: 44px; min-width: 64px; padding: 4px 0 4px 8px; }
.est-qtd .corrigir { color: var(--primaria); font-weight: 800; text-decoration: underline; text-underline-offset: 2px; }
.repetido { flex-direction: row; align-items: center; gap: 12px; text-align: left; padding: 14px 16px; border: 1.5px dashed var(--primaria); margin-bottom: 12px; }
.niveis { gap: 0; padding: 4px 16px; }
.nivel { display: flex; flex-direction: column; gap: 10px; padding: 12px 0; }
.nivel + .nivel { border-top: 1px solid var(--borda); }
.nivel-topo { display: flex; align-items: center; gap: 10px; }
.est-texto { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.est-texto strong { font-size: 15px; font-weight: 800; }
.est-texto small { font-size: 12px; font-weight: 500; }
.descarte { font-weight: 600; }
</style>
