// Tumbleworks — Physics Sandbox: the demo scenes and the goal.
// Each scene builds one playground from the same parts the player spawns:
// a plank tower on pedestals, a wrecking ball on a chain, a plank bridge
// with a wheel to roll across it. Three star targets sit on pedestals at
// the right; knocking them off is the goal, and the score is the result.

import { DistanceJoint, RigidBody } from './physics.js';
import { makeSeededRandom } from './config.js';

export const SceneName = {
  TOWER: 'tower',
  WRECKING: 'wrecking',
  BRIDGE: 'bridge',
  RUBBLE: 'rubble',
};

// Static floor, side walls and the three target pedestals every scene shares.
function buildArena(world, config) {
  const W = config.canvasWidth;
  const H = config.canvasHeight;
  const floorY = H - 40;
  const floor = new RigidBody({
    shape: 'box', x: W / 2, y: floorY + 20, width: W + 80, height: 40,
    isStatic: true, color: '#3d2f23', label: 'floor',
  });
  const leftWall = new RigidBody({
    shape: 'box', x: -30, y: H / 2, width: 60, height: H + 200,
    isStatic: true, color: '#2c2c34', label: 'wall',
  });
  const rightWall = new RigidBody({
    shape: 'box', x: W + 30, y: H / 2, width: 60, height: H + 200,
    isStatic: true, color: '#2c2c34', label: 'wall',
  });
  world.addBody(floor);
  world.addBody(leftWall);
  world.addBody(rightWall);
  return floorY;
}

function addPedestal(world, x, floorY) {
  const pedestal = new RigidBody({
    shape: 'box', x, y: floorY - 45, width: 90, height: 90,
    isStatic: true, color: '#7a6a8a', label: 'pedestal',
  });
  world.addBody(pedestal);
  return pedestal;
}

function addStarTarget(world, x, floorY) {
  const star = new RigidBody({
    shape: 'circle', x, y: floorY - 90 - 16, radius: 16,
    restitution: 0.4, friction: 0.3, color: '#ffd94d',
    label: 'star', isTarget: true,
  });
  world.addBody(star);
  return star;
}

// A plank pinned to another body at both ends, so towers hold together
// until a joint snaps under stress.
function pinPlank(world, config, plank, other, localPlank, localOther, breakImpulse = config.jointBreakImpulse) {
  const joint = new DistanceJoint(plank, localPlank, other, localOther, breakImpulse);
  world.addJoint(joint);
  return joint;
}

export class DemoScenes {
  constructor(world, config) {
    this.world = world;
    this.config = config;
    this.stars = [];
  }

  clear() {
    for (const body of [...this.world.bodies]) this.world.removeBody(body);
    this.world.joints = [];
    this.stars = [];
  }

  // The opening scene: a plank tower with jointed beams, crates at its base,
  // balls resting on top, and three star targets on pedestals to the right.
  buildTower() {
    this.clear();
    const { world, config } = this;
    const floorY = buildArena(world, config);
    const rand = makeSeededRandom(config.sceneSeed);
    // Three pedestals with a star each: the goal, always on the right.
    for (const x of [1010, 1110, 1210]) {
      addPedestal(world, x, floorY);
      this.stars.push(addStarTarget(world, x, floorY));
    }
    // A Jenga-style stack: wide planks resting face to face, so every contact
    // is a broad patch that holds the tower still on its own. Two crates and
    // a cap plank crown it; the planks are pinned at the corners, so the
    // tower holds together until a hit snaps a joint.
    const baseX = 420;
    const offsets = [0, 0, 0, 0];
    let prevPlank = null;
    for (let level = 0; level < 4; level++) {
      const plank = new RigidBody({
        shape: 'box', x: baseX + offsets[level], y: floorY - 7 - level * 14,
        width: 200, height: 14, restitution: 0.05, friction: 0.8,
        color: '#b07a3f', label: 'plank',
      });
      world.addBody(plank);
      if (prevPlank) {
        pinPlank(world, config, plank, prevPlank, { x: -75, y: 0 }, { x: -75, y: 0 });
        pinPlank(world, config, plank, prevPlank, { x: 75, y: 0 }, { x: 75, y: 0 });
      }
      prevPlank = plank;
    }
    // Two crates stand on the stack, a cap plank rests across them.
    const stackTop = floorY - 7 - 3 * 14 - 7; // top face of the highest plank
    const crates = [];
    for (const x of [baseX - 40, baseX + 40]) {
      const crate = new RigidBody({
        shape: 'box', x, y: stackTop - 23, width: 46, height: 46,
        restitution: 0.1, friction: 0.7, color: '#e8a04c', label: 'crate',
      });
      world.addBody(crate);
      crates.push(crate);
    }
    const cap = new RigidBody({
      shape: 'box', x: baseX, y: stackTop - 46 - 7, width: 200, height: 14,
      restitution: 0.05, friction: 0.8, color: '#b07a3f', label: 'plank',
    });
    world.addBody(cap);
    pinPlank(world, config, cap, crates[0], { x: -40, y: 0 }, { x: 0, y: -23 });
    pinPlank(world, config, cap, crates[1], { x: 40, y: 0 }, { x: 0, y: -23 });
    // Balls perched on the cap plank, resting, ready to roll off.
    const capTop = stackTop - 46 - 14;
    for (let i = 0; i < 3; i++) {
      const ball = new RigidBody({
        shape: 'circle', x: baseX - 50 + i * 50, y: capTop - 17,
        radius: 17, restitution: 0.55, friction: 0.4,
        color: ['#ff5d5d', '#5dff8f', '#4dc3ff'][i], label: 'ball',
      });
      world.addBody(ball);
    }
    // A lone wheel leaning against the tower's foot, resting on the floor.
    const wheel = new RigidBody({
      shape: 'circle', x: baseX - 170, y: floorY - 24, radius: 24,
      restitution: 0.35, friction: 0.9, color: '#3a3f4a', label: 'wheel',
    });
    world.addBody(wheel);
    return { name: SceneName.TOWER, hint: 'Drag parts, drop balls on the tower, knock the 3 stars off their pedestals!' };
  }

