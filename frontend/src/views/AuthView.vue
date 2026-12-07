<script setup>
import { computed, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const form = reactive({
  displayName: '',
  email: '',
  password: '',
  confirmPassword: '',
})
const isRegister = computed(() => route.name === 'register')

async function submit() {
  auth.error = ''
  if (isRegister.value && form.password !== form.confirmPassword) {
    auth.error = 'Mật khẩu xác nhận không khớp'
    return
  }

  const success = isRegister.value
    ? await auth.register({
      displayName: form.displayName,
      email: form.email,
      password: form.password,
    })
    : await auth.login({ email: form.email, password: form.password })

  if (success) router.replace(String(route.query.redirect || '/'))
}
</script>

<template>
  <main class="auth-page">
    <RouterLink class="auth-logo" to="/" aria-label="Emptee Studio">E</RouterLink>

    <section class="auth-card">
      <div class="auth-heading">
        <small>EMPTEE STUDIO ACCOUNT</small>
        <h1>{{ isRegister ? 'Tạo tài khoản' : 'Chào mừng trở lại' }}</h1>
        <p>{{ isRegister ? 'Lưu thành tích và tham gia bảng xếp hạng real-time.' : 'Đăng nhập để chơi game và đồng bộ thành tích.' }}</p>
      </div>

      <form @submit.prevent="submit">
        <label v-if="isRegister">
          <span>Tên hiển thị</span>
          <input v-model.trim="form.displayName" required minlength="2" maxlength="80" autocomplete="nickname" placeholder="Minh Trí">
        </label>
        <label>
          <span>Email</span>
          <input v-model.trim="form.email" required maxlength="190" type="email" autocomplete="email" placeholder="ban@example.com">
        </label>
        <label>
          <span>Mật khẩu</span>
          <input v-model="form.password" required minlength="10" maxlength="128" type="password" :autocomplete="isRegister ? 'new-password' : 'current-password'" placeholder="••••••••••">
          <small v-if="isRegister">Ít nhất 10 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.</small>
        </label>
        <label v-if="isRegister">
          <span>Xác nhận mật khẩu</span>
          <input v-model="form.confirmPassword" required minlength="10" maxlength="128" type="password" autocomplete="new-password" placeholder="••••••••••">
        </label>

        <p v-if="auth.error" class="auth-error">{{ auth.error }}</p>
        <button type="submit" :disabled="auth.loading">
          {{ auth.loading ? 'Đang xử lý…' : isRegister ? 'Đăng ký an toàn' : 'Đăng nhập' }}
        </button>
      </form>

      <p class="auth-switch">
        {{ isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?' }}
        <RouterLink :to="isRegister ? '/login' : '/register'">
          {{ isRegister ? 'Đăng nhập' : 'Đăng ký' }}
        </RouterLink>
      </p>

      <div class="security-note">
        <span>●</span>
        <p><strong>Phiên đăng nhập bảo mật</strong>Refresh token được lưu trong cookie HttpOnly; access token không được ghi vào localStorage.</p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.auth-page{min-height:100vh;display:grid;place-items:center;padding:28px;color:#fff;background:radial-gradient(circle at 18% 15%,rgba(29,185,84,.14),transparent 28%),radial-gradient(circle at 88% 78%,rgba(29,185,84,.07),transparent 30%),#121212}.auth-logo{position:fixed;top:24px;left:26px;width:48px;aspect-ratio:1;display:grid;place-items:center;border-radius:12px;color:#07110a;background:#1db954;font-weight:800;text-decoration:none}.auth-logo:hover{background:#1ed760}.auth-card{width:min(470px,100%);padding:34px;border:1px solid rgba(255,255,255,.08);border-radius:14px;background:#181818;box-shadow:0 28px 70px rgba(0,0,0,.38)}.auth-heading small{color:#1ed760;font-size:.7rem;font-weight:800;letter-spacing:.15em}.auth-heading h1{margin:8px 0 7px;font-size:clamp(2rem,6vw,3.2rem);line-height:1}.auth-heading p{margin:0;color:#a7a7a7;line-height:1.55}.auth-card form{display:grid;gap:15px;margin-top:27px}.auth-card label{display:grid;gap:7px;color:#d0d0d0;font-size:.86rem}.auth-card label>small{color:#8a8a8a;font-size:.72rem;line-height:1.45}.auth-card input{width:100%;min-height:48px;padding:0 14px;border:1px solid rgba(255,255,255,.08);border-radius:10px;outline:0;color:#fff;background:#242424}.auth-card input:focus{border-color:#1db954;box-shadow:0 0 0 3px rgba(29,185,84,.11)}.auth-card form>button{min-height:48px;margin-top:3px;border:0;border-radius:20px;color:#07110a;background:#1db954;font-weight:800;cursor:pointer}.auth-card form>button:hover:not(:disabled){background:#1ed760}.auth-card form>button:disabled{cursor:wait;opacity:.55}.auth-error{margin:0;padding:11px;border-radius:10px;color:#ff9ab2;background:rgba(255,72,115,.09);font-size:.82rem}.auth-switch{margin:20px 0 0;color:#a7a7a7;text-align:center;font-size:.85rem}.auth-switch a{color:#1ed760;font-weight:800}.security-note{display:flex;gap:10px;margin-top:21px;padding:13px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:#242424}.security-note>span{color:#1ed760;font-size:.65rem}.security-note p{margin:0;color:#a7a7a7;font-size:.73rem;line-height:1.5}.security-note strong{display:block;color:#fff}@media(max-width:560px){.auth-page{padding:75px 12px 25px}.auth-logo{top:15px;left:15px}.auth-card{padding:24px 18px;border-radius:14px}}
</style>
