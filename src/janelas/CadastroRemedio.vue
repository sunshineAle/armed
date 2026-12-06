<script setup>
// Cadastro enxuto: o obrigatório numa tela; o resto em "Mais detalhes".
// O Airmed só guarda o que a pessoa informa. Não sugere dose, horário nem janela.
import { reactive, computed, ref } from 'vue'
import { estado, hoje, remedioPor, salvarRemedio, apagarRemedio, mesmoRemedio, sugestoesDeNome } from '../nucleo/dados.js'
import { horariosACada, caiDeMadrugada, consumoDiario, faltaUsar, frequenciaTexto } from '../nucleo/motor.js'
import { horaCurta, dataCurta, DIAS_LETRA, DIAS_NOME, minutos } from '../nucleo/tempo.js'
import { FORMAS, forma, doseTexto, numero, JANELAS, NIVEIS_ESTOQUE, UNIDADES, unidadePadrao, nomeCompleto } from '../nucleo/formas.js'
import { fechar, avisar } from '../nucleo/ui.js'
import Janela from '../componentes/Janela.vue'
import Icone from '../componentes/Icone.vue'

const props = defineProps({ id: String, modo: { type: String, default: 'tratamento' }, compra: Boolean })
const original = props.id ? remedioPor(props.id) : null
const tipo = original?.tipo || props.modo
const ehTratamento = tipo === 'tratamento'

const f = reactive({
  nome: original?.nome || '',
  conc: original?.conc?.valor ?? '',
  unidade: original?.conc?.unidade || unidadePadrao(original?.forma || 'comprimido'),
  forma: original?.forma || 'comprimido',
  rep: original?.repete?.tipo || 'diario',
  dias: [...(original?.repete?.dias || [0, 1, 2, 3, 4])],
  cada: original?.repete?.cada || 8,
  sim: original?.repete?.sim || 1,
  nao: original?.repete?.nao || 1,
  inicio: original?.inicio || hoje.value,
  horarios: (original?.horarios || []).map((h) => ({ h: h.h, dose: h.dose ?? null })),
  dur: original?.duracao?.tipo || 'continuo',
  durN: original?.duracao?.n || 10,
  dose: original?.dose ?? 1,
  temEstoque: original ? !!original.estoque : true,
  qtd: original?.estoque?.tipo === 'contado' ? original.estoque.qtd : null,
  nivel: original?.estoque?.tipo === 'nivel' ? original.estoque.nivel : 'cheio',
  avisar: original?.avisarAcabando ?? (tipo === 'sos'),
  lotes: (original?.estoque?.lotes || []).map((l) => ({ v: l.v, q: l.q ?? '', nova: false })),
  janela: original?.janela ?? null,
  obs: original?.obs || '',
  intervalo: original?.sos?.intervalo ?? null,
  maximo: original?.sos?.maximo ?? null,
})
const aberta = ref(null)
// Nome completo com sugestões e aviso de estoque que já existe (anotação 11). Nunca junta sozinho.
const focoNome = ref(false)
const unidadeTocada = ref(!!original?.conc)
const sugestoes = computed(() => (original || !focoNome.value ? [] : sugestoesDeNome(f.nome).filter((r) => nomeCompleto(r) !== nomeCompleto({ nome: f.nome, conc: concAtual.value }))))
const concAtual = computed(() => (Number(f.conc) > 0 ? { valor: Number(f.conc), unidade: f.unidade } : null))
const vinculo = ref(null) // remédio cujo estoque será usado
const ignorados = ref([])
const existente = computed(() => {
  if (original) return null
  const r = mesmoRemedio(f.nome, concAtual.value)
  return r && !ignorados.value.includes(r.id) ? r : null
})
const situacaoDe = (r) => {
  const q = r.estoque?.tipo === 'contado' ? `${numero(r.estoque.qtd)} em casa` : r.estoque?.tipo === 'nivel' ? `frasco ${{ cheio: 'cheio', metade: 'pela metade', acabando: 'acabando' }[r.estoque.nivel]}` : 'sem estoque anotado'
  return r.tipo === 'guardado' ? `guardado · ${q}` : r.tipo === 'sos' ? `se precisar · ${q}` : `em tratamento · ${q}`
}
const sairDoNome = () => setTimeout(() => { focoNome.value = false }, 150)
function escolherSugestao(r) {
  f.nome = r.nome
  f.conc = r.conc?.valor ?? ''
  f.unidade = r.conc?.unidade || unidadePadrao(r.forma)
  f.forma = r.forma
  focoNome.value = false
}
function usarEsse(r) {
  vinculo.value = r
  f.nome = r.nome
  f.forma = r.forma
  if (r.estoque?.tipo === 'contado') { f.temEstoque = true; f.qtd = r.estoque.qtd }
  else if (r.estoque?.tipo === 'nivel') { f.temEstoque = true; f.nivel = r.estoque.nivel }
}
function ehOutro(r) { ignorados.value = [...ignorados.value, r.id]; if (vinculo.value?.id === r.id) vinculo.value = null }
function trocarForma(id) {
  f.forma = id
  if (!unidadeTocada.value) f.unidade = unidadePadrao(id)
}
// "Não sei agora": deixa o estoque em branco; dá para completar depois no remédio ou no Estoque.
const naoSei = computed(() => !f.temEstoque)
function alternarNaoSei() {
  if (naoSei.value) f.temEstoque = true
  else { f.temEstoque = false; f.qtd = null }
}
const detalhes = ref(false)
const novaHora = ref('')
const erro = ref('')
const confirmaApagar = ref(false)

