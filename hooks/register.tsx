import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Engine } from '../types'
import { makeColors } from './make-colors.js'
import { SCENE_ALT, voyagerScene } from './scene'

const PLUGIN = 'aether-voyager'
const SCENE = 'voyager'

/** Whether a turn is running in the main conversation; the backdrop redraws when it changes. */
const engine = atom({ plugin: 'aether-voyager', key: 'engine' } as const, 'idle' as Engine)

// Both pictures are built once, when the module loads.
const SCENES: Record<Engine, string> = { idle: voyagerScene('idle'), busy: voyagerScene('busy'), asking: voyagerScene('asking') }

// Ivory and brass by day, moonlit ink-blue by night. Clay keywords, green strings, arcane teal literals.
const { theme, problems } = makeColors({
  label: 'Aether Voyager',
  roles: { accent: '#c25e3c', danger: '#c23b36', success: '#4f8f3c', warning: '#c8961e', pro: '#2a9a9a' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#efe9dd',
        'surface-1': '#f5f0e6',
        'surface-2': '#fbf8f2',
        'text-primary': '#2a2019',
        'text-secondary': '#54453a',
        'text-muted': '#6a5a4c',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0f1222',
        'surface-1': '#151829',
        'surface-2': '#1b1e31',
        'surface-3': '#212438',
        'text-primary': '#f1e9db',
        'text-secondary': '#cfc4b1',
        'text-muted': '#a99e8c',
      },
    },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  // A thin veil and no blur, so the pixels stay crisp behind the words.
  backdrop: { scene: SCENE, glass: { blur: 0, opacity: 0.42 } },
}

async function setEngine($: EngineInterface, next: Engine): Promise<void> {
  if ((await read($, engine)) !== next) {
    await update($, engine, () => next)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    await update($, engine, () => 'idle')

    // No status line: a reload can run before a window is attached, and its reason would linger there.
    // Clear any left by an earlier version of this mod.
    $.ui.status(undefined)
    await $.theme.set(LOOK)

    return next(e)
  })

  // The ship goes to full steam when a turn of the main conversation starts, and idles when it ends however it ends.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await setEngine($, 'busy')
    }

    return next(e)
  })

  // While Claude waits on your answer to its question, the lighthouse signals; the work resumes when you answer.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e)
    }

    await setEngine($, 'asking')

    try {
      return await next(e)
    } finally {
      await setEngine($, 'busy')
    }
  }).catch(($, e, next) => next(e)) // The lighthouse is decoration: if it fails, the question still goes through.

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await setEngine($, 'idle')
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== PLUGIN || e.props.scene !== SCENE || (e.surface !== 'desktop' && e.surface !== 'mobile')) {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)
    const now = await read($, engine)

    return <Svg isInteractive source={SCENES[now]} alt={SCENE_ALT[now]} />
  })
}
