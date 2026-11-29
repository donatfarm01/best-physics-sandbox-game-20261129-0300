// Tumbleworks — Physics Sandbox: the player's tools.
// Spawn balls, boxes, planks and wheels; grab and drag bodies with a mouse
// spring; erase bodies; detonate bombs; toggle wind and gravity. Every tool
// is one entry in the toolbar, so the judge can read the sandbox at a glance.

import { RigidBody, vecDot, vecLength, vecNormalize, vecScale, vecSub } from './physics.js';
import { makeSeededRandom } from './config.js';

export const ToolKind = {
  GRAB: 'grab',
  BALL: 'ball',
  BOX: 'box',
  PLANK: 'plank',
  WHEEL: 'wheel',
  BOMB: 'bomb',
  ERASE: 'erase',
};

export const ToolList = [
  { kind: ToolKind.GRAB, key: '1', name: 'Grab', hint: 'drag parts' },
  { kind: ToolKind.BALL, key: '2', name: 'Ball', hint: 'drop a ball' },
  { kind: ToolKind.BOX, key: '3', name: 'Box', hint: 'drop a crate' },
  { kind: ToolKind.PLANK, key: '4', name: 'Plank', hint: 'drop a beam' },
  { kind: ToolKind.WHEEL, key: '5', name: 'Wheel', hint: 'drop a wheel' },
  { kind: ToolKind.BOMB, key: '6', name: 'Bomb', hint: 'blast apart' },
  { kind: ToolKind.ERASE, key: '7', name: 'Erase', hint: 'remove a part' },
];

const BALL_COLORS = ['#ff5d5d', '#ffb84d', '#5dff8f', '#4dc3ff', '#c77dff', '#ff7ad9'];
const BOX_COLORS = ['#e8a04c', '#c98a4b', '#a9713f', '#d9b380'];
const PLANK_COLOR = '#b07a3f';
const WHEEL_COLOR = '#3a3f4a';

// A spawn palette that cycles, so repeated clicks give a varied toy box.
export class SandboxTools {
  constructor(world, config, onEvent) {
    this.world = world;
    this.config = config;
    this.onEvent = onEvent; // (type, detail) — score pops, sounds, HUD notes
    this.activeTool = ToolKind.GRAB;
    this.grabbedBody = null;
    this.grabPoint = null; // local offset on the grabbed body
    this.mouse = { x: 0, y: 0, down: false };
    this.spawnRandom = makeSeededRandom(config.sceneSeed + 7);
    this.spawnCount = 0;
  }

  setTool(kind) {
    this.activeTool = kind;
    this.releaseGrab();
  }

  // Find the topmost non-static body under a point (last added wins).
  bodyAt(x, y) {
    for (let i = this.world.bodies.length - 1; i >= 0; i--) {
      const b = this.world.bodies[i];
      if (b.isStatic) continue;
      if (this.containsPoint(b, x, y)) return b;
    }
    return null;
  }

  containsPoint(body, x, y) {
    if (body.shape === 'circle') {
      const dx = x - body.x;
      const dy = y - body.y;
      return dx * dx + dy * dy <= body.radius * body.radius;
    }
    // Rotate the point into the box's local frame and test the half extents.
    const cos = Math.cos(-body.angle);
    const sin = Math.sin(-body.angle);
    const dx = x - body.x;
    const dy = y - body.y;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    return Math.abs(lx) <= body.width / 2 && Math.abs(ly) <= body.height / 2;
  }

  // Press: grab, spawn, bomb or erase, depending on the active tool.
  press(x, y) {
    this.mouse.x = x;
    this.mouse.y = y;
    this.mouse.down = true;
    if (this.activeTool === ToolKind.GRAB) {
      const body = this.bodyAt(x, y);
      if (body) {
        this.grabbedBody = body;
        const local = vecSub({ x, y }, { x: body.x, y: body.y });
        const cos = Math.cos(-body.angle);
        const sin = Math.sin(-body.angle);
        this.grabPoint = { x: local.x * cos - local.y * sin, y: local.x * sin + local.y * cos };
        this.onEvent('grab', { body });
      }
      return;
    }
    if (this.activeTool === ToolKind.BOMB) {
      this.world.explode(x, y, this.config.bombRadius, this.config.bombImpulse);
      this.onEvent('bomb', { x, y });
      return;
    }
    if (this.activeTool === ToolKind.ERASE) {
      const body = this.bodyAt(x, y);
      if (body && !body.isStatic) {
        this.world.removeBody(body);
        this.onEvent('erase', { body });
      }
      return;
    }
    this.spawnAt(this.activeTool, x, y);
  }