  // A crane arm holds a wrecking ball on a chain; the ball starts swinging
  // into the tower, so the scene is mid-collapse a few seconds after load.
  buildWrecking() {
    this.clear();
    const { world, config } = this;
    const floorY = buildArena(world, config);
    for (const x of [1010, 1110, 1210]) {
      addPedestal(world, x, floorY);
      this.stars.push(addStarTarget(world, x, floorY));
    }
    // Crane: a low static arm on the left; the mast holds it up.
    const crane = new RigidBody({
      shape: 'box', x: 350, y: 480, width: 320, height: 18,
      isStatic: true, color: '#4a4a55', label: 'crane',
    });
    world.addBody(crane);
    const mast = new RigidBody({
      shape: 'box', x: 200, y: 480, width: 22, height: 340,
      isStatic: true, color: '#4a4a55', label: 'crane',
    });
    world.addBody(mast);
    // The wrecking ball hangs from the arm's tip on a breakable chain joint
    // and starts swinging right, into the tower's crown.
    const ball = new RigidBody({
      shape: 'circle', x: 500, y: 620, radius: 38,
      restitution: 0.2, friction: 0.5, color: '#22242c', label: 'wrecker',
      vx: 550, vy: 0,
    });
    world.addBody(ball);
    const chain = new DistanceJoint(ball, { x: 0, y: -30 }, crane, { x: 150, y: 0 }, config.jointBreakImpulse * 4);
    world.addJoint(chain);
    // A smaller stacked tower for the ball to smash through: planks face to
    // face, two crates and a cap plank on top. Its pins are deliberately
    // weaker than the main tower's, so the ball can break them.
    const baseX = 640;
    const wreckPin = 250;
    let prevPlank = null;
    for (let level = 0; level < 4; level++) {
      const plank = new RigidBody({
        shape: 'box', x: baseX, y: floorY - 7 - level * 14, width: 170, height: 14,
        restitution: 0.05, friction: 0.8, color: '#b07a3f', label: 'plank',
      });
      world.addBody(plank);
      if (prevPlank) {
        pinPlank(world, config, plank, prevPlank, { x: -60, y: 0 }, { x: -60, y: 0 }, wreckPin);
        pinPlank(world, config, plank, prevPlank, { x: 60, y: 0 }, { x: 60, y: 0 }, wreckPin);
      }
      prevPlank = plank;
    }
    const wreckTop = floorY - 7 - 3 * 14 - 7;
    const wreckCrates = [];
    for (const x of [baseX - 40, baseX + 40]) {
      const crate = new RigidBody({
        shape: 'box', x, y: wreckTop - 23, width: 46, height: 46,
        restitution: 0.1, friction: 0.7, color: '#e8a04c', label: 'crate',
      });
      world.addBody(crate);
      wreckCrates.push(crate);
    }
    const wreckCap = new RigidBody({
      shape: 'box', x: baseX, y: wreckTop - 46 - 7, width: 170, height: 14,
      restitution: 0.05, friction: 0.8, color: '#b07a3f', label: 'plank',
    });
    world.addBody(wreckCap);
    pinPlank(world, config, wreckCap, wreckCrates[0], { x: -40, y: 0 }, { x: 0, y: -23 }, wreckPin);
    pinPlank(world, config, wreckCap, wreckCrates[1], { x: 40, y: 0 }, { x: 0, y: -23 }, wreckPin);
    return { name: SceneName.WRECKING, hint: 'The wrecking ball is swinging — grab it, or drop more balls on the tower!' };
  }

