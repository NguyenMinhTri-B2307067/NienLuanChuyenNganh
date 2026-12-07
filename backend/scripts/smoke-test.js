const apiBaseUrl = process.env.API_BASE_URL || 'http://127.0.0.1:5000'

async function request(path) {
  const response = await fetch(`${apiBaseUrl}${path}`)
  const result = await response.json()
  if (!response.ok) {
    throw new Error(`${path}: ${result.message || `HTTP ${response.status}`}`)
  }
  return result
}

async function run() {
  const health = await request('/api/health')
  if (health.status !== 'ok' || health.database !== 'mysql') {
    throw new Error('API chưa kết nối MySQL')
  }

  const songsResult = await request('/api/songs')
  const songs = songsResult.data || []
  if (!songs.length) throw new Error('Thư viện chưa có bài hát')
  const playableSongs = songs.filter((song) => song.sourceType !== 'spotify')
  if (!playableSongs.length) throw new Error('Thư viện chưa có bài hát dành cho Rhythm Game')

  let beatmapCount = 0
  for (const song of playableSongs) {
    const result = await request(`/api/songs/${song.id}/beatmaps`)
    const difficulties = new Set((result.data || []).map((item) => item.difficulty))
    if (!['easy', 'normal', 'hard'].every((item) => difficulties.has(item))) {
      throw new Error(`Bài ${song.title} chưa đủ ba độ khó`)
    }
    beatmapCount += result.data.length
  }

  const firstBeatmaps = await request(`/api/songs/${playableSongs[0].id}/beatmaps`)
  const firstBeatmap = await request(`/api/beatmaps/${firstBeatmaps.data[0].id}`)
  if (!Array.isArray(firstBeatmap.data.notes) || !firstBeatmap.data.notes.length) {
    throw new Error('Beatmap đầu tiên không có note')
  }

  const leaderboard = await request('/api/leaderboard?limit=50')
  if (!Array.isArray(leaderboard.data)) {
    throw new Error('Leaderboard trả về sai định dạng')
  }

  const protectedScore = await fetch(`${apiBaseUrl}/api/scores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ beatmapId: firstBeatmaps.data[0].id, score: 0 }),
  })
  if (protectedScore.status !== 401) {
    throw new Error('API lưu điểm chưa được bảo vệ bằng đăng nhập')
  }

  console.log([
    'Smoke test thành công',
    `- MySQL: ${health.databaseName}`,
    `- Bài hát: ${songs.length}`,
    `- Bài Rhythm Game: ${playableSongs.length}`,
    `- Beatmap: ${beatmapCount}`,
    `- Thành tích: ${leaderboard.data.length}`,
  ].join('\n'))
}

run().catch((error) => {
  console.error(`Smoke test thất bại: ${error.message}`)
  process.exitCode = 1
})
