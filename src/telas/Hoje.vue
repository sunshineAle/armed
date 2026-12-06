<script setup>
import { computed, ref } from 'vue'
import { estado, relogio, hoje, agoraMin, marcar, desfazer, adiar, remedioPor } from '../nucleo/dados.js'
import { diaComSituacao, rosetaSemana, diasCuidados, fimDaJanela, pendentesAnteriores, estoqueInfo, terminado, validadeInfo, TEXTO_DESCARTE } from '../nucleo/motor.js'
import { minutos, deMin, dataLonga, diaSemana, horaDe, horaReal, duracao } from '../nucleo/tempo.js'
import { forma, nomeCompleto } from '../nucleo/formas.js'
import { abrir, avisar } from '../nucleo/ui.js'
import { diasSemBackup, backupDevido } from '../nucleo/backup.js'
import { permEstado, pedirPermissao, notificar } from '../nucleo/avisos.js'
import { atualizacao, baixarAtualizacao } from '../nucleo/nativo.js'
import Icone from '../componentes/Icone.vue'
import Roseta from '../componentes/Roseta.vue'
import HeroFolhas from '../componentes/HeroFolhas.vue'

const feitosAbertos = ref(false)
// Ficou sem resposta nos dias anteriores: dá para confirmar depois se fez ou não.
const anterioresAbertos = ref(true)
const anteriores = computed(() => {
  const grupos = []
  for (const oc of pendentesAnteriores(estado, hoje.value)) {
    let g = grupos[grupos.length - 1]
    if (!g || g.data !== oc.data) { g = { data: oc.data, nome: nomeDia(oc.data), itens: [] }; grupos.push(g) }
    g.itens.push(oc)
  }
  return grupos
})
const nAnteriores = computed(() => anteriores.value.reduce((n, g) => n + g.itens.length, 0))
function nomeDia(data) {
  const n = Math.round((new Date(hoje.value + 'T12:00') - new Date(data + 'T12:00')) / 864e5)
  const dia = new Date(data + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'numeric' })
  return n === 1 ? `Ontem · ${dia}` : dia
}
function confirmarDepois(oc, fez) {
  marcar(oc, fez ? 'feito' : 'pulado', new Date(`${oc.data}T${oc.hora || '12:00'}:00`), { depois: true })
  const quando = nomeDia(oc.data).split(' · ')[0].toLowerCase()
  const texto = fez ? (oc.tipo === 'rem' ? `${oc.verbo.toLowerCase()}` : 'feito') : (oc.tipo === 'rem' ? 'não tomei' : 'não fiz')
  avisar(`${oc.titulo} (${quando}): ${texto}`, { nome: 'Desfazer', fazer: () => desfazer(oc.chave) })
}
const perm = permEstado
async function ligarNotificacoes() {
  perm.value = await pedirPermissao()
  if (perm.value === 'granted') notificar(horaDe(new Date()), [{ tipo: 'rot', titulo: 'Notificações ligadas' }])
}
// Lembrete de backup: depois de uma semana sem (ou nunca), para quem tem dados de verdade.
const lembreteBackup = computed(() => {
  if (!(estado.remedios.length + estado.rotinas.length)) return ''
  if (!backupDevido(estado.backup, relogio.agora)) return ''
  const d = diasSemBackup(estado.backup?.ultimo, relogio.agora)
  return d === null ? 'Hora do primeiro backup. Se este aparelho se perder, os dados vão junto.' : `Faz ${d} dias que você não faz backup.`
})
const itens = computed(() => diaComSituacao(estado, hoje.value, hoje.value, agoraMin.value))
const resolvido = (s) => s === 'feito' || s === 'pulado'
const total = computed(() => itens.value.length)
const nFeitos = computed(() => itens.value.filter((i) => i.sit === 'feito').length)
const nAtrasados = computed(() => itens.value.filter((i) => i.sit === 'atrasado').length)
const nAtencao = computed(() => itens.value.filter((i) => i.sit === 'atencao').length)
const semana = computed(() => rosetaSemana(estado, hoje.value))
const cuidados = computed(() => diasCuidados(semana.value))
const hojeNaRoseta = computed(() => semana.value.find((d) => d.hoje))
// Bloco "Remédios hoje": doses do dia (feitas e total).
const remHoje = computed(() => {
  const rem = itens.value.filter((i) => i.tipo === 'rem')
  const f = rem.filter((i) => i.sit === 'feito').length
  return { feitos: f, total: rem.length, faltam: rem.filter((i) => !resolvido(i.sit)).length }
})
// Aviso de validade: o remédio que vence primeiro (dentro do prazo de aviso) ou já vencido.
const avisoValidade = computed(() => {
  const lista = estado.remedios.map((r) => ({ r, v: validadeInfo(r, hoje.value, estado.prefs.avisosValidade ?? [30, 7]) }))
    .filter((x) => x.v?.aviso).sort((a, b) => a.v.dias - b.v.dias)
  return lista.length ? { r: lista[0].r, v: lista[0].v, texto: `${nomeCompleto(lista[0].r)}: ${lista[0].v.texto.toLowerCase()}` } : null
})
// Aviso de estoque: o remédio em tratamento que acaba primeiro (só quando está na hora de repor).
const avisoEstoque = computed(() => {
  const lista = estado.remedios.filter((r) => r.tipo === 'tratamento' && r.estoque && !terminado(estado, r, hoje.value))
    .map((r) => ({ r, e: estoqueInfo(estado, r, hoje.value) }))
    .filter((x) => x.e.repor || x.e.acabando)
    .sort((a, b) => (a.e.dias ?? 0) - (b.e.dias ?? 0))
  if (!lista.length) return null
  const { r, e } = lista[0]
  return { r, texto: e.acabando ? `${nomeCompleto(r)} está acabando` : (e.dias <= 0 ? `${nomeCompleto(r)} acabou` : `${nomeCompleto(r)} acaba em ${e.dias} ${e.dias === 1 ? 'dia' : 'dias'}`) }
})

