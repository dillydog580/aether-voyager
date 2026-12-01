# Aether Voyager

A theme for the Claude Code desktop app: a big-pixel magepunk airship over a sea of cloud that shows you what
Claude is doing.

![Aether Voyager: the airship idles, goes to full steam while Claude works, and the lighthouse signals when Claude has a question](media/preview.gif)

**The ship is Claude.** While a turn runs it goes to full steam: the propeller races, the arcane crystal blazes,
a rune ring spins round it and sparks trail behind.

**The lighthouse is you.** When Claude finishes and it's your move, the lamp burns steady and warm. While Claude
works it's banked low. When Claude asks you a question, it flashes a signal until you answer.

[Watch the 22-second demo (MP4)](media/demo.mp4)

| Golden hour (light mode) | Moonlight (dark mode) |
| --- | --- |
| ![Light mode: the airship and a floating island with a lighthouse at golden hour](media/light.png) | ![Dark mode: the airship under a full moon while the lighthouse flashes](media/dark.png) |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install aether-voyager --marketplace dillydog580/aether-voyager
```

Answer `y` to add the marketplace, then press Enter to install for your user. The theme is on from then on,
including in the desktop app's Code tab.

From a shell instead:

```bash
claude plugin install aether-voyager --marketplace dillydog580/aether-voyager
```

In the desktop app, where `/plugin` doesn't run: click **+** next to the prompt box, then **Plugins**,
**Add marketplace** with `dillydog580/aether-voyager`, then **Add plugin**.

Needs Claude Code 2.1.275 or later. To remove it: `claude plugin uninstall aether-voyager`.

## What's in the scene

- An oxblood envelope with brass fittings and a guild sigil, a planked gondola with lamplit portholes, and an
  arcane crystal hanging in a brass cage beneath it.
- A floating island to the left with a beacon tower, hanging roots, crystal veins and a thread of waterfall.
- Three banks of cloud drifting at different speeds, rimmed with gold by day and silver by night, plus high
  cirrus, sun shafts, a distant ship, and stars that twinkle after dark.
- Colors to match: warm ivory and oat by day, ink-blue by night, with clay keywords, green strings and teal
  literals.

It's laid out around the conversation. The ship sits right of the text column and the island left of it, the
sky behind the words stays calm, and panels are frosted at 42% so text keeps its contrast in both modes.
With Reduce Motion on, the scene rests on one still frame.

## How it works

Everything is drawn in code as one SVG of 160 × 100 big pixels, built once when the theme loads
(`hooks/scene.ts`). There are no image files. The hooks module (`hooks/register.tsx`) listens for three things:
a turn of the main conversation starting, Claude asking you a question, and the turn ending. It swaps the scene
between idle, full steam and signalling. Subagent turns don't change it.

The theme reads and sends nothing. It only listens for turns starting and ending.

Tests: `claude plugin test .`

## License

MIT, except `hooks/make-colors.js` and `hooks/make-colors.d.ts`, which are copied unchanged from Claude Code's
plugin-authoring kit. See [LICENSE](LICENSE).
