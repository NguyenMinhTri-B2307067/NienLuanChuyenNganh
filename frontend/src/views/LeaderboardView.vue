<script setup>
import { computed, onMounted, ref } from 'vue'

const scores = ref([])
const loading = ref(true)
const error = ref('')
const difficulty = ref('all')

const filteredScores = computed(() => difficulty.value === 'all'
  ? scores.value
  : scores.value.filter((item) => item.difficulty === difficulty.value))

const podium = computed(() => {
  const [first, second, third] = filteredScores.value
  return [second, first, third].filter(Boolean)
})

const bestScore = computed(() => filteredScores.value[0]?.score || 0)
const averageAccuracy = computed(() => {
  if (!filteredScores.value.length) return 0
  const total = filteredScores.value.reduce((sum, item) => sum + Number(item.accuracy), 0)
  return (total / filteredScores.value.length).toFixed(1)
})

onMounted(loadScores)

async function loadScores() {
  loading.value = true
  error.value = ''
  try {
    const response = await fetch('/api/leaderboard?limit=50')
    const result = await response.json()
    if (!response.ok) throw new Error(result.message || 'Không tải được bảng xếp hạng')
    scores.value = result.data || []
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    loading.value = false
  }
}

function rankOf(item) {
  return filteredScores.value.findIndex((score) => score.id === item.id) + 1
}

function formatScore(value) {
  return Number(value || 0).toLocaleString('vi-VN')
}

function formatDate(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(new Date(value))
}
</script>

<template>
  <main class="leaderboard-page">
    <header class="leaderboard-header">
      <div>
        <span>RHYTHM RANKING</span>
        <h1>Bảng xếp hạng</h1>
        <p>Thành tích tốt nhất từ các màn chơi D/F/J/K.</p>
      </div>
      <div class="header-actions">
        <button type="button" @click="loadScores">Làm mới</button>
        <RouterLink to="/">Thư viện</RouterLink>
      </div>
    </header>

    <section class="summary-grid">
      <article><small>LƯỢT CHƠI</small><strong>{{ filteredScores.length }}</strong><span>đã lưu</span></article>
      <article><small>ĐIỂM CAO NHẤT</small><strong>{{ formatScore(bestScore) }}</strong><span>best score</span></article>
      <article><small>ACCURACY TB</small><strong>{{ averageAccuracy }}%</strong><span>toàn bảng</span></article>
    </section>

    <nav class="difficulty-filter" aria-label="Lọc độ khó">
      <button
        v-for="item in ['all', 'easy', 'normal', 'hard']"
        :key="item"
        :class="{ active: difficulty === item }"
        type="button"
        @click="difficulty = item"
      >{{ item === 'all' ? 'Tất cả' : item }}</button>
    </nav>

    <p v-if="loading" class="page-state">Đang tải bảng xếp hạng…</p>
    <p v-else-if="error" class="page-state error">{{ error }}</p>

    <template v-else-if="filteredScores.length">
      <section class="podium" aria-label="Top 3 người chơi">
        <article
          v-for="player in podium"
          :key="player.id"
          :class="[`rank-${rankOf(player)}`]"
        >
          <div class="medal">{{ rankOf(player) }}</div>
          <span class="avatar">{{ player.playerName.charAt(0).toUpperCase() }}</span>
          <h2>{{ player.playerName }}</h2>
          <strong>{{ formatScore(player.score) }}</strong>
          <small>{{ player.songTitle }} · {{ player.difficulty }}</small>
        </article>
      </section>

      <section class="ranking-card">
        <div class="table-heading"><span>RANK</span><span>PLAYER</span><span>TRACK</span><span>ACCURACY</span><span>SCORE</span></div>
        <article v-for="(item, index) in filteredScores" :key="item.id" class="ranking-row">
          <b class="rank-number">{{ String(index + 1).padStart(2, '0') }}</b>
          <div class="player-cell"><i>{{ item.playerName.charAt(0).toUpperCase() }}</i><span><strong>{{ item.playerName }}</strong><small>{{ formatDate(item.createdAt) }}</small></span></div>
          <div class="track-cell"><strong>{{ item.songTitle }}</strong><small>{{ item.difficulty }} · {{ item.maxCombo }} combo</small></div>
          <span class="accuracy">{{ Number(item.accuracy).toFixed(1) }}%</span>
          <div class="score-cell"><strong>{{ formatScore(item.score) }}</strong><b :class="`grade grade-${item.grade.toLowerCase()}`">{{ item.grade }}</b></div>
        </article>
      </section>
    </template>

    <section v-else class="empty-state">
      <span>♛</span><h2>Chưa có thành tích</h2>
      <p>Hoàn thành một màn chơi để xuất hiện trên bảng xếp hạng.</p>
      <RouterLink to="/game">Chơi ngay</RouterLink>
    </section>
  </main>
</template>

