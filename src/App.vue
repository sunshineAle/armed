<script setup>
import { computed, watchEffect, ref, onMounted } from 'vue'
import { estado } from './nucleo/dados.js'
import { TEMAS } from './nucleo/temas.js'
import Roseta from './componentes/Roseta.vue'
import { ui, irPara, abrir } from './nucleo/ui.js'
import Icone from './componentes/Icone.vue'
import Hoje from './telas/Hoje.vue'
import Remedios from './telas/Remedios.vue'
import Rotinas from './telas/Rotinas.vue'
import Ajustes from './telas/Ajustes.vue'
import Mais from './janelas/Mais.vue'
import CadastroRemedio from './janelas/CadastroRemedio.vue'
import CadastroRotina from './janelas/CadastroRotina.vue'
import Detalhe from './janelas/Detalhe.vue'
import Alarme from './janelas/Alarme.vue'
import Backup from './janelas/Backup.vue'
import Seguranca from './janelas/Seguranca.vue'
import CopiasDrive from './janelas/CopiasDrive.vue'
import BackupRapido from './janelas/BackupRapido.vue'
import Juntar from './janelas/Juntar.vue'
import Corrigir from './janelas/Corrigir.vue'
import Semana from './janelas/Semana.vue'
import Acesso from './telas/Acesso.vue'
import { acesso } from './nucleo/acesso.js'
import { instalacao, orientacaoInstalacao } from './nucleo/instalacao.js'
import Janela from './componentes/Janela.vue'

const orientacao = orientacaoInstalacao()

const TELAS = { hoje: Hoje, remedios: Remedios, rotinas: Rotinas, ajustes: Ajustes }
const JANELAS = { mais: Mais, remedio: CadastroRemedio, rotina: CadastroRotina, detalhe: Detalhe, backup: Backup, seguranca: Seguranca, copias: CopiasDrive, backupRapido: BackupRapido, juntar: Juntar, corrigir: Corrigir, semana: Semana }
const itens = [
  { id: 'hoje', nome: 'Hoje', icone: 'inicio' },
  { id: 'remedios', nome: 'Remédios', icone: 'capsula' },
  { id: 'rotinas', nome: 'Rotinas', icone: 'linhas' },
  { id: 'ajustes', nome: 'Ajustes', icone: 'engrenagem' },
]

// Tema: segue o que a pessoa escolheu; "sistema" acompanha o aparelho.
const sistemaEscuro = ref(false)
onMounted(() => {
  const m = window.matchMedia('(prefers-color-scheme: dark)')
  sistemaEscuro.value = m.matches
  m.addEventListener('change', (e) => { sistemaEscuro.value = e.matches })
})
const modo = computed(() => (estado.prefs.modo === 'sistema' ? (sistemaEscuro.value ? 'escuro' : 'claro') : estado.prefs.modo))
// Tema (Ervas, Manto, Poço de Sláine, Flores): a cor da barra do sistema acompanha o fundo do tema.
watchEffect(() => {
  const raiz = document.documentElement
  raiz.dataset.modo = modo.value
  raiz.dataset.tema = TEMAS.some((t) => t.id === estado.prefs.tema) ? estado.prefs.tema : 'ervas'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(raiz).getPropertyValue('--fundo').trim() || '#F5F8F2')
})
</script>

<template>
  <Acesso v-if="!ui.liberado || !acesso.desbloqueado" />
  <div v-else class="casca">
    <main class="conteudo">
      <component :is="TELAS[ui.tela]" />
    </main>
    <nav class="barra" aria-label="Navegação principal">
      <div class="barra-marca"><Roseta :tam="28" /> Airmed</div>
      <template v-for="(it, i) in itens" :key="it.id">
        <button v-if="i === 2" type="button" class="barra-mais" aria-label="Adicionar remédio, rotina ou SOS" @click="abrir('mais')">
          <Icone nome="mais" :tam="24" :traco="2" />
        </button>
        <button type="button" class="barra-item" :aria-current="ui.tela === it.id ? 'page' : undefined" @click="irPara(it.id)">
          <span><Icone :nome="it.icone" /></span>{{ it.nome }}
        </button>
      </template>
    </nav>
    <Alarme v-if="ui.alarme" :data="ui.alarme.data" :hora="ui.alarme.hora" />
  </div>
  <div v-if="ui.aviso" class="aviso" role="status">
    <span>{{ ui.aviso.texto }}</span>
    <button v-if="ui.aviso.acao" type="button" @click="ui.aviso.acao.fazer(); ui.aviso = null">{{ ui.aviso.acao.nome }}</button>
  </div>
  <template v-if="ui.liberado"><component :is="JANELAS[j.nome]" v-for="j in ui.janelas" :key="j.id" v-bind="j.props" /></template>
  <Janela v-if="ui.liberado && instalacao.instrucoes" :titulo="orientacao.titulo" :ao-fechar="() => (instalacao.instrucoes = false)">
    <p style="font-size:15px;line-height:21px">Para deixar o Airmed {{ orientacao.onde }} e acessá-lo como aplicativo, siga os passos abaixo usando o recurso do seu navegador.</p>
    <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:10px;font-size:15px;line-height:21px"><li v-for="p in orientacao.passos" :key="p">{{ p }}</li></ol>
  </Janela>
</template>
