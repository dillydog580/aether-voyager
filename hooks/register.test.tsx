import { expect, test } from 'claude-code/testing'

const BACKDROP = {
  plugin: 'aether-voyager',
  component: 'Backdrop',
  requestId: 'backdrop',
  props: { scene: 'voyager', plugin: 'aether-voyager', glass: { blur: 0, opacity: 0.42 } },
} as const

async function altOf(ui: { drawn: () => Promise<unknown> }): Promise<unknown> {
  const tree = (await ui.drawn()) as { props?: { alt?: unknown; source?: unknown } }

  expect(typeof tree.props?.source).toBe('string')
  expect((tree.props?.source as string).length).toBeLessThan(131072)

  return tree.props?.alt
}

test('the engine runs hot for a turn of the main loop and idles when it ends', async ($, on) => {
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'look' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })

  expect(await altOf(ui)).toMatch(/your move/)

  await $.turn.start({ text: 'hi', turnId: 't1' })
  expect(await altOf(ui)).toMatch(/full steam/)

  // A subagent's turn ending leaves the main loop's engine as it is.
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 's1', agentId: 'a1', reason: 'answer' })
  expect(await altOf(ui)).toMatch(/full steam/)

  await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  expect(await altOf(ui)).toMatch(/your move/)

  await ui.unmount()
})

test("another plugin's backdrop is left alone", async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({
    ...BACKDROP,
    props: { ...BACKDROP.props, plugin: 'someone-else' },
    surface: 'desktop',
  })

  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
})

test('the lighthouse signals while Claude waits on an answer, and the work resumes after', async ($, on) => {
  let release: () => void = () => {}
  const answered = new Promise<void>(resolve => {
    release = resolve
  })

  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'look' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('tool.call', async () => {
    await answered

    return { result: { answers: {} } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })

  await $.turn.start({ text: 'hi', turnId: 't1' })

  const call = $.tool.call({ tool: 'AskUserQuestion', questions: [] } as never)

  // Let the call reach the hook and the backdrop redraw.
  for (let tick = 0; tick < 20; tick += 1) await Promise.resolve()
  expect(await altOf(ui)).toMatch(/has a question/)

  release()
  await call
  expect(await altOf(ui)).toMatch(/full steam/)

  await ui.unmount()
})
