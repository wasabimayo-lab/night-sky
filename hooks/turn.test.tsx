import { expect, test, type TestBody } from 'claude-code/testing'

const BACKDROP = {
  plugin: 'night-sky',
  surface: 'desktop',
  component: 'Backdrop',
  props: { scene: 'night', plugin: 'night-sky', glass: { blur: 0, opacity: 0 } },
} as const

type Values = { cygMode: number; cygLit: number; waitAX: number }

/** One finished task on 30 November 2026 (the Archer's month), from what the store held. */
async function afterOneTask(
  $: Parameters<TestBody>[0],
  on: Parameters<TestBody>[1],
  held: unknown,
) {
  let saved = held
  on('clock.now', () => ({ value: 1795996800000 }))
  // A wait is over when its dispatch resolves: these never are, so the
  // moment is still playing when the scene is looked at.
  on('clock.every', () => new Promise<never>(() => {}))
  on('clock.after', () => new Promise<never>(() => {}))
  on('store.get', () => ({ value: saved }))
  on('store.set', (_, e) => {
    saved = e.value
    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'night-sky' } }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'night' } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', (_, e) => ({ text: e.answer }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.complete({ reason: 'answer', answer: 'done', durationMs: 1000, isAborted: false, turnId: 'turn-1' })

  const ui = await $.ui.mount(BACKDROP)
  const values = (await ui.find({ type: 'Shader' }))?.props.values as Values
  const source = String((await ui.find({ type: 'Svg' }))?.props.source)
  await ui.unmount()
  return { saved, values, source }
}

// This month's constellation goes first: while it is not whole, the task's
// star is its, the journey's count stays, and the line that waits is its.
test("a task links this month's constellation first", { options: { style: 'All stars' } }, async ($, on) => {
  const { saved, values, source } = await afterOneTask($, on, { tasks: 12, skies: 2, sign: { key: 'Sagittarius 2026', lit: 2 } })

  expect(saved).toEqual({ tasks: 12, skies: 2, sign: { key: 'Sagittarius 2026', lit: 3 } })
  expect(source).toContain('mnew')
  expect(source).not.toContain('class="jck"')
  // Cygnus, five of six linked, keeps still; the waiting line is in the left box.
  expect(values.cygMode).toBe(3)
  expect(values.cygLit).toBe(5)
  expect(values.waitAX).toBeGreaterThan(1000)
})

// Once it is whole the journey goes on. The task that links Cygnus's last
// star: the scene must carry the clock the shader plays Cygnus's finishing
// moment by, and the shader must be told Cygnus is finished.
test('with the month whole, the task that finishes Cygnus starts its moment', { options: { style: 'All stars' } }, async ($, on) => {
  const { saved, values, source } = await afterOneTask($, on, { tasks: 12, skies: 2, sign: { key: 'Sagittarius 2026', lit: 8 } })

  expect(saved).toEqual({ tasks: 13, skies: 2, sign: { key: 'Sagittarius 2026', lit: 8 } })
  expect(values.cygMode).toBe(2)
  expect(values.cygLit).toBe(6)
  expect(source).toContain('class="jck"')
  expect(source).not.toContain('mnew')
})

// The `style` setting reaches the sky: with 'Stars only' the shader is
// told so (4 more: 6 is Cygnus finished), and the scene still carries the
// clock for Cygnus's finishing moment.
test("with no style set, the sky is drawn in 'Stars only'", async ($, on) => {
  const { values, source } = await afterOneTask($, on, { tasks: 12, skies: 2, sign: { key: 'Sagittarius 2026', lit: 8 } })

  expect(values.cygMode).toBe(6)
  expect(values.cygLit).toBe(6)
  expect(source).toContain('class="jck"')
  expect(source).not.toContain('class="jl')
})

test("the 'Simple' setting is the one the sky is drawn in", { options: { style: 'Simple' } }, async ($, on) => {
  const { values, source } = await afterOneTask($, on, { tasks: 12, skies: 2, sign: { key: 'Sagittarius 2026', lit: 8 } })

  expect(values.cygMode).toBe(14)
  expect(values.cygLit).toBe(6)
  expect(source).toContain('class="jck"')
  expect(source).not.toContain('class="jl')
})
