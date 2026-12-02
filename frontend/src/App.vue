<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import GlobalPlayer from './components/GlobalPlayer.vue'

const route = useRoute()

const immersive = computed(() => route.meta.immersive === true)
</script>

<template>
  <div :class="['application', { immersive }]">
    <main class="page-content">
      <RouterView />
    </main>

    <GlobalPlayer v-if="!immersive" />
  </div>
</template>

<style>
html,
body,
#app {
  min-width: 320px;
  min-height: 100%;
  margin: 0;
}

* {
  box-sizing: border-box;
}

body {
  overflow-x: hidden;
  background: #080a12;
}

button,
input,
select {
  font: inherit;
}

.application {
  min-height: 100vh;
  padding-bottom: 92px;
  color: #f5f7fb;
  background: #080a12;
}

.application.immersive {
  height: 100vh;
  padding-bottom: 0;
  overflow: hidden;
}

.page-content {
  min-height: calc(100vh - 92px);
}

.application.immersive .page-content {
  height: 100vh;
  min-height: 100vh;
}
</style>