// Remédios do mesmo horário e na mesma situação viram uma linha só.
const linhas = computed(() => {
  const saida = []
  for (const it of itens.value.filter((i) => !resolvido(i.sit))) {
    const ant = saida[saida.length - 1]
    if (it.tipo === 'rem' && ant?.tipo === 'rem' && ant.hora === it.hora && ant.sit === it.sit) ant.itens.push(it)
    else saida.push({ ...it, itens: [it] })
  }
  const proximo = saida.find((l) => l.sit === 'futuro' && l.hora)
  return saida.map((l) => ({
    ...l,
    grupo: l.itens.length > 1,
    proximo: l === proximo,
    t: l.itens.length > 1 ? `${l.itens.length} remédios` : l.titulo,
    d: l.itens.length > 1 ? l.itens.map((i) => i.titulo).join(' · ') : l.detalhe,
  }))
})

const faltam = (hora) => duracao(Math.max(minutos(hora) - agoraMin.value, 0))
// Card do topo: o que precisa de você agora; sem urgência, o próximo.
const topo = computed(() => {
  const L = linhas.value
  const alvo = L.find((l) => l.sit === 'atencao')
    || L.find((l) => l.sit === 'aberto' && (l.tipo === 'rem' || l.nivel === 'cobrar'))
    || L.find((l) => l.proximo)
  if (!alvo) return null
  const fim = fimDaJanela(alvo)
  const depois = L.find((l) => l !== alvo && l.hora && minutos(l.hora) > agoraMin.value)
  return { ...alvo, fim, urgente: alvo.sit === 'atencao', naHora: alvo.sit === 'aberto', depois }
})

const PERIODOS = [['Manhã', 0, 720], ['Tarde', 720, 1080], ['Noite', 1080, 1440]]
const grupos = computed(() => {
  const L = linhas.value
  if (estado.prefs.vista === 'categoria') {
    const nomes = [...new Set(L.map((l) => l.categoria))]
    return nomes.map((nome) => ({ nome, itens: L.filter((l) => l.categoria === nome) }))
  }
  const saida = PERIODOS.map(([nome, de, ate]) => {
    const doPeriodo = L.filter((l) => l.hora && minutos(l.hora) >= de && minutos(l.hora) < ate)
    const agoraAqui = agoraMin.value >= de && agoraMin.value < ate
    if (agoraAqui && doPeriodo.length) {
      const pos = doPeriodo.findIndex((l) => minutos(l.hora) > agoraMin.value)
      doPeriodo.splice(pos < 0 ? doPeriodo.length : pos, 0, { agora: true, chave: 'agora' })
    }
    return { nome, itens: doPeriodo }
  })
  saida.push({ nome: 'A qualquer hora', itens: L.filter((l) => !l.hora) })
  return saida.filter((g) => g.itens.length)
})

