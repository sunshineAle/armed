<script setup>
// Enfeite do bloco em degradê: a silhueta da Roseta, bem clara, no canto (só decoração).
const FOLHA = 'M0 0 C6 -4 6 -11 0 -15 C-6 -11 -6 -4 0 0Z'
</script>

<template>
  <svg class="hero-folhas" viewBox="0 0 120 120" aria-hidden="true">
    <g fill="#FFFFFF">
      <g v-for="i in 7" :key="i" :transform="`rotate(${((i - 1) * 360 / 7).toFixed(2)} 60 60)`">
        <path transform="translate(60 44) scale(2)" :d="FOLHA" />
      </g>
      <circle cx="60" cy="60" r="9" />
    </g>
  </svg>
</template>