const fm = computed(() => forma(f.forma))
const contado = computed(() => fm.value.contagem === 'contado')
const titulo = computed(() => (original ? 'Editar remédio' : tipo === 'sos' ? 'Novo SOS' : tipo === 'guardado' ? 'Guardar remédio' : 'Novo remédio'))
const repete = computed(() => ({
  tipo: f.rep,
  ...(f.rep === 'semana' ? { dias: [...f.dias].sort() } : {}),
  ...(f.rep === 'horas' ? { cada: Number(f.cada) } : {}),
  ...(f.rep === 'ciclo' ? { sim: Number(f.sim), nao: Number(f.nao) } : {}),
}))
const horariosFinais = computed(() => (f.rep === 'horas' && f.horarios[0]
  ? horariosACada(f.horarios[0].h, Math.max(Number(f.cada) || 1, 1)).map((h) => ({ h, dose: null }))
  : f.horarios))
const madrugada = computed(() => f.rep === 'horas' && caiDeMadrugada(horariosFinais.value.map((h) => h.h)))
const rascunho = computed(() => ({
  ...(original || {}), tipo, nome: f.nome.trim(), conc: concAtual.value || undefined, forma: f.forma, dose: Number(f.dose) || 1, inicio: f.inicio,
  repete: repete.value,
  horarios: ehTratamento ? horariosFinais.value.map((h) => ({ h: h.h, ...(h.dose !== null && h.dose !== '' && Number(h.dose) !== (Number(f.dose) || 1) ? { dose: Number(h.dose) } : {}) })) : [],
  duracao: ehTratamento ? (f.dur === 'continuo' ? { tipo: 'continuo' } : { tipo: f.dur, n: Math.max(Number(f.durN) || 1, 1) }) : undefined,
  janela: f.janela ?? 60,
  obs: f.obs.trim(),
  estoque: montarEstoque(),
  avisarAcabando: f.temEstoque ? f.avisar : false,
  sos: tipo === 'sos' ? { intervalo: Number(f.intervalo) || null, maximo: Number(f.maximo) || null } : undefined,
}))
// Validade por caixa (anotação 17). "Registrar compra" soma a caixa nova ao total ao salvar.
const temQtd = (q) => q !== null && q !== '' && !Number.isNaN(Number(q))
const somaCompra = computed(() => f.lotes.filter((l) => l.nova && temQtd(l.q)).reduce((t, l) => t + Number(l.q), 0))
function montarEstoque() {
  if (!f.temEstoque) return null
  const datadas = f.lotes.filter((l) => l.v)
  if (!contado.value) return { tipo: 'nivel', nivel: f.nivel, ...(datadas.length ? { lotes: [{ v: datadas[0].v, q: null }] } : {}) }
  const base = f.qtd === null || f.qtd === '' ? null : Number(f.qtd)
  if (base === null && !somaCompra.value) return null
  let qtd = Math.round(((base || 0) + somaCompra.value) * 100) / 100
  const lotes = datadas.map((l) => ({ v: l.v, q: datadas.length === 1 && !l.nova ? null : (temQtd(l.q) ? Number(l.q) : null) }))
  const contadas = lotes.reduce((t, l) => t + (l.q ?? 0), 0)
  if (contadas > qtd) qtd = contadas
  return { tipo: 'contado', qtd, ...(lotes.length ? { lotes } : {}) }
}
function novaCaixa(nova = false) { f.temEstoque = true; f.lotes.push({ v: '', q: '', nova }) }
if (props.compra && original) novaCaixa(true)
const estoqueNota = computed(() => {
  const r = rascunho.value
  if (!ehTratamento || r.estoque?.tipo !== 'contado' || !r.horarios.length) return ''
  const consumo = consumoDiario(r)
  const dias = consumo > 0 ? Math.floor(r.estoque.qtd / consumo) : 0
  const falta = faltaUsar(estado, r, hoje.value)
  if (falta !== null) return r.estoque.qtd >= falta ? 'dá até o fim do tratamento' : `não dá até o fim: faltariam ${Math.ceil(falta - r.estoque.qtd)}`
  return dias === 1 ? 'dá para 1 dia' : `dá para uns ${dias} dias`
})
const estoqueFalta = computed(() => estoqueNota.value.startsWith('não dá'))

