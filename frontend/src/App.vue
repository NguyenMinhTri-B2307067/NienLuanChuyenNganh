<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import GlobalPlayer from './components/GlobalPlayer.vue'
import MainSidebar from './components/MainSidebar.vue'
import { usePlayerStore } from './stores/player'

const route = useRoute()
const player = usePlayerStore()
const sidebarCollapsed = ref(false)

const immersive = computed(() => route.meta.immersive === true)

watch(immersive, (isImmersive) => {
  if (isImmersive && player.playing) player.pause()
})
</script>

<template>
  <div :class="['application', { immersive, 'sidebar-collapsed': sidebarCollapsed }]">
    <MainSidebar v-if="!immersive" @collapse-change="sidebarCollapsed = $event" />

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
  height: 100%;
  margin: 0;
}

* {
  box-sizing: border-box;
}

body {
  overflow: hidden;
  background: #121212;
}

button,
input,
select {
  font: inherit;
}

.application {
  --sidebar-width: 220px;
  height: 100vh;
  padding-left: calc(var(--sidebar-width) + 16px);
  padding-bottom: 92px;
  overflow: hidden;
  color: #fff;
  background: #121212;
  transition: padding-left .25s ease;
}

.application.sidebar-collapsed {
  --sidebar-width: 82px;
}

.application.immersive {
  height: 100vh;
  padding-left: 0;
  padding-bottom: 0;
  overflow: hidden;
}

.page-content {
  height: calc(100vh - 92px);
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.application.immersive .page-content {
  height: 100vh;
  min-height: 0;
}

@media (max-width: 680px) {
  .application,
  .application.immersive {
    padding-left: 0;
  }

  .application.immersive {
    padding-bottom: 0;
  }

  .page-content {
    padding-bottom: 70px;
  }
}
</style>
