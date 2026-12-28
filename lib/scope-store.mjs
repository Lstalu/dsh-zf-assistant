// 示波器波形仓库：前端导入 + 助手推送共用一份内存存储。
// 设计要点：
//  - 按 name 存多份，同名覆盖；seq 单调递增，前端据此判断「有没有新数据」，
//    否则每秒重绘会打断用户缩放。
//  - 只在内存，重启即失（波形属于运行时快照，不是资产）。
//  - 最多保留 keep 份，超出淘汰 seq 最小的一份，防长跑无限增长。

export const SAMPLE_CAP = 20000

function r3(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 1000) / 1000
}

export function createScopeStore({ keep = 8 } = {}) {
  const map = new Map()
  let seq = 0

  function latest() {
    let best = null
    for (const s of map.values()) if (!best || s.seq > best.seq) best = s
    return best
  }

  function importWaves(name, waves, from = 'client') {
    if (!Array.isArray(waves) || !waves.length) return { ok: false, message: 'waves 为空' }
    const nm = String(name || 'scope.csv')
    seq += 1
    const rec = { name: nm, waves, at: Date.now(), seq, from: String(from || 'client') }
    map.set(nm, rec)
    if (map.size > keep) {
      const oldest = [...map.values()].sort((x, y) => x.seq - y.seq)[0]
      if (oldest) map.delete(oldest.name)
    }
    return { ok: true, name: rec.name, count: waves.length, seq: rec.seq, at: rec.at }
  }

  function get(name) {
    return name ? map.get(String(name)) || null : latest()
  }

  // 只回带 seq 的头信息，前端先比对 seq，变化了才索取点数据
  function head(after = -1, sample = 0) {
    const s = latest()
    if (!s) return { ok: false, message: '没有导入的波形' }
    const out = { ok: true, name: s.name, at: s.at, seq: s.seq, from: s.from, points: s.waves.length, changed: s.seq > Number(after) }
    if (!out.changed) return out
    const n = Math.max(0, Math.min(SAMPLE_CAP, Number(sample) || 0))
    if (n > 0) out.sample = s.waves.length > n ? s.waves.slice(-n) : s.waves
    return out
  }

  // 每通道统计（min/max/mean/std/last）+ 可选抽样点
  function summary(sample = 0, name = '') {
    const s = get(name)
    if (!s || !Array.isArray(s.waves) || !s.waves.length) {
      return {
        ok: false,
        message: name
          ? '没有名为 ' + name + ' 的导入波形（可用: ' + ([...map.keys()].join(', ') || '空') + '）'
          : '没有导入的波形：请在前端示波器点「加载数据」，或由助手推送',
      }
    }
    const waves = s.waves
    const nCh = Math.max(1, ...waves.map((w) => (Array.isArray(w.ch) ? w.ch.length : 0)))
    const stats = []
    for (let k = 0; k < nCh; k++) {
      const ys = waves.map((w) => Number(w.ch && w.ch[k]) || 0)
      const n = ys.length
      const mean = ys.reduce((a, b) => a + b, 0) / n
      const varr = ys.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n
      let mn = Infinity, mx = -Infinity
      for (const v of ys) { if (v < mn) mn = v; if (v > mx) mx = v }
      stats.push({ ch: k, n, min: r3(mn), max: r3(mx), mean: r3(mean), std: r3(Math.sqrt(varr)), last: r3(ys[n - 1]) })
    }
    const out = { ok: true, name: s.name, at: s.at, seq: s.seq, from: s.from, points: waves.length, channels: nCh, stats }
    const n = Math.max(0, Math.min(SAMPLE_CAP, Number(sample) || 0))
    if (n > 0) out.sample = waves.length > n ? waves.slice(-n) : waves
    return out
  }

  function list() {
    const items = [...map.values()].sort((x, y) => y.seq - x.seq)
      .map((s) => ({ name: s.name, from: s.from, points: s.waves.length, at: s.at, seq: s.seq }))
    return { ok: true, count: items.length, items }
  }

  return { importWaves, latest, get, head, summary, list, get size() { return map.size } }
}
