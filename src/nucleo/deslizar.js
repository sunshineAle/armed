// Deslizar para o lado troca as abas (Tratamentos/Estoque, Lista/Semana).
// Só gesto horizontal claro; ignora janelas abertas, a barra e campos de texto.
import { onMounted, onBeforeUnmount } from 'vue'

export function usarDeslizar(aba, abas) {
  let x0 = 0, y0 = 0, t0 = 0, vale = false
  const inicio = (e) => {
    const alvo = e.target
    vale = e.touches.length === 1 && !alvo.closest?.('.veu, .barra, .alarme, input, textarea, select, .sem-linha')
    if (!vale) return
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now()
  }
  const fim = (e) => {
    if (!vale) return
    const t = e.changedTouches[0]
    const dx = t.clientX - x0, dy = t.clientY - y0
    if (Math.abs(dx) < 60 || Math.abs(dy) > 45 || Date.now() - t0 > 700) return
    const i = abas.indexOf(aba.value)
    const j = dx < 0 ? Math.min(i + 1, abas.length - 1) : Math.max(i - 1, 0)
    if (j !== i) aba.value = abas[j]
  }
  onMounted(() => { window.addEventListener('touchstart', inicio, { passive: true }); window.addEventListener('touchend', fim, { passive: true }) })
  onBeforeUnmount(() => { window.removeEventListener('touchstart', inicio); window.removeEventListener('touchend', fim) })
}