const feitos = computed(() => {
  const doDia = itens.value.filter((i) => resolvido(i.sit)).map((i) => ({
    chave: i.chave, h: i.hora || '—', t: i.titulo, feito: i.sit === 'feito',
    d: i.sit === 'feito' ? `${i.tipo === 'rem' ? i.verbo.toLowerCase() : 'feito'} às ${horaReal(i.registro.horaReal)}` : 'Pulado',
  }))
  const sos = estado.registros.filter((g) => g.tipo === 'sos' && g.data === hoje.value).map((g) => {
    const r = remedioPor(g.refId)
    return { chave: g.chave, h: 'SOS', t: r?.nome || 'SOS', feito: true, sos: true, d: `${forma(r?.forma).verbo.toLowerCase()} às ${horaReal(g.horaReal)}` }
  })
  return [...doDia, ...sos]
})
const resumoFeitos = computed(() => {
  const f = feitos.value
  const p = f.filter((x) => !x.feito).length
  const s = f.filter((x) => x.sos).length
  return [p ? `${p} ${p === 1 ? 'pulado' : 'pulados'}` : '', s ? `${s} SOS` : ''].filter(Boolean).join(' · ')
})

function feito(linha) {
  for (const it of linha.itens) marcar(it, 'feito')
  const nome = linha.grupo ? `${linha.itens.length} remédios` : linha.titulo
  const verbo = linha.tipo === 'rem' ? linha.itens[0].verbo.toLowerCase() : 'feito'
  avisar(`${nome}: ${verbo} às ${horaReal(horaDe(new Date()))}`, { nome: 'Desfazer', fazer: () => linha.itens.forEach((it) => desfazer(it.chave)) })
}
function pular(linha) {
  for (const it of linha.itens) marcar(it, 'pulado')
  avisar(`${linha.t}: pulado`, { nome: 'Desfazer', fazer: () => linha.itens.forEach((it) => desfazer(it.chave)) })
}
function adiar10(linha) {
  adiar(linha.data, linha.hora, 10)
  avisar('Adiado: lembro de novo em 10 min')
}
const detalhe = (linha) => abrir('detalhe', { chaves: linha.itens.map((i) => i.chave) })
const icone = (l) => (l.tipo === 'rem' ? 'capsula' : 'rotina')
</script>

