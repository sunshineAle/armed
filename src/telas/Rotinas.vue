<script setup>
import { computed, ref } from 'vue'
import { estado, hoje, agoraMin, marcar, desfazer } from '../nucleo/dados.js'
import { diaComSituacao, diasTexto, rosetaSemana, diasCuidados } from '../nucleo/motor.js'
import { horaCurta, horaReal, horaDe, minutos, dataLonga, somaDias, inicioSemana, diaSemana, DIAS_LETRA, DIAS_NOME } from '../nucleo/tempo.js'
import { NIVEIS_ROTINA } from '../nucleo/formas.js'
import { abrir, avisar } from '../nucleo/ui.js'
import { iconeCategoria } from '../componentes/icones.js'
import Icone from '../componentes/Icone.vue'
import { usarDeslizar } from '../nucleo/deslizar.js'
import Roseta from '../componentes/Roseta.vue'
import HeroFolhas from '../componentes/HeroFolhas.vue'

const aba = ref('lista')
usarDeslizar(aba, ['lista', 'semana'])
const doDia = computed(() => diaComSituacao(estado, hoje.value, hoje.value, agoraMin.value).filter((o) => o.tipo === 'rot'))
const hojeIdx = computed(() => diaSemana(hoje.value))

function hojeTexto(t) {
  const oc = doDia.value.find((o) => o.refId === t.id)
  if (!oc) return { texto: 'Não tem hoje' }
  if (oc.sit === 'feito') return { texto: 'Feito hoje', feito: true }
  if (oc.sit === 'pulado') return { texto: 'Pulada hoje' }
  if (oc.sit === 'atrasado') return { texto: `Atrasada · era às ${horaCurta(t.hora)}`, atrasado: true }
  return { texto: t.hora ? `Hoje, às ${horaCurta(t.hora)}` : 'Ainda hoje' }
}
const grupos = computed(() => {
  const nomes = [...new Set(estado.rotinas.map((t) => t.categoria || 'Sem categoria'))]
  const ordem = (n) => { const i = estado.categorias.indexOf(n); return i < 0 ? 99 : i }
  return nomes.sort((a, b) => ordem(a) - ordem(b)).map((nome) => ({
    nome,
    itens: estado.rotinas.filter((t) => (t.categoria || 'Sem categoria') === nome).map((t) => ({ t, hoje: hojeTexto(t), freq: diasTexto(t.dias), n: NIVEIS_ROTINA[t.nivel] })),
  }))
})

const dias = computed(() => {
  const seg = inicioSemana(hoje.value)
  return DIAS_LETRA.map((l, i) => ({ l, data: somaDias(seg, i), n: Number(somaDias(seg, i).slice(8)), hoje: i === hojeIdx.value }))
})
const semana = computed(() => {
  const feitos = new Set(estado.registros.filter((g) => g.tipo === 'rot' && g.estado === 'feito').map((g) => `${g.refId}:${g.data}`))
  return estado.rotinas.map((t) => ({
    t,
    cel: dias.value.map((d, i) => {
      const tem = t.dias.includes(i)
      const feito = tem && feitos.has(`${t.id}:${d.data}`)
      return { tem, feito, hoje: d.hoje, aria: `${DIAS_NOME[i]}: ${!tem ? 'não repete' : feito ? 'feito' : 'tem neste dia'}` }
    }),
  }))
})
const nFeitas = computed(() => doDia.value.filter((o) => o.sit === 'feito').length)
const nAtrasadas = computed(() => doDia.value.filter((o) => o.sit === 'atrasado').length)
// Bloco em degradê: a rotina que precisa de você agora (atrasada ou em aberto de "lembrar e cobrar").
const destaque = computed(() => {
  const oc = doDia.value.find((o) => o.sit === 'atrasado') || doDia.value.find((o) => o.sit === 'atencao')
    || doDia.value.find((o) => o.sit === 'aberto' && o.nivel === 'cobrar')
  if (!oc) return null
  const t = estado.rotinas.find((r) => r.id === oc.refId)
  return { oc, t, atrasado: oc.sit === 'atrasado' }
})
function fiz(oc) {
  marcar(oc, 'feito')
  avisar(`${oc.titulo}: feito às ${horaReal(horaDe(new Date()))}`, { nome: 'Desfazer', fazer: () => desfazer(oc.chave) })
}
const roseta = computed(() => rosetaSemana(estado, hoje.value))
const cuidados = computed(() => diasCuidados(roseta.value))
const proxima = computed(() => doDia.value.find((o) => o.hora && !o.registro && minutos(o.hora) > agoraMin.value) || null)
</script>