function addHora() {
  if (!novaHora.value) return
  if (!f.horarios.some((h) => h.h === novaHora.value)) f.horarios.push({ h: novaHora.value, dose: null })
  f.horarios.sort((a, b) => minutos(a.h) - minutos(b.h))
  novaHora.value = ''
}
const tirarHora = (h) => { f.horarios = f.horarios.filter((x) => x !== h) }
function atalho(a) {
  if (a === 'alternado') Object.assign(f, { rep: 'ciclo', sim: 1, nao: 1 })
  if (a === 'semanal') Object.assign(f, { rep: 'semana', dias: [(new Date(f.inicio + 'T12:00').getDay() + 6) % 7] })
  if (a === '21') Object.assign(f, { rep: 'ciclo', sim: 21, nao: 7 })
}
const alternaDia = (i) => { f.dias = f.dias.includes(i) ? f.dias.filter((d) => d !== i) : [...f.dias, i] }

function salvar() {
  erro.value = ''
  if (!f.nome.trim()) { erro.value = 'Escreva o nome do remédio.'; return }
  if (ehTratamento && !horariosFinais.value.length) { erro.value = 'Coloque pelo menos um horário.'; return }
  if (ehTratamento && f.rep === 'semana' && !f.dias.length) { erro.value = 'Escolha pelo menos um dia da semana.'; return }
  const v = vinculo.value && estado.remedios.find((r) => r.id === vinculo.value.id)
  if (v && v.tipo === 'guardado' && tipo !== 'guardado') {
    // O remédio guardado vira este tratamento (ou SOS): o mesmo cadastro, o mesmo estoque.
    salvarRemedio({ ...v, ...rascunho.value, id: v.id, paraQuem: v.paraQuem, criadoEm: v.criadoEm })
  } else if (v && tipo === 'guardado') {
    // Guardar um remédio que já está em tratamento: só atualiza o estoque dele.
    salvarRemedio({ ...v, estoque: rascunho.value.estoque ?? v.estoque })
  } else {
    salvarRemedio(rascunho.value)
  }
  fechar()
  avisar(`${nomeCompleto(rascunho.value)} ${original ? 'atualizado' : v ? 'atualizado com o estoque que já existia' : 'guardado'}`)
}
function apagar() {
  apagarRemedio(original.id)
  fechar()
  avisar(`${nomeCompleto(original)} apagado`)
}
</script>