  // Two pillars hold a jointed plank bridge; a wheel starts rolling across
  // it, so the bridge sags and — if you add weight — snaps.
  buildBridge() {
    this.clear();
    const { world, config } = this;
    const floorY = buildArena(world, config);
    for (const x of [1010, 1110, 1210]) {
      addPedestal(world, x, floorY);
      this.stars.push(addStarTarget(world, x, floorY));
    }
    const pillarA = new RigidBody({
      shape: 'box', x: 330, y: floorY - 110, width: 70, height: 220,
      isStatic: true, color: '#7a6a8a', label: 'pedestal',
    });
    const pillarB = new RigidBody({
      shape: 'box', x: 730, y: floorY - 110, width: 70, height: 220,
      isStatic: true, color: '#7a6a8a', label: 'pedestal',
    });
    world.addBody(pillarA);
    world.addBody(pillarB);
    // Five planks chained end to end across the gap. Each plank is 76 wide
    // with its neighbours 80 apart, so the pins have a real 4 px rest length
    // (a zero-length pin has no direction and holds nothing), and the end
    // pins land almost on the pillar tops, so the chain is barely longer than
    // the span and sags only a little under a wheel.
    const bridgeY = floorY - 220;
    let prev = null;
    for (let i = 0; i < 5; i++) {
      const plank = new RigidBody({
        shape: 'box', x: 365 + i * 80, y: bridgeY, width: 76, height: 12,
        restitution: 0.05, friction: 0.8, color: '#b07a3f', label: 'plank',
      });
      world.addBody(plank);
      if (prev) {
        pinPlank(world, config, plank, prev, { x: -38, y: 0 }, { x: 38, y: 0 });
      } else {
        pinPlank(world, config, plank, pillarA, { x: -38, y: 0 }, { x: 0, y: -110 });
      }
      prev = plank;
    }
    pinPlank(world, config, prev, pillarB, { x: 38, y: 0 }, { x: 0, y: -110 });
    // A wheel with a running start rolls off the left pillar onto the bridge.
    const wheel = new RigidBody({
      shape: 'circle', x: 320, y: bridgeY - 24, radius: 24,
      restitution: 0.35, friction: 0.9, color: '#3a3f4a', label: 'wheel',
      vx: 400, angularVelocity: 8,
    });
    world.addBody(wheel);
    // A crate sitting on the last plank, waiting at the far end of the bridge.
    const crate = new RigidBody({
      shape: 'box', x: 685, y: bridgeY - 6 - 23, width: 46, height: 46,
      restitution: 0.1, friction: 0.7, color: '#e8a04c', label: 'crate',
    });
    world.addBody(crate);
    return { name: SceneName.BRIDGE, hint: 'A wheel is crossing the bridge — add weight to snap it, or catch the wheel!' };
  }

  // The aftermath scene: the tower already knocked flat, rubble scattered,
  // one star down and the score already on the board — the visible result.
  buildRubble() {
    const info = this.buildTower();
    const { world } = this;
    // Lay every tower part out in a low jumble on the floor, each spot clear
    // of the others so nothing is ejected on the first step.
    const spots = [
      [300, 673, 0.1], [520, 673, -0.08], [740, 673, 0.12], [410, 652, 0.05],
      [880, 657, 0.25], [935, 657, -0.2], [630, 652, -0.06],
      [180, 663, 0], [880, 617, 0], [630, 628, 0], [120, 656, 0],
    ];
    const parts = world.bodies.filter(
      (b) => b.label === 'plank' || b.label === 'crate' || b.label === 'ball' || b.label === 'wheel',
    );
    parts.forEach((body, i) => {
      const spot = spots[i % spots.length];
      body.x = spot[0];
      body.y = spot[1];
      body.angle = spot[2];
      body.vx = 0;
      body.vy = 0;
      body.angularVelocity = 0;
    });
    world.joints = [];
    // One star already knocked off its pedestal, lying on the floor.
    if (this.stars[0]) {
      this.stars[0].x = 980;
      this.stars[0].y = this.config.canvasHeight - 40 - 16;
      this.stars[0].knockedOff = true;
    }
    return { name: SceneName.RUBBLE, hint: 'The tower came down! One star knocked off — two more to go.', starsKnocked: 1 };
  }

  // Check every star: one that moved far from its pedestal is knocked off.
  checkStars(onKnocked) {
    for (const star of this.stars) {
      if (star.knockedOff) continue;
      const moved = Math.hypot(star.x - star.homeX, star.y - star.homeY);
      if (moved > 70 || star.y > this.config.canvasHeight - 60) {
        star.knockedOff = true;
        onKnocked(star);
      }
    }
  }
}