<template>
  <header class="cabeca">
    <div><small>{{ estado.rotinas.length }} {{ estado.rotinas.length === 1 ? 'rotina' : 'rotinas' }} · {{ nFeitas }} {{ nFeitas === 1 ? 'feita' : 'feitas' }} hoje</small><h1>Rotinas</h1></div>
    <div class="segmento pequeno abas" role="tablist" aria-label="Ver rotinas">
      <button type="button" role="tab" :aria-selected="aba === 'lista'" @click="aba = 'lista'">Lista</button>
      <button type="button" role="tab" :aria-selected="aba === 'semana'" @click="aba = 'semana'">Semana</button>
    </div>
  </header>

  <div v-if="!estado.rotinas.length" class="cartao vazio">
    <strong>Nenhuma rotina ainda</strong>
    <span>Rotina é tudo que você faz no dia a dia e quer acompanhar.</span>
    <button type="button" class="botao cheio" @click="abrir('rotina')">Nova rotina</button>
  </div>

  <div v-else-if="aba === 'lista'" class="pilha">
    <section v-if="destaque" class="hero destaque">
      <HeroFolhas />
      <div class="destaque-linha">
        <div class="destaque-texto">
          <span class="hero-rotulo">O que precisa de você agora</span>
          <strong class="hero-titulo">{{ destaque.t.nome }}</strong>
          <span class="hero-sub">{{ diasTexto(destaque.t.dias) }} · {{ NIVEIS_ROTINA[destaque.t.nivel].nome }}</span>
          <span v-if="destaque.atrasado" class="chip atrasado"><Icone nome="atrasado" :tam="13" :traco="1.8" />Atrasada · era às {{ horaCurta(destaque.t.hora) }}</span>
          <span v-else-if="destaque.t.hora" class="chip num">Hoje, às {{ horaCurta(destaque.t.hora) }}</span>
        </div>
        <button type="button" class="botao cheio fiz" @click="fiz(destaque.oc)">Fiz</button>
      </div>
    </section>

    <section v-for="g in grupos" :key="g.nome" class="bloco categoria">
      <div class="cat-topo">
        <span class="quadro-icone pequeno"><Icone :nome="iconeCategoria(g.nome)" :tam="18" /></span>
        <h3>{{ g.nome }}</h3>
        <span class="miudo">{{ g.itens.length }} {{ g.itens.length === 1 ? 'rotina' : 'rotinas' }}</span>
      </div>
      <button v-for="r in g.itens" :key="r.t.id" type="button" class="rot" :aria-label="`${r.t.nome}, ${r.freq}, ${r.t.hora || 'sem horário'}. ${r.n.nome}. ${r.hoje.texto}`" @click="abrir('rotina', { id: r.t.id })">
        <span class="rot-linha">
          <strong>{{ r.t.nome }}</strong>
          <span v-if="r.hoje.feito" class="rot-hoje feito"><span class="selo feito"><Icone nome="feito" :tam="11" :traco="3" /></span>Feito hoje</span>
          <span v-else-if="r.hoje.atrasado" class="chip atrasado"><Icone nome="atrasado" :tam="13" :traco="1.8" />{{ r.hoje.texto }}</span>
          <span v-else class="rot-hoje">{{ r.hoje.texto }}</span>
        </span>
        <span class="rot-chips">
          <span class="bloco-hora num">{{ r.t.hora ? horaCurta(r.t.hora) : 'Sem horário' }}</span>
          <span v-if="r.t.meta" class="chip contorno">{{ r.t.meta }}</span>
          <span class="chip">{{ r.freq }}</span>
          <span class="chip contorno"><Icone :nome="r.t.nivel" :tam="13" :traco="1.8" />{{ r.n.nome }}</span>
        </span>
      </button>
    </section>
  </div>

  <div v-else class="pilha">
    <div class="bento">
      <section class="bloco roseta-bloco" aria-label="Semana">
        <Roseta :semana="roseta" :tam="112" legenda />
        <b>{{ cuidados }} {{ cuidados === 1 ? 'dia cuidado' : 'dias cuidados' }}</b>
        <span v-if="roseta.find((d) => d.hoje)?.estado !== 'cheio'" class="miudo">hoje ainda em aberto</span>
      </section>
      <section class="hero hoje-bloco">
        <span class="hero-rotulo">{{ dataLonga(hoje).split(',')[0] }}, hoje</span>
        <strong class="numero-grande">{{ nFeitas }} de {{ doDia.length }}</strong>
        <span class="hero-sub">{{ doDia.length === 1 ? 'feita' : 'feitas' }} hoje</span>
        <span v-if="nAtrasadas" class="chip atrasado"><Icone nome="atrasado" :tam="13" :traco="1.8" />{{ nAtrasadas }} {{ nAtrasadas === 1 ? 'atrasada' : 'atrasadas' }}</span>
        <span v-if="proxima" class="hero-sub proxima">Próxima: <b>{{ proxima.titulo }}</b>, às {{ horaCurta(proxima.hora) }}</span>
      </section>
    </div>

    <div class="cartao grade">
      <div class="sem-linha sem-topo">
        <span class="miudo-grade">Esta semana</span>
        <span v-for="d in dias" :key="d.data" class="sem-dia" :class="{ hoje: d.hoje }"><b>{{ d.l }}</b><span class="num">{{ d.n }}</span></span>
      </div>
      <div v-for="r in semana" :key="r.t.id" class="sem-linha">
        <button type="button" class="sem-nome" @click="abrir('rotina', { id: r.t.id })"><strong>{{ r.t.nome }}</strong><small class="apoio num">{{ r.t.hora ? horaCurta(r.t.hora) : 'Sem horário' }}</small></button>
        <span v-for="(x, i) in r.cel" :key="i" class="sem-cel" :class="{ hoje: x.hoje }" role="img" :aria-label="x.aria">
          <span v-if="x.feito" class="selo feito mini"><Icone nome="feito" :tam="11" :traco="3.5" /></span>
          <span v-else-if="x.tem" class="aro"></span>
        </span>
      </div>
      <div class="legenda apoio">
        <span><i class="ponto cheio"></i>Feito</span>
        <span><i class="ponto"></i>Tem neste dia</span>
        <span>Vazio: não repete</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.abas { flex-shrink: 0; width: 168px; }
