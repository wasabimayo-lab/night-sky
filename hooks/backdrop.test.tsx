import { expect, test } from 'claude-code/testing'

// The backdrop's tree must be one the desktop surface accepts: a scene the
// engine refuses (markup it does not allow) draws nothing at all.
test('the night scene is accepted as a backdrop', async ($, on) => {
  on('clock.now', () => ({ value: 1795996800000 }))
  const ui = await $.ui.mount({
    plugin: 'night-sky',
    surface: 'desktop',
    component: 'Backdrop',
    props: { scene: 'night', plugin: 'night-sky', glass: { blur: 0, opacity: 0 } },
  })

  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})
