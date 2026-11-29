import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))

// base relativa: funciona em qualquer endereço (GitHub Pages, domínio próprio, capa Android).
export default defineConfig({
  base: './',
  plugins: [vue()],
  define: { __VERSAO__: JSON.stringify(version.replace(/\.0$/, '')) },
})
