export const GROUND = 216
export const PLAYER_X = 80
export const WIDTH = 32
export const MAX_TICKS = 60 * 60 * 2 * 60 // two hours at 60 Hz
export const STEP = 1000 / 60

export function createRun(seed) {
  return { seed, tick: 0, y: 108, v: 0, scroll: 0, gates: [], score: 0, ended: false }
}

function nextGate(run) {
  const last = run.gates.at(-1)
  run.seed = (Math.imul(1664525, run.seed) + 1013904223) >>> 0
  const target = 56 + (run.seed % 105)
  const center = last ? Math.max(last.center - 46, Math.min(last.center + 46, target)) : 105
  run.gates.push({
    x: last ? last.x + 111 : 229,
    center,
    gap: 72 - Math.min(14, Math.floor(run.score / 3) * 2),
    passed: false,
  })
}

// Shared fixed-step simulation. Inputs are tick numbers, never a claimed score.
export function step(run, flap) {
  if (run.ended) return
  run.tick++
  run.v = flap ? -2.6 : Math.min(4.8, run.v + 0.157)
  run.y += run.v
  if (run.y < 6) {
    run.y = 6
    run.v = 0
  }
  const speed = 1.24 + Math.min(0.39, run.score * 0.009)
  run.scroll += speed
  if (run.gates[0]?.x < -WIDTH) run.gates.shift()
  if (!run.gates.length || run.gates.at(-1).x < 320) nextGate(run)
  for (const gate of run.gates) {
    gate.x -= speed
    // The tail, ears and wing tips can graze the stones.
    if (
      gate.x < PLAYER_X + 8 &&
      gate.x + WIDTH > PLAYER_X - 5 &&
      Math.abs(run.y - gate.center) + 5 > gate.gap / 2
    ) {
      run.ended = true
    }
    if (!gate.passed && gate.x + WIDTH <= PLAYER_X - 5) {
      run.score++
      gate.passed = true
    }
  }
  if (run.y >= GROUND - 5 || run.tick >= MAX_TICKS) run.ended = true
}

export function replay(seed, ticks, inputs) {
  if (
    !Number.isInteger(ticks) ||
    ticks <= 0 ||
    ticks > MAX_TICKS ||
    !Array.isArray(inputs) ||
    inputs.length > ticks ||
    inputs[0] !== 0
  )
    return null
  const run = createRun(seed)
  let i = 0
  while (run.tick < ticks && !run.ended) {
    const flap = inputs[i] === run.tick
    if (flap) i++
    step(run, flap)
  }
  return run.ended && run.tick === ticks && i === inputs.length ? run.score : null
}
