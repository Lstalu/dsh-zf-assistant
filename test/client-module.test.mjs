// 客户端半体装载契约：不启浏览器，按 DSH 的 __ModuleLoader__ 形状装载并执行 apply，
// 验证四个槽位都经 slots.inject 声明后才注册（防止槽位改名/提前 register 导致面板消失）。
import test from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import vm from 'node:vm'

test('lib/client.js 以 DSH 模块包装装载，并惰性注册四个槽位', () => {
  const source = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  let loaded
  const context = {
    window: { __ModuleLoader__: { load(descriptor) { loaded = descriptor } } },
    console,
  }
  vm.runInNewContext(source, context, { filename: 'lib/client.js' })
  assert.equal(loaded?.id, 'dsh-zf-assistant')
  assert.equal(typeof loaded.factory, 'function')

  // 只执行模块工厂与 apply；组件函数不渲染，因此 Hook 桩只需在“被误调用”时暴露问题。
  const react = new Proxy({ createElement: () => null }, {
    get(target, key) {
      if (key in target) return target[key]
      return () => { throw new Error('装载阶段不应调用 React Hook: ' + String(key)) }
    },
  })
  const plugin = loaded.factory((id) => {
    assert.equal(id, 'react')
    return react
  })
  assert.equal(plugin.name, 'zf-assistant')
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'layout'])
  assert.equal(typeof plugin.apply, 'function')

  const pending = []
  const registrations = []
  const injected = []
  const ctx = {
    effect(fn) { fn() },
    slots: {
      inject(name, fn) {
        injected.push(name)
        assert.ok(pending.includes(name) === false)
        pending.push(name)
        fn()
      },
      register(meta, component) {
        assert.ok(pending.includes(meta.name), '必须先 inject 再 register: ' + meta.name)
        assert.equal(typeof component === 'function' || (component && typeof component === 'object'), true)
        registrations.push(meta)
        return () => {}
      },
    },
  }
  plugin.apply(ctx)
  assert.deepEqual(injected, ['settings.section', 'sidebar.panellist', 'shell.overlay', 'main'])
  assert.deepEqual(registrations.map((m) => m.name), injected)
  assert.equal(registrations[0].id, 'zf-assistant')
  assert.equal(registrations[1].id, registrations[3].key)
  assert.equal(registrations[2].id, 'zf-float-host')
})