.destaque { padding: 18px 18px 18px 20px; }
.destaque-linha { display: flex; align-items: center; gap: 12px; }
.destaque-texto { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 0; align-items: flex-start; }
.destaque .hero-titulo { font-size: 24px; line-height: 28px; }
.fiz { min-width: 72px; min-height: 52px; border-radius: 18px; flex-shrink: 0; }
.categoria { gap: 0; padding: 14px 16px 6px; }
.cat-topo { display: flex; align-items: center; gap: 10px; padding-bottom: 6px; }
.cat-topo h3 { flex: 1; font-size: 15px; font-weight: 800; }
.rot { display: flex; flex-direction: column; gap: 8px; width: 100%; padding: 12px 0; text-align: left; }
.rot + .rot { border-top: 1px solid var(--borda); }
.rot-linha { display: flex; align-items: center; gap: 8px; }
.rot-linha strong { flex: 1; min-width: 0; font-size: 16px; line-height: 21px; font-weight: 800; overflow-wrap: anywhere; }
.rot-hoje { display: flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 700; color: var(--apoio); flex-shrink: 0; }
.rot-hoje .selo { width: 18px; height: 18px; }
.rot-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.roseta-bloco { align-items: center; text-align: center; gap: 4px; padding: 14px 10px; }
.roseta-bloco :deep(.roseta-legenda) { order: 9; margin-top: 4px; }
.roseta-bloco b { font-size: 17px; font-weight: 800; margin-top: 2px; }
.hoje-bloco { gap: 6px; padding: 18px; align-items: flex-start; }
.hoje-bloco .numero-grande { font-size: 40px; line-height: 44px; }
.proxima { margin-top: auto; padding-top: 6px; }
.grade { padding-bottom: 8px; }
.miudo-grade { font-size: 12px; font-weight: 700; color: var(--apoio); }
.sem-linha { display: grid; grid-template-columns: minmax(96px, 128px) repeat(7, minmax(0, 1fr)); align-items: center; min-height: 46px; padding: 0 8px 0 14px; border-top: 1px solid var(--borda); }
.sem-topo { min-height: 48px; border-top: 0; }
.sem-dia { display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 3px 0; border-radius: 8px; color: var(--apoio); }
.sem-dia b { font-size: 11px; font-weight: 800; }
.sem-dia span { font-size: 10px; font-weight: 600; }
.sem-dia.hoje { background: var(--chip); color: var(--sobre-chip); }
.sem-nome { display: flex; flex-direction: column; min-width: 0; min-height: 46px; justify-content: center; }
.sem-nome strong { font-size: 13px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sem-nome small { font-size: 11px; font-weight: 600; }
.sem-cel { display: flex; align-items: center; justify-content: center; height: 46px; }
.sem-cel.hoje { background: var(--cartao-2); }
.selo.mini { width: 18px; height: 18px; }
.aro { width: 18px; height: 18px; border-radius: 9px; border: 1.5px solid var(--apoio); }
.legenda { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 12px 14px 4px; border-top: 1px solid var(--borda); font-size: 12px; font-weight: 600; }
.legenda span { display: flex; align-items: center; gap: 6px; }
.ponto { width: 14px; height: 14px; border-radius: 7px; border: 1.5px solid var(--apoio); }
.ponto.cheio { background: var(--primaria); border-color: var(--primaria); }
</style>
