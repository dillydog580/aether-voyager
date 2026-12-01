/**
 * What the scene shows of Claude: `busy` while a turn runs (the ship at full steam), `asking` while Claude waits on
 * an answer to its question (the lighthouse signals), `idle` once the turn is over and it's your move.
 */
export type Engine = 'idle' | 'busy' | 'asking'

declare module 'claude-code' {
  interface PluginState {
    'aether-voyager': { engine: Engine }
  }
}