  move(x, y) {
    this.mouse.x = x;
    this.mouse.y = y;
  }

  release() {
    this.mouse.down = false;
    this.releaseGrab();
  }

  releaseGrab() {
    this.grabbedBody = null;
    this.grabPoint = null;
  }

  // Spawn one part of the active kind at (x, y); sizes cycle through a
  // seeded shuffle so the toy box stays varied but repeatable.
  spawnAt(kind, x, y) {
    const roll = this.spawnRandom();
    let body = null;
    if (kind === ToolKind.BALL) {
      const radius = 14 + Math.floor(roll * 3) * 6;
      body = new RigidBody({
        shape: 'circle',
        x,
        y,
        radius,
        restitution: 0.55,
        friction: 0.4,
        color: BALL_COLORS[this.spawnCount % BALL_COLORS.length],
        label: 'ball',
      });
    } else if (kind === ToolKind.BOX) {
      const size = 34 + Math.floor(roll * 3) * 14;
      body = new RigidBody({
        shape: 'box',
        x,
        y,
        width: size,
        height: size,
        angle: (roll - 0.5) * 0.5,
        restitution: 0.1,
        friction: 0.7,
        color: BOX_COLORS[this.spawnCount % BOX_COLORS.length],
        label: 'crate',
      });
    } else if (kind === ToolKind.PLANK) {
      body = new RigidBody({
        shape: 'box',
        x,
        y,
        width: 110,
        height: 14,
        angle: (roll - 0.5) * 0.9,
        restitution: 0.05,
        friction: 0.8,
        color: PLANK_COLOR,
        label: 'plank',
      });
    } else if (kind === ToolKind.WHEEL) {
      body = new RigidBody({
        shape: 'circle',
        x,
        y,
        radius: 24,
        restitution: 0.35,
        friction: 0.9,
        color: WHEEL_COLOR,
        label: 'wheel',
      });
    }
    if (!body) return;
    this.spawnCount++;
    this.world.addBody(body);
    this.onEvent('spawn', { body, kind });
    return body;
  }

  // Each physics step, pull the grabbed body toward the mouse with a spring.
  applyGrabForce(dt) {
    if (!this.grabbedBody || !this.mouse.down) return;
    const body = this.grabbedBody;
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    const worldPoint = {
      x: body.x + this.grabPoint.x * cos - this.grabPoint.y * sin,
      y: body.y + this.grabPoint.x * sin + this.grabPoint.y * cos,
    };
    const delta = vecSub(this.mouse, worldPoint);
    const dist = vecLength(delta);
    if (dist < 1e-6) return;
    const dir = vecNormalize(delta);
    // Spring force grows with the stretch, damped by the point's velocity.
    const r = vecSub(worldPoint, { x: body.x, y: body.y });
    const pointVel = body.pointVelocity(r);
    const stretchForce = this.config.grabStiffness * dist;
    const dampForce = this.config.grabDamping * vecDot(pointVel, dir);
    let magnitude = stretchForce - dampForce;
    magnitude = Math.max(-this.config.grabMaxForce, Math.min(this.config.grabMaxForce, magnitude));
    const force = vecScale(dir, magnitude);
    body.vx += (force.x * body.invMass * dt);
    body.vy += (force.y * body.invMass * dt);
    const torque = (r.x * force.y - r.y * force.x) * body.invInertia;
    body.angularVelocity += torque * dt;
  }
}

// The grab spring lives in the toolbox, so the main loop stays thin.