<template>
  <Janela :titulo="titulo" sair="Cancelar">
    <section class="bloco nome-bloco">
      <div class="nome-linha">
        <div class="campo nome-campo">
          <label for="rem-nome">Nome completo</label>
          <div class="entrada"><input id="rem-nome" v-model="f.nome" autocomplete="off" maxlength="60" placeholder="Como está na caixa" @focus="focoNome = true" @blur="sairDoNome"></div>
        </div>
        <div class="campo conc-campo">
          <label for="rem-conc">Concentração</label>
          <div class="entrada conc">
            <input id="rem-conc" v-model="f.conc" type="number" min="0" step="any" inputmode="decimal" class="num" placeholder="—" aria-describedby="rem-unidade">
            <div id="rem-unidade" class="unidades" role="radiogroup" aria-label="Unidade da concentração">
              <button v-for="u in UNIDADES" :key="u" type="button" role="radio" :aria-checked="f.unidade === u" @click="f.unidade = u; unidadeTocada = true">{{ u }}</button>
            </div>
          </div>
        </div>
      </div>
      <div v-if="sugestoes.length" class="sugestoes" role="listbox" aria-label="Remédios já cadastrados">
        <button v-for="r in sugestoes" :key="r.id" type="button" role="option" class="sugestao" @mousedown.prevent @click="escolherSugestao(r)">
          <span class="quadro-icone pequeno"><Icone :nome="r.forma" :tam="16" /></span>
          <b>{{ nomeCompleto(r) }}</b><small class="num">{{ situacaoDe(r) }}</small>
        </button>
      </div>
      <p class="nota com-icone"><Icone nome="info" :tam="14" :traco="1.6" />Mesmo nome com outra concentração é outro remédio.</p>
      <div v-if="existente" class="ja-tem" role="status">
        <p><b>Você já tem {{ nomeCompleto(existente) }}</b> {{ situacaoDe(existente) }}. {{ vinculo?.id === existente.id ? 'Vai usar esse estoque.' : 'Usar esse estoque?' }}</p>
        <div v-if="vinculo?.id !== existente.id" class="linha-botoes">
          <button type="button" class="botao cheio cresce pequeno" @click="usarEsse(existente)">Usar este</button>
          <button type="button" class="botao suave cresce pequeno" @click="ehOutro(existente)">É outro remédio</button>
        </div>
        <button v-else type="button" class="link" @click="ehOutro(existente)">Desfazer: é outro remédio</button>
      </div>
    </section>

    <div class="campo">
      <span class="titulo">{{ ehTratamento ? 'Como é e quando toma' : 'Como é' }}</span>
      <div class="ladrilhos">
        <button type="button" class="ladrilho" :aria-expanded="aberta === 'forma'" @click="aberta = aberta === 'forma' ? null : 'forma'"><small>Forma</small><b>{{ fm.nome }}</b></button>
        <button v-if="ehTratamento" type="button" class="ladrilho" :aria-expanded="aberta === 'repete'" @click="aberta = aberta === 'repete' ? null : 'repete'"><small>Repete</small><b>{{ frequenciaTexto({ repete }) }}</b></button>
        <button v-if="ehTratamento" type="button" class="ladrilho" :aria-expanded="aberta === 'comeca'" @click="aberta = aberta === 'comeca' ? null : 'comeca'"><small>Começa</small><b class="num">{{ f.inicio === hoje ? 'Hoje, ' : '' }}{{ dataCurta(f.inicio) }}</b></button>
      </div>
      <p v-if="!aberta" class="nota">Toque para escolher.</p>
      <div v-if="aberta === 'forma'" class="bloco dentro-bloco">
        <div class="opcoes" role="radiogroup" aria-label="Forma">
          <button v-for="o in FORMAS" :key="o.id" type="button" role="radio" class="opcao com-icone" :aria-checked="f.forma === o.id" @click="trocarForma(o.id); aberta = null"><Icone :nome="o.id" :tam="18" />{{ o.nome }}</button>
        </div>
      </div>
      <div v-if="aberta === 'repete'" class="bloco dentro-bloco">
        <div class="opcoes" role="radiogroup" aria-label="Repete">
          <button v-for="o in [['diario', 'Todo dia'], ['semana', 'Dias da semana'], ['horas', 'A cada X horas'], ['ciclo', 'Ciclo']]" :key="o[0]" type="button" role="radio" class="opcao" :aria-checked="f.rep === o[0]" @click="f.rep = o[0]">{{ o[1] }}</button>
        </div>
        <div v-if="f.rep === 'semana'" class="opcoes" role="group" aria-label="Dias da semana">
          <button v-for="(l, i) in DIAS_LETRA" :key="i" type="button" class="opcao dia" :aria-pressed="f.dias.includes(i)" :aria-label="DIAS_NOME[i]" @click="alternaDia(i)">{{ l }}</button>
        </div>
        <label v-if="f.rep === 'horas'" class="entrada"><span class="apoio">A cada</span><input v-model.number="f.cada" type="number" min="1" max="24" class="curto num" aria-label="Intervalo em horas"><span class="apoio">horas</span></label>
        <div v-if="f.rep === 'ciclo'" class="linha-botoes">
          <label class="entrada" style="flex:1"><input v-model.number="f.sim" type="number" min="1" class="curto num" aria-label="Dias sim"><span class="apoio">dias sim</span></label>
          <label class="entrada" style="flex:1"><input v-model.number="f.nao" type="number" min="1" class="curto num" aria-label="Dias não"><span class="apoio">dias não</span></label>
        </div>
        <div class="opcoes" aria-label="Atalhos">
          <button type="button" class="opcao" @click="atalho('alternado')">Dia sim, dia não</button>
          <button type="button" class="opcao" @click="atalho('semanal')">1 vez por semana</button>
          <button type="button" class="opcao" @click="atalho('21')">21 + 7</button>
        </div>
      </div>
      <div v-if="aberta === 'comeca'" class="bloco dentro-bloco">
        <label class="entrada"><input v-model="f.inicio" type="date" class="num" aria-label="Data de início"></label>
      </div>
    </div>

    <section v-if="ehTratamento" class="bloco">
      <span class="titulo-campo">{{ f.rep === 'horas' ? 'Primeiro horário' : 'Horários' }}</span>
      <div class="opcoes">
        <button v-for="h in (f.rep === 'horas' ? f.horarios.slice(0, 1) : f.horarios)" :key="h.h" type="button" class="hora-chip num" :aria-label="`Tirar o horário ${h.h}`" @click="tirarHora(h)">{{ horaCurta(h.h) }}<Icone nome="mais" :tam="14" :traco="2" style="transform:rotate(45deg)" /></button>
        <label v-if="f.rep !== 'horas' || !f.horarios.length" class="hora-nova">
          <Icone nome="mais" :tam="16" :traco="2" />
          <input v-model="novaHora" type="time" class="num" aria-label="Novo horário" @change="addHora">
        </label>
      </div>
      <p v-if="f.rep === 'horas' && horariosFinais.length" class="nota num">No dia fica assim: {{ horariosFinais.map((h) => horaCurta(h.h)).join(' · ') }}</p>
      <div v-if="madrugada" class="faixa info solta"><Icone nome="info" :tam="16" :traco="1.6" /><span>Um dos horários cai de madrugada. Se for isso mesmo, pode salvar.</span></div>
      <span class="titulo-campo">Por quanto tempo</span>
      <div class="segmento dentro-bloco" role="radiogroup" aria-label="Por quanto tempo">
        <button v-for="o in [['continuo', 'Uso contínuo'], ['dias', 'Dias'], ['doses', 'Doses']]" :key="o[0]" type="button" role="radio" :aria-checked="f.dur === o[0]" @click="f.dur = o[0]">{{ o[1] }}</button>
      </div>
      <label v-if="f.dur !== 'continuo'" class="entrada"><input v-model.number="f.durN" type="number" min="1" class="curto num" :aria-label="f.dur === 'dias' ? 'Número de dias' : 'Número de doses'"><span class="apoio">{{ f.dur === 'dias' ? 'dias, a partir do começo' : 'doses no total' }}</span></label>
    </section>

    <section class="bloco">
      <span class="titulo-campo">{{ contado ? 'Quantidade em casa' : 'Como está o frasco' }}</span>
      <div v-if="contado" class="qtd-linha">
        <label class="entrada qtd"><input v-model="f.qtd" type="number" min="0" step="0.5" class="curto num" aria-label="Quantidade em casa" @input="f.temEstoque = true"><span class="unidade">{{ fm.varios }}</span></label>
        <button type="button" class="nao-sei" :aria-pressed="naoSei" @click="alternarNaoSei"><Icone v-if="naoSei" nome="feito" :tam="14" :traco="2.6" />Não sei agora</button>
      </div>
      <div v-else class="opcoes" role="radiogroup" aria-label="Nível do frasco">
        <button v-for="o in NIVEIS_ESTOQUE" :key="o.id" type="button" role="radio" class="opcao" :aria-checked="f.temEstoque && f.nivel === o.id" @click="f.temEstoque = true; f.nivel = o.id">{{ o.nome }}</button>
        <button type="button" role="radio" class="opcao" :aria-checked="!f.temEstoque" @click="f.temEstoque = false">Não sei agora</button>
      </div>
      <span v-if="contado && estoqueNota && !estoqueFalta" class="nota num">{{ estoqueNota }}</span>
      <label v-if="f.temEstoque" class="aviso-acabando">
        <span class="linha-texto"><b>Me avise quando estiver acabando</b><small>{{ !contado ? 'Quando o frasco estiver acabando.' : ehTratamento ? `Uns ${original?.avisoReposicao ?? 7} dias antes de acabar.` : `Quando sobrarem ${original?.avisoQtd ?? 3} ou menos.` }}</small></span>
        <input v-model="f.avisar" type="checkbox" class="interruptor">
      </label>
      <template v-if="f.temEstoque">
        <span class="titulo-campo validade-titulo">Validade <small>(opcional)</small></span>
        <div v-for="(l, i) in f.lotes" :key="i" class="lote">
          <span v-if="l.nova" class="lote-rotulo">Compra nova</span>
          <div class="lote-linha">
            <label class="entrada"><Icone nome="agenda" :tam="18" :traco="1.6" /><input v-model="l.v" type="date" class="num" :aria-label="`Validade da caixa ${i + 1}`"></label>
            <label v-if="contado && (l.nova || f.lotes.length > 1)" class="entrada lote-q"><input v-model="l.q" type="number" min="0" step="0.5" class="curto num" :aria-label="`Quantidade da caixa ${i + 1}`" :placeholder="l.nova ? 'Qtd.' : 'Qtd.'"><span class="unidade">{{ fm.varios }}</span></label>
            <button type="button" class="tira-lote" :aria-label="`Tirar a caixa ${i + 1}`" @click="f.lotes.splice(i, 1)"><Icone nome="fechar" :tam="18" :traco="1.8" /></button>
          </div>
        </div>
        <div class="lote-botoes">
          <button v-if="!f.lotes.length || contado" type="button" class="botao contorno pequeno" @click="novaCaixa(false)"><Icone nome="agenda" :tam="16" :traco="1.6" />{{ f.lotes.length ? 'Outra caixa' : 'Anotar validade' }}</button>
          <button v-if="original && contado" type="button" class="botao contorno pequeno" @click="novaCaixa(true)"><Icone nome="mais" :tam="16" :traco="1.8" />Registrar compra</button>
        </div>
        <span v-if="contado && f.lotes.length > 1" class="nota">Uma data por caixa. Ao tomar, o app usa primeiro a caixa que vence antes.</span>
        <span v-if="somaCompra" class="nota num">Ao salvar, soma {{ numero(somaCompra) }} {{ fm.varios }} ao que você tem em casa.</span>
      </template>
      <div v-if="estoqueFalta" class="faixa atencao solta"><Icone nome="atencao" :tam="16" :traco="1.8" /><span class="num">Atenção · {{ estoqueNota }}</span></div>
    </section>

    <div v-if="tipo === 'sos'" class="campo">
      <span class="titulo">O que você quer ver na hora de tomar (opcional)</span>
      <label class="entrada"><span class="apoio">Intervalo de</span><input v-model.number="f.intervalo" type="number" min="0" step="0.5" class="curto num" aria-label="Intervalo mínimo em horas"><span class="apoio">horas</span></label>
      <label class="entrada"><span class="apoio">No máximo</span><input v-model.number="f.maximo" type="number" min="0" class="curto num" aria-label="Máximo de vezes por dia"><span class="apoio">vezes por dia</span></label>
      <div class="faixa info solta"><Icone nome="info" :tam="16" :traco="1.6" /><span>Preencha conforme a orientação do seu médico ou da bula. O Airmed só mostra o que você anotou e a última vez que tomou. Ele nunca bloqueia.</span></div>
    </div>

    <div class="cartao">
      <button type="button" class="mais-detalhes" :aria-expanded="detalhes" @click="detalhes = !detalhes">
        <span><strong>Mais detalhes</strong><small class="apoio">Opcional: dose, observação{{ ehTratamento ? ' e até quando pode tomar' : '' }}</small></span>
        <Icone nome="baixo" :tam="20" :traco="1.8" :style="{ color: 'var(--primaria)', transform: detalhes ? 'rotate(180deg)' : 'none' }" />
      </button>
      <div v-if="detalhes" class="detalhes">
        <div class="campo">
          <span class="titulo">Dose de cada vez</span>
          <label class="entrada"><input v-model.number="f.dose" type="number" min="0" step="0.5" class="curto num" aria-label="Dose de cada vez"><span class="apoio">{{ fm.varios }}</span></label>
        </div>
        <div v-if="ehTratamento && f.rep !== 'horas' && f.horarios.length > 1" class="campo">
          <span class="titulo">Dose diferente em algum horário</span>
          <label v-for="h in f.horarios" :key="h.h" class="dose-linha">
            <span class="num">{{ horaCurta(h.h) }}</span>
            <span class="entrada"><input v-model="h.dose" type="number" min="0" step="0.5" class="curto num" :placeholder="String(f.dose)" :aria-label="`Dose das ${h.h}`"><span class="apoio">{{ doseTexto(h.dose === null || h.dose === '' ? Number(f.dose) || 1 : Number(h.dose), f.forma) }}</span></span>
          </label>
        </div>
        <div v-if="ehTratamento" class="campo">
          <span class="titulo">Até quando posso tomar depois do horário</span>
          <div class="opcoes" role="radiogroup" aria-label="Até quando posso tomar">
            <button v-for="j in JANELAS" :key="j.v" type="button" role="radio" class="opcao" :aria-checked="f.janela === j.v" @click="f.janela = f.janela === j.v ? null : j.v">{{ j.nome }}</button>
          </div>
          <div class="faixa info solta"><Icone nome="info" :tam="16" :traco="1.6" /><span>Conforme a orientação do seu médico ou da bula. Se deixar em branco, o Airmed lembra por 1 hora.</span></div>
        </div>
        <div class="campo">
          <label for="rem-obs">Observação</label>
          <div class="entrada"><input id="rem-obs" v-model="f.obs" maxlength="120" placeholder="Ex.: tomar com comida" style="font-weight:500"></div>
        </div>
      </div>
    </div>

    <template v-if="original">
      <button v-if="!confirmaApagar" type="button" class="botao perigo" @click="confirmaApagar = true"><Icone nome="lixeira" :tam="18" />Apagar este remédio</button>
      <div v-else class="bloco apagar">
        <p><strong>Apagar {{ nomeCompleto(original) }}?</strong> O histórico dele também sai. Não dá para desfazer.</p>
        <div class="linha-botoes"><button type="button" class="botao suave cresce" @click="confirmaApagar = false">Manter</button><button type="button" class="botao perigo cresce" @click="apagar">Apagar</button></div>
      </div>
    </template>

    <template #pe>
      <div style="flex:1;display:flex;flex-direction:column;gap:8px">
        <p v-if="erro" class="erro" role="alert">{{ erro }}</p>
        <button type="button" class="botao cheio grande" @click="salvar">Salvar remédio</button>
      </div>
    </template>
  </Janela>
