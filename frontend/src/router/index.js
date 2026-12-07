import { createRouter, createWebHistory } from 'vue-router'

import LibraryView from '../views/LibraryView.vue'
import AuthView from '../views/AuthView.vue'
import GameView from '../views/GameView.vue'
import LeaderboardView from '../views/LeaderboardView.vue'
import ManageSongsView from '../views/ManageSongsView.vue'
import PianoView from '../views/PianoView.vue'

import { useAuthStore } from '../stores/auth'

const router = createRouter({
  history: createWebHistory(),

  routes: [
    {
      path: '/',
      name: 'library',
      component: LibraryView,
    },
    {
      path: '/login',
      name: 'login',
      component: AuthView,
      meta: { immersive: true, guestOnly: true },
    },
    {
      path: '/register',
      name: 'register',
      component: AuthView,
      meta: { immersive: true, guestOnly: true },
    },
    {
      path: '/game',
      name: 'game',
      component: GameView,
      meta: {
        immersive: true,
        requiresAuth: true,
      },
    },
    {
      path: '/leaderboard',
      name: 'leaderboard',
      component: LeaderboardView,
      meta: { requiresAuth: true },
    },
    {
      path: '/piano',
      name: 'piano',
      component: PianoView,
      meta: {
        immersive: true,
        requiresAuth: true,
      },
    },
    {
      path: '/manage',
      name: 'manage-songs',
      component: ManageSongsView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.bootstrap()

  if (to.meta.requiresAuth && !auth.authenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && auth.user?.role !== 'admin') {
    return { name: 'library' }
  }
  if (to.meta.guestOnly && auth.authenticated) return { name: 'library' }
  return true
})

export default router
