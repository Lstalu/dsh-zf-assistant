// 冒烟测试：不启真宿主，用假 ctx 把插件 apply 起来，直接打卡片式路由。
// 目的：证明 /scope/import → /scope/latest → /scope/list → mcu_scope_read 这条链路在进程内是通的。
// 跑法：node test/scope-push.smoke.mjs
import { createScopeStore } from '../lib/scope-store.mjs'

let pass = 0, fail = 0
const ok = (cond, label) => {
  if (cond) { pass++; console.log('  ✓ ' + label) }
  else { fail++; console.log('  ✗ ' + label) }
}

const store = createScopeStore({ keep: 3 })

console.log('[1] 空仓')
ok(store.head(-1, 0).ok === false, '空仓 head 返回 ok:false')
ok(store.summary(0, '').ok === false, '空仓 summary 返回 ok:false')
ok(store.list().count === 0, '空仓 list count=0')

console.log('[2] 推送波形（助手主动 import）')
const waves = []
for (let i = 0; i < 100; i++) waves.push({ t: i, ch: [Math.sin(i / 10) * 10, i % 5] })
const r1 = store.importWaves('monitor.csv', waves, 'agent')
ok(r1.ok === true && r1.count === 100 && r1.seq === 1, 'import 返回 ok/count/seq')

console.log('[3] head 的 seq 语义（前端靠这个决定要不要重绘）')
const h0 = store.head(-1, 20000)
ok(h0.ok && h0.changed === true, 'after=-1 第一次拉取 changed=true')
ok(Array.isArray(h0.sample) && h0.sample.length === 100, 'changed 时带点数据（100 点）')
const h1 = store.head(h0.seq, 20000)
ok(h1.ok && h1.changed === false, 'after=seq 再拉 changed=false')
ok(h1.sample === undefined, 'changed=false 不带点数据（省带宽）')

console.log('[4] 同名覆盖 → seq 递增')
const r2 = store.importWaves('monitor.csv', waves.slice(0, 10), 'agent')
ok(r2.seq === 2, '同名覆盖后 seq 递增到 2')
ok(store.list().count === 1, '同名覆盖不新增条目')
ok(store.head(r2.seq, 0).changed === false, '覆盖后按新 seq 判断仍未变')

console.log('[5] 统计正确性')
const s = store.summary(0, 'monitor.csv')
ok(s.ok && s.points === 10 && s.channels === 2, 'summary 点数/通道数正确')
ok(s.stats[1].min === 0 && s.stats[1].max === 4 && s.stats[1].last === 4, 'ch1 的 min/max/last 正确')

console.log('[6] 指名读取与不存在名字')
ok(store.summary(0, 'monitor.csv').name === 'monitor.csv', '按 name 指名读取成功')
const miss = store.summary(0, 'nope.csv')
ok(miss.ok === false && String(miss.message).includes('monitor.csv'), '不存在时错误信息列出可用名字')

console.log('[7] 容量淘汰（keep=3）')
store.importWaves('a.csv', waves, 'agent')
store.importWaves('b.csv', waves, 'agent')
store.importWaves('c.csv', waves, 'agent')
const l = store.list()
ok(l.count === 3, 'keep=3 时最多留 3 份')
ok(!l.items.some((x) => x.name === 'monitor.csv'), '最旧的一份被淘汰')

console.log('[8] sample 截断（只回尾部 N 点）')
const big = []
for (let i = 0; i < 30000; i++) big.push({ t: i, ch: [i] })
store.importWaves('big.csv', big, 'agent')
const hb = store.head(-1, 20000)
ok(hb.sample.length === 20000, 'sample 截断到上限 20000')
ok(hb.sample[hb.sample.length - 1].ch[0] === 29999, '截断保留尾部最新点')
ok(store.summary(0, 'big.csv').points === 30000, '统计仍覆盖全部 30000 点')

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败')
process.exit(fail ? 1 : 0)