</template>

<style scoped>
.nome-bloco { gap: 10px; }
.nome-linha { display: flex; gap: 8px; align-items: flex-end; }
.nome-campo { flex: 1; min-width: 0; }
.conc-campo { width: 148px; flex-shrink: 0; }
.entrada.conc { padding: 0 4px 0 12px; gap: 4px; }
.entrada.conc input { width: 100%; min-width: 40px; }
.unidades { display: flex; gap: 2px; padding: 3px; border-radius: 12px; background: var(--cartao); flex-shrink: 0; }
.unidades button { min-width: 30px; min-height: 30px; padding: 0 6px; border-radius: 9px; font-size: 12px; font-weight: 700; color: var(--apoio); text-align: center; }
.unidades button[aria-checked='true'] { background: var(--chip); color: var(--sobre-chip); font-weight: 800; }
.sugestoes { display: flex; flex-direction: column; border-radius: 16px; border: 1px solid var(--borda); overflow: hidden; }
.sugestao { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 12px; }
.sugestao + .sugestao { border-top: 1px solid var(--borda); }
.sugestao b { font-size: 15px; font-weight: 800; }
.sugestao small { margin-left: auto; font-size: 12px; color: var(--apoio); text-align: right; }
.com-icone { display: flex; align-items: center; gap: 6px; }
.ja-tem { display: flex; flex-direction: column; gap: 10px; padding: 12px 14px; border-radius: 16px; background: var(--cartao-2); font-size: 14px; line-height: 20px; }
.ja-tem .link { align-self: flex-start; min-height: 36px; font-size: 13px; font-weight: 700; color: var(--primaria); text-decoration: underline; }
.botao.pequeno { min-height: 44px; font-size: 14px; }
.ladrilhos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.ladrilho { display: flex; flex-direction: column; gap: 2px; min-height: 64px; padding: 10px 12px; border-radius: 20px; background: var(--cartao); box-shadow: var(--sombra-leve); }
.ladrilho small { font-size: 12px; font-weight: 600; color: var(--apoio); }
.ladrilho b { font-size: 14px; font-weight: 800; color: var(--primaria); overflow-wrap: anywhere; }
.ladrilho[aria-expanded='true'] { outline: 2px solid var(--primaria); outline-offset: -2px; }
.dentro-bloco { gap: 12px; }
.titulo-campo { font-size: 13px; font-weight: 700; color: var(--apoio); }
.hora-chip { display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 12px 0 14px; border-radius: 14px; background: var(--chip); color: var(--sobre-chip); font-size: 16px; font-weight: 800; }
.hora-nova { display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 12px; border-radius: 14px; border: 1.5px dashed var(--apoio); font-size: 14px; font-weight: 700; }
.hora-nova input { border: 0; outline: 0; background: transparent; font-weight: 700; }
.validade-titulo { margin-top: 10px; }
.aviso-acabando { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 0; cursor: pointer; }
.aviso-acabando .linha-texto { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.aviso-acabando small { font-size: 13px; color: var(--apoio); }
.validade-titulo small { font-weight: 600; color: var(--apoio); }
.lote { display: flex; flex-direction: column; gap: 4px; }
.lote-rotulo { font-size: 12px; font-weight: 800; color: var(--primaria); }
.lote-linha { display: grid; grid-template-columns: 1fr 44px; gap: 8px; align-items: center; }
.lote-linha > .entrada { min-width: 0; }
.lote-linha > .entrada.lote-q { grid-column: 1; grid-row: 2; }
.lote-linha > .tira-lote { grid-column: 2; grid-row: 1; }
.tira-lote { width: 44px; height: 44px; border-radius: 14px; display: flex; align-items: center; justify-content: center; color: var(--apoio); flex-shrink: 0; }
.lote-botoes { display: flex; gap: 8px; flex-wrap: wrap; }
.lote-botoes .botao { min-height: 44px; padding: 0 14px; gap: 6px; font-size: 14px; display: inline-flex; align-items: center; }
.qtd-linha { display: flex; gap: 8px; align-items: center; }
.qtd { flex: 1; min-width: 0; }
.nao-sei { display: flex; align-items: center; gap: 6px; min-height: 52px; padding: 0 12px; border-radius: 16px; border: 1.5px solid var(--borda); font-size: 13px; font-weight: 700; color: var(--apoio); flex-shrink: 0; }
.nao-sei[aria-pressed='true'] { border-color: var(--primaria); background: var(--chip); color: var(--sobre-chip); }
.mais-detalhes { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 56px; padding: 8px 16px; }
.mais-detalhes span { display: flex; flex-direction: column; gap: 2px; flex: 1; }
.mais-detalhes strong { font-size: 15px; font-weight: 800; }
.mais-detalhes small { font-size: 12px; }
.detalhes { display: flex; flex-direction: column; gap: 18px; padding: 4px 16px 16px; }
.dose-linha { display: flex; align-items: center; gap: 10px; }
.dose-linha > .num { width: 52px; font-size: 15px; font-weight: 800; }
.dose-linha .entrada { flex: 1; }
.apagar { font-size: 14px; }
</style>
