// Tumbleworks — Physics Sandbox: shared tuning constants.
// One place for every number that shapes how the world feels, so the
// physics, the tools and the scenes all agree on gravity, sizes and scores.

export const SandboxConfig = {
  // Canvas the game draws into (the page is 1280 wide; the toolbar sits above).
  canvasWidth: 1280,
  canvasHeight: 720,

  // World gravity in px/s^2. Moon gravity is a third of this, zero-G is 0.
  gravityNormal: 1500,
  gravityMoon: 500,
  gravityZero: 0,

  // Fixed physics step: the loop advances the world in 1/120 s slices.
  stepSeconds: 1 / 120,
  velocityIterations: 40,

  // How strongly the mouse spring pulls a grabbed body, and how much it damps.
  grabStiffness: 2600,
  grabDamping: 26,
  grabMaxForce: 90000,

  // Bomb: the radius its blast reaches and the impulse at its centre.
  bombRadius: 260,
  bombImpulse: 26000,

  // Wind: a sideways gust that swells and fades like a sine wave.
  windPeakForce: 260,

  // Breakable plank joints snap once a single step's impulse passes this.
  jointBreakImpulse: 1500,

  // Scoring: knocking a star target off its pedestal, and snapping a joint.
  starScore: 100,
  jointBreakScore: 25,

  // Bodies that fall far below the floor are removed so the world stays light.
  killY: 1400,
  killX: 2200,

  // Spawn jitter uses a seeded generator, so the demo scenes are identical
  // on every load and every screenshot shows the same opening layout.
  sceneSeed: 20261129,
};

// A tiny seeded generator (mulberry32): deterministic scenes, no Math.random
// in the world setup, so a scene rebuild always looks the same.
export function makeSeededRandom(seed) {
  let state = seed >>> 0;
  return function seededRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