<template>
  <header class="cabeca">
    <div><small>{{ dataLonga(hoje) }}</small><h1>Hoje</h1></div>
    <span v-if="total" class="pilula num" :aria-label="`${nFeitos} de ${total} feitos hoje`"><Icone nome="feito" :tam="16" :traco="2" />{{ nFeitos }} de {{ total }}</span>
  </header>

  <div v-if="perm === 'default' && itens.some((i) => i.hora)" class="faixa info solta lembrete-backup">
    <Icone nome="lembrar" :tam="16" :traco="1.6" />
    <span style="flex:1">Ligue as notificações para o Airmed avisar na hora.</span>
    <button type="button" @click="ligarNotificacoes">Ligar</button>
  </div>
  <div v-if="atualizacao.nova" class="faixa info solta lembrete-backup">
    <Icone nome="baixar" :tam="16" :traco="1.8" />
    <span style="flex:1">Tem versão nova do Airmed.</span>
    <button type="button" @click="baixarAtualizacao">Atualizar</button>
  </div>
  <div v-if="lembreteBackup" class="faixa info solta lembrete-backup">
    <Icone nome="info" :tam="16" :traco="1.6" />
    <span style="flex:1">{{ lembreteBackup }}</span>
    <button type="button" @click="abrir('backupRapido')">Fazer backup</button>
  </div>

  <div v-if="!total && !feitos.length" class="cartao vazio">
    <strong>Nada marcado para hoje</strong>
    <span>Toque no + para cadastrar um remédio ou uma rotina.</span>
    <button type="button" class="botao cheio" @click="abrir('mais')">Adicionar</button>
  </div>

  <div v-else class="hoje-grade">
    <div>
      <section v-if="topo" class="hero" aria-live="polite">
        <HeroFolhas />
        <span class="hero-rotulo">{{ topo.urgente || topo.naHora ? 'O que precisa de você agora' : 'Próximo' }}</span>
        <strong class="hero-titulo">{{ topo.t }}</strong>
        <span class="hero-sub num">
          <template v-if="topo.urgente || topo.naHora">Era às {{ topo.hora }}<template v-if="!topo.grupo && topo.d"> · {{ topo.d }}</template><template v-if="topo.fim"> · você anotou: até {{ topo.fim >= 1440 ? 'o fim do dia' : deMin(topo.fim) }}</template></template>
          <template v-else>{{ topo.hora }} · {{ topo.d }}</template>
        </span>
        <span class="hero-chips">
          <span v-if="topo.urgente" class="chip atencao"><Icone nome="atencao" :tam="14" :traco="1.8" />Fecha em {{ duracao(topo.fim - agoraMin) }}</span>
          <span v-else-if="topo.naHora" class="chip">Desde {{ topo.hora }}</span>
          <span v-else class="chip num">Em {{ faltam(topo.hora) }}</span>
        </span>
        <div class="linha-botoes">
          <button type="button" class="botao cheio cresce" @click="feito(topo)">{{ topo.grupo ? 'Tomei todos' : (topo.tipo === 'rem' ? topo.verbo : 'Fiz') }}</button>
          <button v-if="topo.urgente" type="button" class="botao contorno lado" @click="pular(topo)">Pular</button>
          <button v-else-if="topo.naHora" type="button" class="botao contorno lado" @click="adiar10(topo)">Adiar 10 min</button>
          <button v-else type="button" class="botao contorno lado" @click="detalhe(topo)">Detalhes</button>
        </div>
        <span v-if="topo.depois" class="num hero-depois">Depois: {{ topo.depois.hora }} · {{ topo.depois.t }}</span>
      </section>
      <section v-else class="hero" aria-live="polite">
        <HeroFolhas />
        <span class="hero-rotulo">Hoje</span>
        <strong class="hero-titulo">Tudo em dia</strong>
        <span class="hero-sub">{{ nFeitos }} {{ nFeitos === 1 ? 'feito' : 'feitos' }} hoje. Bom trabalho.</span>
      </section>

      <div class="bento">
        <button type="button" class="bloco semana-bloco" :aria-label="`Semana: ${cuidados} ${cuidados === 1 ? 'dia cuidado' : 'dias cuidados'}. Abrir a semana dia a dia`" @click="abrir('semana')">
          <Roseta :semana="semana" :tam="72" />
          <span class="semana-texto">
            <span class="miudo">Semana</span>
            <b>{{ cuidados }} {{ cuidados === 1 ? 'dia cuidado' : 'dias cuidados' }}</b>
            <span v-if="hojeNaRoseta?.estado !== 'cheio'" class="miudo">hoje ainda em aberto</span>
            <span class="miudo ver-semana">Ver a semana<Icone nome="direita" :tam="14" :traco="2" /></span>
          </span>
        </button>
        <section v-if="remHoje.total" class="bloco suave">
          <span class="titulo-bloco">Remédios hoje</span>
          <span class="numero-grande">{{ remHoje.feitos }} de {{ remHoje.total }}</span>
          <span v-if="remHoje.faltam" class="chip falta">{{ remHoje.faltam === 1 ? 'falta só 1' : `faltam ${remHoje.faltam}` }}</span>
          <span v-else class="chip falta"><Icone nome="feito" :tam="12" :traco="2.5" />todos</span>
        </section>
        <section v-else class="bloco suave">
          <span class="titulo-bloco">Feitos hoje</span>
          <span class="numero-grande">{{ nFeitos }} de {{ total }}</span>
        </section>
      </div>

      <section v-if="nAtrasados || nAtencao" class="bloco situacao-bloco" aria-label="Situação">
        <span v-if="nAtrasados" class="sit atrasado"><Icone nome="atrasado" :tam="16" :traco="1.8" />{{ nAtrasados }} {{ nAtrasados === 1 ? 'atrasado' : 'atrasados' }}</span>
        <span v-if="nAtencao" class="sit atencao"><Icone nome="atencao" :tam="16" :traco="1.8" />{{ nAtencao }} em atenção</span>
      </section>

      <section v-if="avisoEstoque" class="bloco aviso-estoque">
        <span class="titulo-bloco aviso-titulo"><Icone nome="atencao" :tam="16" :traco="1.8" />Estoque</span>
        <span class="aviso-texto">{{ avisoEstoque.texto }}</span>
        <button type="button" class="botao compra" @click="abrir('remedio', { id: avisoEstoque.r.id, compra: true })">Registrar compra</button>
      </section>

      <section v-if="avisoValidade" class="bloco aviso-estoque" :class="{ vencido: avisoValidade.v.vencido }">
        <span class="titulo-bloco aviso-titulo"><Icone nome="agenda" :tam="16" :traco="1.8" />Validade</span>
        <span class="aviso-texto num">{{ avisoValidade.texto }}</span>
        <span v-if="avisoValidade.v.vencido" class="aviso-apoio">{{ TEXTO_DESCARTE }}</span>
        <button type="button" class="botao compra" @click="abrir('remedio', { id: avisoValidade.r.id, compra: !avisoValidade.v.vencido || avisoValidade.r.estoque?.tipo === 'contado' })">{{ avisoValidade.r.estoque?.tipo === 'contado' ? 'Registrar compra' : 'Ver remédio' }}</button>
      </section>
    </div>

    <div>
      <section v-if="nAnteriores" class="grupo anteriores">
        <button type="button" class="recolhe" :aria-expanded="anterioresAbertos" @click="anterioresAbertos = !anterioresAbertos">
          <Icone nome="info" :tam="20" :traco="1.6" />
          <span>Ficou sem resposta <span class="apoio" style="font-weight:500">· {{ nAnteriores }} {{ nAnteriores === 1 ? 'item' : 'itens' }} dos últimos dias</span></span>
          <span class="ver">{{ anterioresAbertos ? 'Ocultar' : 'Ver' }}<Icone nome="baixo" :tam="18" :traco="1.8" :style="{ transform: anterioresAbertos ? 'rotate(180deg)' : 'none' }" /></span>
        </button>
        <template v-if="anterioresAbertos">
          <p class="nota">Se você fez e não marcou, confirme aqui. Some sozinho depois de 7 dias.</p>
          <div v-for="g in anteriores" :key="g.data" class="bloco anterior-dia">
            <span class="titulo-bloco">{{ g.nome }}</span>
            <div v-for="oc in g.itens" :key="oc.chave" class="anterior">
              <span class="num hora">{{ oc.hora || '—' }}</span>
              <span class="anterior-nome">{{ oc.titulo }} <small>{{ oc.detalhe }}</small></span>
              <span class="anterior-botoes">
                <button type="button" class="botao suave pequeno" :aria-label="`${oc.tipo === 'rem' ? oc.verbo : 'Fiz'}: ${oc.titulo}, ${g.nome}, ${oc.hora || 'sem horário'}`" @click="confirmarDepois(oc, true)">{{ oc.tipo === 'rem' ? oc.verbo : 'Fiz' }}</button>
                <button type="button" class="botao pequeno nao" :aria-label="`${oc.tipo === 'rem' ? 'Não tomei' : 'Não fiz'}: ${oc.titulo}, ${g.nome}, ${oc.hora || 'sem horário'}`" @click="confirmarDepois(oc, false)">{{ oc.tipo === 'rem' ? 'Não tomei' : 'Não fiz' }}</button>
              </span>
            </div>
          </div>
        </template>
      </section>

      <section class="bloco resto" aria-label="Resto do dia">
        <div class="resto-topo">
          <h2>Resto do dia</h2>
          <button v-if="feitos.length" type="button" class="feitos-botao" :aria-expanded="feitosAbertos" @click="feitosAbertos = !feitosAbertos">
            <span class="selo feito"><Icone nome="feito" :tam="12" :traco="3" /></span>
            {{ nFeitos }} {{ nFeitos === 1 ? 'feito' : 'feitos' }}<template v-if="resumoFeitos"> · {{ resumoFeitos }}</template>
          </button>
        </div>
        <div v-if="feitosAbertos" class="feitos-lista">
          <button v-for="f in feitos" :key="f.chave" type="button" class="feito-linha" :aria-label="`${f.t}, ${f.d}. Abrir para desfazer`" @click="abrir('detalhe', { chaves: [f.chave] })">
            <span class="num hora">{{ f.h }}</span>
            <span class="nome"><span :class="{ riscado: f.feito && !f.sos }">{{ f.t }}</span> <small>{{ f.d }}</small></span>
            <span v-if="f.feito" class="selo feito pequeno"><Icone nome="feito" :tam="12" :traco="3" /></span>
            <span v-else class="selo pulado pequeno"><Icone nome="pulado" :tam="12" :traco="3" /></span>
          </button>
        </div>
        <div class="segmento pequeno dentro-bloco" role="group" aria-label="Ver o dia por">
          <button type="button" :aria-pressed="estado.prefs.vista === 'periodo'" @click="estado.prefs.vista = 'periodo'">Período</button>
          <button type="button" :aria-pressed="estado.prefs.vista === 'categoria'" @click="estado.prefs.vista = 'categoria'">Categoria</button>
        </div>

        <p v-if="!linhas.length" class="apoio tudo-feito">Tudo em dia por hoje.</p>

        <div v-for="g in grupos" :key="g.nome" class="periodo">
          <span class="miudo periodo-nome">{{ g.nome }}</span>
          <template v-for="l in g.itens" :key="l.chave">
            <div v-if="l.agora" class="agora"><span class="num">agora · {{ horaReal(horaDe(relogio.agora)) }}</span><i></i></div>
            <div v-else class="item" :class="[l.sit, { proximo: l.proximo }]">
              <button type="button" class="item-corpo" :aria-label="`Abrir detalhes: ${l.hora || 'sem horário'}, ${l.t} ${l.d}`" @click="detalhe(l)">
                <span class="num hora">{{ l.hora || '—' }}</span>
                <span class="quadro-icone pequeno" :class="{ atrasado: l.sit === 'atrasado', neutro: l.tipo === 'rot' && l.nivel === 'marcar' && l.sit !== 'atrasado' }"><Icone :nome="icone(l)" :tam="18" /></span>
                <span class="nome">{{ l.t }} <small>{{ l.d }}</small></span>
              </button>
              <span v-if="l.sit === 'atrasado'" class="chip atrasado"><Icone nome="atrasado" :tam="13" :traco="1.8" />Atrasado</span>
              <span v-else-if="l.sit === 'atencao'" class="chip atencao"><Icone nome="atencao" :tam="13" :traco="1.8" />Atenção</span>
              <span v-else-if="l.proximo" class="num em">em {{ faltam(l.hora) }}</span>
              <span v-else-if="l.tipo === 'rot' && l.nivel !== 'marcar'" class="nivel" role="img" :aria-label="l.nivel === 'cobrar' ? 'Lembrar e cobrar' : 'Lembrar'"><Icone :nome="l.nivel" :tam="16" :traco="1.6" /></span>
              <button v-if="l.grupo" type="button" class="todos" :aria-label="`Tomei todos: ${l.d}`" @click="feito(l)">Tomei todos</button>
              <button v-else type="button" class="marcar" :aria-label="`Marcar como feito: ${l.t}`" @click="feito(l)"><Icone nome="circulo" :tam="24" :traco="1.6" /></button>
            </div>
          </template>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.lembrete-backup { align-items: center; }
