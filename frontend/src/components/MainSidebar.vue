<script setup>
import { onMounted, ref } from 'vue'
import { useAuthStore } from '../stores/auth'

defineProps({
  immersive: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['collapse-change'])
const auth = useAuthStore()
const collapsed = ref(localStorage.getItem('sidebar-collapsed') === 'true')

function toggleSidebar() {
  collapsed.value = !collapsed.value
  localStorage.setItem('sidebar-collapsed', String(collapsed.value))
  emit('collapse-change', collapsed.value)
}

onMounted(() => emit('collapse-change', collapsed.value))
</script>

<template>
  <aside :class="['main-sidebar', { immersive, collapsed }]">
    <div class="brand-row">
      <RouterLink class="logo" to="/" aria-label="Emptee Studio">E</RouterLink>
      <strong v-if="!collapsed">Emptee Studio</strong>
      <button class="collapse-button" type="button" :aria-label="collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'" @click="toggleSidebar">
        {{ collapsed ? '»' : '«' }}
      </button>
    </div>

    <nav aria-label="Điều hướng chính">
      <section class="nav-group">
        <small v-if="!collapsed">KHÁM PHÁ</small>
        <RouterLink to="/" aria-label="Trang chủ">
          <i class="active-indicator"></i>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/></svg>
          <span>Trang chủ</span>
        </RouterLink>
        <RouterLink to="/game" aria-label="Trò chơi">
          <i class="active-indicator"></i>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 9h8a5 5 0 0 1 4.7 6.7l-1 2.6a2 2 0 0 1-3.3.7L14.5 17h-5L7.6 19a2 2 0 0 1-3.3-.7l-1-2.6A5 5 0 0 1 8 9Z"/><path d="M8 13v4M6 15h4M15 14h.01M18 16h.01"/></svg>
          <span>Trò chơi</span>
        </RouterLink>
        <RouterLink to="/piano" aria-label="Piano Studio">
          <i class="active-indicator"></i>
          <svg viewBox="0 0 24 24" stroke-width="2" aria-hidden="true"><path d="M3 5h18v14H3Z"/><path d="M7 5v9M11 5v9M15 5v9M19 5v9M5 14v5M9 14v5M13 14v5M17 14v5"/></svg>
          <span>Piano</span>
        </RouterLink>
        <RouterLink to="/leaderboard" aria-label="Bảng xếp hạng">
          <i class="active-indicator"></i>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H4v2a4 4 0 0 0 4 4M16 6h4v2a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6v4"/></svg>
          <span>Xếp hạng</span>
        </RouterLink>
      </section>

      <section v-if="auth.user?.role === 'admin'" class="nav-group admin-group">
        <small v-if="!collapsed">QUẢN TRỊ</small>
        <RouterLink to="/manage" aria-label="Quản lý bài hát">
          <i class="active-indicator"></i>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h11M4 12h9M4 19h7"/><path d="M17 14v7M14 17.5h6M18 3v7M15 6.5h6"/></svg>
          <span>Quản lý nhạc</span>
        </RouterLink>
      </section>
    </nav>

    <div class="engine-state"><i></i><span v-if="!collapsed">Hệ thống sẵn sàng</span></div>
  </aside>
</template>

<style scoped>
.main-sidebar{position:fixed;z-index:70;top:8px;bottom:8px;left:8px;width:212px;display:flex;flex-direction:column;padding:12px 10px;border:1px solid rgba(255,255,255,.08);border-radius:12px;background:#0d1110;box-shadow:0 20px 60px rgba(0,0,0,.32);transition:width .25s ease}.main-sidebar.collapsed{width:74px}.brand-row{height:48px;display:flex;align-items:center;gap:10px;padding:0 4px}.logo{width:38px;aspect-ratio:1;flex:0 0 auto;display:grid;place-items:center;border-radius:10px;color:#07110a;background:#1db954;font-size:20px;font-weight:800;text-decoration:none}.brand-row>strong{overflow:hidden;font-size:16px;white-space:nowrap}.collapse-button{width:28px;height:28px;margin-left:auto;border:0;border-radius:50%;color:#b3b3b3;background:#242424;cursor:pointer;font-size:17px}.collapse-button:hover{color:#fff;background:#333}.main-sidebar.collapsed .brand-row{justify-content:center;flex-wrap:wrap;height:78px}.main-sidebar.collapsed .collapse-button{margin:0}.main-sidebar nav{display:grid;gap:4px;margin-top:14px}.nav-group{display:grid;gap:5px}.nav-group>small{padding:0 12px 7px;color:#777;font-size:11px;font-weight:700;letter-spacing:.14em}.admin-group{margin-top:12px;padding-top:13px;border-top:1px solid rgba(255,255,255,.1)}.nav-group a{position:relative;min-height:48px;display:flex;align-items:center;gap:13px;padding:0 12px;border-radius:8px;color:#b3b3b3;text-decoration:none;transition:.18s ease}.nav-group a:hover{color:#fff;background:rgba(255,255,255,.08)}.nav-group a.router-link-exact-active{color:#fff;background:rgba(29,185,84,.15);font-weight:700}.active-indicator{position:absolute;top:8px;bottom:8px;left:-10px;width:3px;border-radius:0 3px 3px 0;background:#1db954;opacity:0}.router-link-exact-active .active-indicator{opacity:1}.nav-group svg{width:22px;height:22px;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.nav-group a.router-link-exact-active svg{color:#1db954}.nav-group span{font-size:14px;white-space:nowrap}.main-sidebar.collapsed .nav-group a{height:58px;display:grid;grid-template-rows:26px 15px;justify-items:center;gap:1px;padding:7px 2px}.main-sidebar.collapsed .nav-group span{max-width:68px;overflow:hidden;font-size:11px;font-weight:500;text-overflow:ellipsis}.main-sidebar.collapsed .active-indicator{left:-10px}.engine-state{display:flex;align-items:center;gap:9px;margin-top:auto;padding:10px;color:#8f8f8f;font-size:11px;white-space:nowrap}.engine-state i{width:8px;aspect-ratio:1;flex:0 0 auto;border-radius:50%;background:#1db954;box-shadow:0 0 10px rgba(29,185,84,.8)}.main-sidebar.collapsed .engine-state{justify-content:center}
@media(max-width:680px){.main-sidebar,.main-sidebar.collapsed{top:auto;right:8px;bottom:80px;left:8px;width:auto;height:64px;padding:5px 8px}.main-sidebar.immersive,.main-sidebar.immersive.collapsed{bottom:8px}.brand-row,.engine-state,.nav-group>small{display:none}.main-sidebar nav{width:100%;height:100%;margin:0;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;align-items:stretch}.nav-group{display:contents}.admin-group{margin:0;padding:0;border:0}.nav-group a,.main-sidebar.collapsed .nav-group a{min-width:0;min-height:54px;height:54px;display:grid;grid-template-rows:25px 14px;justify-items:center;gap:1px;padding:5px 2px}.nav-group span,.main-sidebar.collapsed .nav-group span{max-width:100%;overflow:hidden;font-size:10px;text-overflow:ellipsis}.active-indicator{display:none}}
.main-sidebar{isolation:isolate}
</style>