<style scoped>
.leaderboard-page{min-height:calc(100vh - 92px);padding:36px;color:#f5f7fb;background:radial-gradient(circle at 15% 0,rgba(66,250,131,.13),transparent 28%),radial-gradient(circle at 90% 20%,rgba(89,84,255,.14),transparent 30%),#080a12}.leaderboard-header{max-width:1180px;display:flex;align-items:flex-start;justify-content:space-between;gap:25px;margin:0 auto}.leaderboard-header>div:first-child>span{color:#43ff82;font-size:.72rem;font-weight:900;letter-spacing:.18em}.leaderboard-header h1{margin:7px 0;font-size:clamp(2.3rem,5vw,4.8rem);line-height:1}.leaderboard-header p{margin:0;color:#9299a8}.header-actions{display:flex;gap:8px}.header-actions button,.header-actions a{min-height:42px;padding:0 15px;border:1px solid rgba(255,255,255,.12);border-radius:9px;color:white;background:#171a23;cursor:pointer;text-decoration:none;line-height:40px}.summary-grid{max-width:1180px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:28px auto 18px}.summary-grid article{display:grid;gap:5px;padding:18px;border:1px solid rgba(255,255,255,.07);border-radius:13px;background:#151821}.summary-grid small{color:#788091;font-size:.67rem;letter-spacing:.13em}.summary-grid strong{font-size:1.8rem}.summary-grid span{color:#777f90;font-size:.72rem}.difficulty-filter{max-width:1180px;display:flex;gap:8px;margin:0 auto 24px}.difficulty-filter button{padding:9px 15px;border:0;border-radius:20px;color:#8991a1;background:transparent;cursor:pointer;text-transform:capitalize}.difficulty-filter button.active{color:#07100b;background:#43ff82;font-weight:800}.podium{max-width:850px;display:flex;align-items:flex-end;justify-content:center;gap:12px;margin:45px auto 30px}.podium article{width:30%;min-height:205px;display:grid;justify-items:center;align-content:center;padding:18px;border:1px solid rgba(255,255,255,.08);border-radius:17px 17px 5px 5px;background:linear-gradient(180deg,#1c202c,#11141c);text-align:center}.podium .rank-1{min-height:260px;border-color:rgba(255,216,83,.38);background:linear-gradient(180deg,rgba(255,216,83,.15),#13161e)}.medal{width:32px;aspect-ratio:1;display:grid;place-items:center;margin-bottom:10px;border-radius:50%;color:#07100b;background:#a7afbf;font-weight:900}.rank-1 .medal{background:#ffd853}.rank-3 .medal{background:#ce8452}.podium .avatar{width:54px;aspect-ratio:1;display:grid;place-items:center;border-radius:14px;color:#07100b;background:linear-gradient(135deg,#43ff82,#58b7ff);font-size:1.3rem;font-weight:900}.podium h2{margin:10px 0 3px;font-size:1rem}.podium>article>strong{font-size:1.25rem}.podium small{margin-top:5px;color:#848c9c;font-size:.67rem;text-transform:capitalize}.ranking-card{max-width:1180px;margin:auto;border:1px solid rgba(255,255,255,.07);border-radius:15px;background:#13161e;overflow:hidden}.table-heading,.ranking-row{display:grid;grid-template-columns:65px 1.2fr 1.5fr 100px 145px;align-items:center;gap:12px;padding:0 18px}.table-heading{min-height:42px;color:#707889;background:#0d0f15;font-size:.65rem;letter-spacing:.12em}.ranking-row{min-height:72px;border-top:1px solid rgba(255,255,255,.055)}.ranking-row:hover{background:rgba(255,255,255,.025)}.rank-number{color:#6f7787;font-size:.8rem}.player-cell,.score-cell{display:flex;align-items:center;gap:10px}.player-cell i{width:35px;aspect-ratio:1;display:grid;place-items:center;border-radius:9px;color:#07100b;background:#43ff82;font-style:normal;font-weight:900}.player-cell span,.track-cell{display:grid;gap:3px}.player-cell small,.track-cell small{color:#737b8c;font-size:.68rem}.track-cell small{text-transform:capitalize}.accuracy{color:#8fffe1;font-variant-numeric:tabular-nums}.score-cell{justify-content:space-between}.score-cell>strong{font-variant-numeric:tabular-nums}.grade{width:29px;aspect-ratio:1;display:grid;place-items:center;border-radius:7px;color:#07100b;background:#8790a0}.grade-s,.grade-a{background:#43ff82}.grade-b{background:#68b9ff}.grade-c{background:#ffd15a}.page-state,.empty-state{max-width:1180px;margin:40px auto;padding:50px;border:1px solid rgba(255,255,255,.07);border-radius:15px;color:#8c94a4;background:#13161e;text-align:center}.page-state.error{color:#ff92ab}.empty-state{display:grid;justify-items:center}.empty-state>span{font-size:2.5rem;color:#43ff82}.empty-state h2{margin:8px}.empty-state p{margin:0 0 18px}.empty-state a{padding:11px 20px;border-radius:9px;color:#07100b;background:#43ff82;font-weight:900;text-decoration:none}@media(max-width:760px){.leaderboard-page{padding:24px 12px 110px}.leaderboard-header{display:block}.header-actions{margin-top:18px}.summary-grid{grid-template-columns:1fr 1fr}.summary-grid article:last-child{grid-column:1/-1}.podium{gap:5px}.podium article{width:33%;padding:10px 4px}.podium .rank-1{min-height:230px}.podium h2{font-size:.8rem}.table-heading{display:none}.ranking-row{grid-template-columns:35px 1fr auto;gap:8px;padding:10px;min-height:75px}.track-cell{display:none}.accuracy{display:none}.score-cell{gap:6px}.ranking-card{border-radius:11px}}
</style>