.lembrete-backup button { min-height: 36px; padding: 0 4px; font-weight: 800; color: var(--primaria); flex-shrink: 0; }
.hero-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.hero .linha-botoes { margin-top: 4px; flex-wrap: nowrap; }
.hero .lado { min-width: 116px; }
.hero-depois { font-size: 13px; opacity: 0.85; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.22); }
.semana-bloco { flex-direction: row; align-items: center; gap: 10px; padding: 14px 12px; }
.semana-texto { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.semana-texto b { font-size: 16px; line-height: 20px; font-weight: 800; }
.bloco.suave .chip.falta { align-self: flex-start; background: var(--cartao); color: var(--texto); }
.situacao-bloco { flex-direction: row; gap: 16px; padding: 12px 16px; }
.sit { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 800; flex-shrink: 0; }
.sit.atrasado { color: var(--atrasado); }
.sit.atencao { color: var(--atencao); }
.aviso-titulo { display: flex; align-items: center; gap: 6px; }
.aviso-texto { font-size: 14px; font-weight: 700; }
.aviso-apoio { font-size: 13px; color: var(--apoio); }
.aviso-estoque.vencido .aviso-titulo { color: var(--atrasado); }
.aviso-estoque.vencido .compra { background: var(--atrasado); color: var(--atrasado-fundo); }
.aviso-estoque .compra { align-self: flex-start; min-height: 40px; padding: 0 16px; border-radius: 999px; background: var(--atencao); color: var(--atencao-fundo); font-size: 14px; }

.resto { gap: 10px; }
.resto-topo { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.resto-topo h2 { font-size: 16px; font-weight: 800; }
.feitos-botao { display: flex; align-items: center; gap: 6px; min-height: 36px; font-size: 13px; font-weight: 700; color: var(--apoio); }
.feitos-botao .selo { width: 20px; height: 20px; }
.feitos-lista { display: flex; flex-direction: column; border-radius: 16px; background: var(--cartao-2); padding: 4px 0; }
.feito-linha { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 0 12px; color: var(--apoio); }
.feito-linha .hora { width: 40px; flex-shrink: 0; font-size: 13px; font-weight: 600; }
.feito-linha .nome { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 14px; }
.feito-linha small { font-size: 12px; font-weight: 600; }
.riscado { text-decoration: line-through; }
.selo.pequeno { width: 20px; height: 20px; }

.anteriores { margin-bottom: 4px; }
.anterior-dia { gap: 2px; padding: 12px 12px 6px 16px; }
.anterior { display: flex; align-items: center; gap: 8px; min-height: 52px; flex-wrap: wrap; }
.anterior .hora { width: 40px; flex-shrink: 0; font-size: 13px; font-weight: 700; color: var(--apoio); }
.anterior-nome { flex: 1; min-width: 120px; font-size: 15px; font-weight: 650; }
.anterior-nome small { font-size: 13px; font-weight: 500; color: var(--apoio); }
.anterior-botoes { display: flex; gap: 6px; margin-left: auto; }
.botao.pequeno { min-height: 40px; padding: 0 12px; font-size: 14px; border-radius: 14px; }
.botao.nao { background: var(--cartao-2); color: var(--apoio); }
.tudo-feito { padding: 4px 2px; }
.periodo { display: flex; flex-direction: column; gap: 2px; }
.periodo-nome { padding: 6px 2px 2px; }
.agora { display: flex; align-items: center; gap: 8px; padding: 4px 0; }
.agora span { font-size: 12px; font-weight: 800; color: var(--primaria); padding: 2px 8px; border-radius: 8px; border: 1.5px solid var(--primaria); }
.agora i { flex: 1; height: 2px; border-radius: 1px; background: var(--primaria); }
.item { display: flex; align-items: center; gap: 4px; min-height: 52px; margin: 0 -6px; padding: 0 0 0 6px; border-radius: 14px; }
.item.proximo { background: var(--cartao-2); }
.item-corpo { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; min-height: 52px; }
.item .hora { width: 40px; flex-shrink: 0; font-size: 13px; font-weight: 700; color: var(--apoio); }
.item .nome { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 15px; font-weight: 700; }
.item .nome small { font-size: 13px; font-weight: 500; color: var(--apoio); }
.item .chip { flex-shrink: 0; }
.item .em { padding: 0 4px; font-size: 13px; font-weight: 800; color: var(--primaria); flex-shrink: 0; }
.item .nivel { display: flex; color: var(--apoio); flex-shrink: 0; }
.marcar { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: var(--apoio); }
.todos { min-height: 36px; padding: 0 12px; border-radius: 12px; background: var(--chip); color: var(--sobre-chip); font-size: 13px; font-weight: 800; flex-shrink: 0; }
.semana-bloco { text-align: left; color: inherit; cursor: pointer; }
.ver-semana { display: flex; align-items: center; gap: 2px; color: var(--primaria) !important; font-weight: 800 !important; margin-top: 2px; }
</style>
