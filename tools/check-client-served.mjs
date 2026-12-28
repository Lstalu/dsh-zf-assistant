// 检查前端半体是否已是新版：找页面里 zf-assistant 的 client 脚本地址，抓下来查关键字符串。
const base = process.argv[2] || 'http://127.0.0.1:62068'

const html = await (await fetch(base + '/')).text()
const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1])
console.log('页面脚本数:', srcs.length)
for (const s of srcs) console.log('  ' + s.slice(0, 120))

const zf = srcs.filter((s) => s.includes('zf'))
console.log('\nzf 相关脚本:', zf.length ? zf.join(' | ') : '(页面里没有直接引用，可能是动态注入)')

for (const s of zf) {
  const url = s.startsWith('http') ? s : base + (s.startsWith('/') ? s : '/' + s)
  const body = await (await fetch(url)).text()
  console.log('\n=== ' + url + '  ' + body.length + ' 字节')
  console.log('  含 scope/imported 两段式轮询:', body.includes('/seekfree-api/scope/imported'))
  console.log('  含 scopeMark 指纹变量:', body.includes('scopeMark'))
  console.log('  含 scope/latest（旧写法）:', body.includes('/seekfree-api/scope/latest'))
  console.log('  含「助手推送波形」:', body.includes('助手推送波形'))
}
