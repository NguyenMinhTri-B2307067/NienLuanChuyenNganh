import { createRouter, createWebHistory } from 'vue-router'

import LibraryView from '../views/LibraryView.vue'
import AnalyzeView from '../views/AnalyzeView.vue'
import GameView from '../views/GameView.vue'
import LeaderboardView from '../views/LeaderboardView.vue'
import PianoView from '../views/PianoView.vue'

export default createRouter({
  history: createWebHistory(),

  routes: [
    {
      path: '/',
      name: 'library',
      component: LibraryView,
    },
    {
      path: '/analyze',
      name: 'analyze',
      component: AnalyzeView,
    },
    {
      path: '/game',
      name: 'game',
      component: GameView,
      meta: {
        immersive: true,
      },
    },
    {
      path: '/leaderboard',
      name: 'leaderboard',
      component: LeaderboardView,
    },
    {
      path: '/piano',
      name: 'piano',
      component: PianoView,
      meta: {
        immersive: true,
      },
    },
  ],
})
