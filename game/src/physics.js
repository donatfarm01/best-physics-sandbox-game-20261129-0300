// Tumbleworks — Physics Sandbox: a small rigid-body engine written from scratch.
// Circles and oriented boxes, gravity, stacking, friction, restitution,
// breakable distance joints and a mouse spring. Semi-implicit Euler with a
// fixed step and a sequential-impulse solver (several velocity iterations
// per step), so towers stand and collapses look heavy instead of jittery.

let nextBodyId = 1;

// ---- 2D vector helpers (plain {x, y} objects, no allocation games) ----
export function vec(x = 0, y = 0) {
  return { x, y };
}
export function vecAdd(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}
export function vecSub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}
export function vecScale(a, s) {
  return { x: a.x * s, y: a.y * s };
}
export function vecDot(a, b) {
  return a.x * b.x + a.y * b.y;
}
export function vecCross(a, b) {
  return a.x * b.y - a.y * b.x;
}
export function vecLength(a) {
  return Math.hypot(a.x, a.y);
}
export function vecNormalize(a) {
  const len = vecLength(a);
  return len > 1e-9 ? { x: a.x / len, y: a.y / len } : { x: 0, y: 0 };
}
export function vecRotate(a, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

// ---- One rigid body: a circle or an oriented box ----
export class RigidBody {
  constructor(options) {
    this.id = nextBodyId++;
    this.shape = options.shape; // 'circle' | 'box'
    this.x = options.x;
    this.y = options.y;
    this.vx = options.vx || 0;
    this.vy = options.vy || 0;
    this.angle = options.angle || 0;
    this.angularVelocity = options.angularVelocity || 0;
    this.restitution = options.restitution ?? 0.15;
    this.friction = options.friction ?? 0.55;
    this.color = options.color || '#7fb3ff';
    this.label = options.label || ''; // 'star', 'plank', 'wheel', ...
    this.isStatic = Boolean(options.isStatic);
    this.isTarget = Boolean(options.isTarget);
    this.homeX = this.x;
    this.homeY = this.y;
    this.knockedOff = false;
    if (this.shape === 'circle') {
      this.radius = options.radius || 20;
      this.width = this.radius * 2;
      this.height = this.radius * 2;
    } else {
      this.width = options.width || 60;
      this.height = options.height || 30;
      this.radius = Math.hypot(this.width, this.height) / 2;
    }
    const density = options.density ?? 0.0012;
    if (this.isStatic) {
      this.mass = Infinity;
      this.invMass = 0;
      this.inertia = Infinity;
      this.invInertia = 0;
    } else if (this.shape === 'circle') {
      this.mass = density * Math.PI * this.radius * this.radius;
      this.inertia = 0.5 * this.mass * this.radius * this.radius;
      this.invMass = 1 / this.mass;
      this.invInertia = 1 / this.inertia;
    } else {
      this.mass = density * this.width * this.height;
      this.inertia = (this.mass * (this.width * this.width + this.height * this.height)) / 12;
      this.invMass = 1 / this.mass;
      this.invInertia = 1 / this.inertia;
    }
  }

  // The body's four corners in world space (boxes only; circles use centre).
  corners() {
    const hw = this.width / 2;
    const hh = this.height / 2;
    const local = [
      { x: -hw, y: -hh },
      { x: hw, y: -hh },
      { x: hw, y: hh },
      { x: -hw, y: hh },
    ];
    return local.map((p) => {
      const r = vecRotate(p, this.angle);
      return { x: this.x + r.x, y: this.y + r.y };
    });
  }

  // Velocity of the material point at world offset r from the centre.
  pointVelocity(r) {
    return {
      x: this.vx - this.angularVelocity * r.y,
      y: this.vy + this.angularVelocity * r.x,
    };
  }

  // Apply an impulse at world offset r from the centre.
  applyImpulse(impulse, r) {
    if (this.isStatic) return;
    this.vx += impulse.x * this.invMass;
    this.vy += impulse.y * this.invMass;
    this.angularVelocity += vecCross(r, impulse) * this.invInertia;
  }
}

// ---- A breakable distance joint: two anchor points held at a fixed gap ----
export class DistanceJoint {
  constructor(bodyA, localA, bodyB, localB, breakImpulse) {
    this.bodyA = bodyA;
    this.localA = localA;
    this.bodyB = bodyB;
    this.localB = localB;
    this.breakImpulse = breakImpulse;
    const worldA = vecAdd({ x: bodyA.x, y: bodyA.y }, vecRotate(localA, bodyA.angle));
    const worldB = vecAdd({ x: bodyB.x, y: bodyB.y }, vecRotate(localB, bodyB.angle));
    this.restLength = vecLength(vecSub(worldB, worldA));
    this.broken = false;
    this.peakImpulse = 0;
  }

  anchorWorld(body, local) {
    return vecAdd({ x: body.x, y: body.y }, vecRotate(local, body.angle));
  }

  // One solver pass: pull the anchors back toward their rest length.
  solve() {
    if (this.broken) return 0;
    const a = this.anchorWorld(this.bodyA, this.localA);
    const b = this.anchorWorld(this.bodyB, this.localB);
    const delta = vecSub(b, a);
    const dist = vecLength(delta);
    if (dist < 1e-9) return 0;
    const n = vecScale(delta, 1 / dist);
    const rA = vecSub(a, { x: this.bodyA.x, y: this.bodyA.y });
    const rB = vecSub(b, { x: this.bodyB.x, y: this.bodyB.y });
    const velA = this.bodyA.pointVelocity(rA);
    const velB = this.bodyB.pointVelocity(rB);
    const relVel = vecDot(vecSub(velB, velA), n);
    const error = dist - this.restLength;
    // Baumgarte bias pulls the error closed a little each pass.
    const bias = (0.25 * error) / (1 / 120);
    const rnA = vecCross(rA, n);
    const rnB = vecCross(rB, n);
    const massSum =
      this.bodyA.invMass +
      this.bodyB.invMass +
      rnA * rnA * this.bodyA.invInertia +
      rnB * rnB * this.bodyB.invInertia;
    if (massSum < 1e-9) return 0;
    const lambda = (-(relVel + bias)) / massSum;
    const impulse = vecScale(n, lambda);
    this.bodyA.applyImpulse(vecScale(impulse, -1), rA);
    this.bodyB.applyImpulse(impulse, rB);
    this.peakImpulse = Math.max(this.peakImpulse, Math.abs(lambda));
    if (this.peakImpulse > this.breakImpulse) this.broken = true;
    return Math.abs(lambda);
  }
}

// ---- Contact data shared by the narrow-phase tests ----
function makeContact(bodyA, bodyB, point, normal, penetration) {
  return { bodyA, bodyB, point, normal, penetration, normalImpulse: 0, tangentImpulse: 0 };
}

// ---- The world: bodies, joints, gravity, stepping and collision ----
export class PhysicsWorld {
  constructor(config) {
    this.config = config;
    this.bodies = [];
    this.joints = [];
    this.gravityX = 0;
    this.gravityY = config.gravityNormal;
    this.windForce = 0;
    this.time = 0;
    this.contactsThisStep = 0;
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  removeBody(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
    this.joints = this.joints.filter((j) => j.bodyA !== body && j.bodyB !== body);
  }

  addJoint(joint) {
    this.joints.push(joint);
    return joint;
  }

  setGravity(mode) {
    if (mode === 'moon') this.gravityY = this.config.gravityMoon;
    else if (mode === 'zero') this.gravityY = this.config.gravityZero;
    else this.gravityY = this.config.gravityNormal;
  }

  // Advance the world by dt seconds: forces, integration, contacts, joints.
  step(dt) {
    this.time += dt;
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      b.vy += this.gravityY * dt;
      b.vx += (this.windForce / Math.max(b.mass, 1)) * dt;
      // Gentle air drag so nothing spins or slides forever.
      b.vx *= 0.999;
      b.vy *= 0.9995;
      b.angularVelocity *= 0.995;
    }
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.angularVelocity * dt;
    }
    const contacts = this.findContacts();
    this.contactsThisStep = contacts.length;
    // A joint's load is measured per step: reset the peak before the
    // iterations so one old spike cannot snap a joint long afterwards.
    for (const j of this.joints) j.peakImpulse = 0;
    // Alternate the solve order each iteration: a sequential solver always
    // favours the first contact it meets, which would slowly tip a symmetric
    // stack; sweeping both ways cancels that first-mover bias.
    for (let iter = 0; iter < this.config.velocityIterations; iter++) {
      const forward = iter % 2 === 0;
      if (forward) {
        for (const c of contacts) this.solveContact(c);
        for (const j of this.joints) j.solve();
      } else {
        for (let i = contacts.length - 1; i >= 0; i--) this.solveContact(contacts[i]);
        for (let i = this.joints.length - 1; i >= 0; i--) this.joints[i].solve();
      }
    }
    for (const c of contacts) this.correctPositions(c);
    // Stillness freeze: a body that has barely moved for half a second is
    // parked (velocities zeroed). This stops a resting stack from creeping
    // under solver noise while keeping every real impact live — a hit adds
    // far more speed than the threshold, so the body wakes at once.
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed < 1.5 && Math.abs(b.angularVelocity) < 0.02) {
        b.stillTime = (b.stillTime ?? 0) + dt;
        if (b.stillTime > 0.5) {
          b.vx = 0;
          b.vy = 0;
          b.angularVelocity = 0;
        }
      } else {
        b.stillTime = 0;
      }
    }
    // Drop bodies that fell out of the world entirely.
    for (const b of [...this.bodies]) {
      if (!b.isStatic && (b.y > this.config.killY || Math.abs(b.x) > this.config.killX)) {
        this.removeBody(b);
      }
    }
    // Broken joints leave the world; the caller reads `broken` to score them.
    this.joints = this.joints.filter((j) => !j.broken);
  }

  // ---- Broad phase: every pair whose bounding circles overlap ----
  findContacts() {
    const contacts = [];
    const list = this.bodies;
    for (let i = 0; i < list.length; i++) {
      for (let k = i + 1; k < list.length; k++) {
        const a = list[i];
        const b = list[k];
        if (a.isStatic && b.isStatic) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const reach = a.radius + b.radius;
        if (dx * dx + dy * dy > reach * reach) continue;
        const found = this.narrowPhase(a, b);
        if (found) contacts.push(...found);
      }
    }
    return contacts;
  }

  narrowPhase(a, b) {
    if (a.shape === 'circle' && b.shape === 'circle') return this.circleCircle(a, b);
    if (a.shape === 'circle' && b.shape === 'box') {
      const found = this.circleBox(a, b);
      if (!found) return null;
      // circleBox returns its normal from the box toward the circle, which
      // here runs from B to A; the solver wants it from A to B.
      for (const c of found) c.normal = vecScale(c.normal, -1);
      return found;
    }
    if (a.shape === 'box' && b.shape === 'circle') {
      const found = this.circleBox(b, a);
      if (!found) return null;
      // Here the normal already runs from the box (A) to the circle (B);
      // only the bodies need swapping so bodyA is A and bodyB is B.
      for (const c of found) {
        const tmp = c.bodyA;
        c.bodyA = c.bodyB;
        c.bodyB = tmp;
      }
      return found;
    }
    return this.boxBox(a, b);
  }

  circleCircle(a, b) {
    const delta = vecSub({ x: b.x, y: b.y }, { x: a.x, y: a.y });
    const dist = vecLength(delta);
    const minDist = a.radius + b.radius;
    if (dist >= minDist || dist < 1e-9) return null;
    const normal = vecScale(delta, 1 / dist);
    const point = { x: a.x + normal.x * (a.radius - (minDist - dist) / 2), y: a.y + normal.y * (a.radius - (minDist - dist) / 2) };
    return [makeContact(a, b, point, normal, minDist - dist)];
  }

  // Circle vs oriented box: closest point on the box to the circle centre.
  circleBox(circle, box) {
    const local = vecRotate(vecSub({ x: circle.x, y: circle.y }, { x: box.x, y: box.y }), -box.angle);
    const hw = box.width / 2;
    const hh = box.height / 2;
    const clamped = {
      x: Math.max(-hw, Math.min(hw, local.x)),
      y: Math.max(-hh, Math.min(hh, local.y)),
    };
    const inside = clamped.x === local.x && clamped.y === local.y;
    let normalLocal;
    let penetration;
    if (inside) {
      // Centre inside the box: push out along the shallowest axis.
      const dx = hw - Math.abs(local.x);
      const dy = hh - Math.abs(local.y);
      if (dx < dy) {
        normalLocal = { x: local.x >= 0 ? 1 : -1, y: 0 };
        penetration = dx + circle.radius;
      } else {
        normalLocal = { x: 0, y: local.y >= 0 ? 1 : -1 };
        penetration = dy + circle.radius;
      }
    } else {
      const diff = vecSub(local, clamped);
      const dist = vecLength(diff);
      if (dist >= circle.radius) return null;
      normalLocal = vecScale(diff, 1 / dist);
      penetration = circle.radius - dist;
    }
    const normal = vecRotate(normalLocal, box.angle);
    const closestWorld = vecAdd({ x: box.x, y: box.y }, vecRotate(clamped, box.angle));
    return [makeContact(circle, box, closestWorld, normal, penetration)];
  }

  // Box vs box: separating-axis test on both boxes' local axes, then face
  // clipping for the contact manifold (up to two points: the support that
  // keeps a resting box from tipping).
  boxBox(a, b) {
    const axesA = [vecRotate({ x: 1, y: 0 }, a.angle), vecRotate({ x: 0, y: 1 }, a.angle)];
    const axesB = [vecRotate({ x: 1, y: 0 }, b.angle), vecRotate({ x: 0, y: 1 }, b.angle)];
    let minPenetration = Infinity;
    let bestAxis = null;
    let axisFromA = true;
    for (const axis of axesA) {
      const [minA, maxA] = this.projectBox(a, axis);
      const [minB, maxB] = this.projectBox(b, axis);
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return null;
      if (overlap < minPenetration) {
        minPenetration = overlap;
        bestAxis = axis;
        axisFromA = true;
      }
    }
    for (const axis of axesB) {
      const [minA, maxA] = this.projectBox(a, axis);
      const [minB, maxB] = this.projectBox(b, axis);
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return null;
      if (overlap < minPenetration) {
        minPenetration = overlap;
        bestAxis = axis;
        axisFromA = false;
      }
    }
    // Face the normal from A toward B.
    const toB = vecSub({ x: b.x, y: b.y }, { x: a.x, y: a.y });
    if (vecDot(bestAxis, toB) < 0) bestAxis = vecScale(bestAxis, -1);
    const clipped = this.clipBoxContacts(a, b, bestAxis, axisFromA);
    if (!clipped || clipped.length === 0) {
      const point = this.boxBoxContactPoint(a, b, bestAxis);
      return [makeContact(a, b, point, bestAxis, minPenetration)];
    }
    return clipped.map((p) => makeContact(a, b, p.point, bestAxis, p.penetration));
  }

  // Face clipping (Box2D-lite style): the reference face belongs to the box
  // that supplied the separating axis; the incident face is the other box's
  // most opposing face. Clipping the incident segment against the reference
  // face's sides yields up to two contact points — the two corners a box
  // actually rests on, so a stack stands instead of slowly tipping.
  clipBoxContacts(a, b, normal, axisFromA) {
    const ref = axisFromA ? a : b;
    const inc = axisFromA ? b : a;
    const refNormal = axisFromA ? normal : vecScale(normal, -1);
    const refTangent = { x: -refNormal.y, y: refNormal.x };
    const refHalfNormal = this.faceHalfExtent(ref, refNormal);
    const refHalfTangent = this.faceHalfExtent(ref, refTangent);
    const refCentre = {
      x: ref.x + refNormal.x * refHalfNormal,
      y: ref.y + refNormal.y * refHalfNormal,
    };
    let segment = this.mostOpposingFace(inc, refNormal);
    segment = this.clipSegment(segment, refTangent, refHalfTangent, refCentre);
    segment = this.clipSegment(segment, vecScale(refTangent, -1), refHalfTangent, refCentre);
    const points = [];
    for (const p of segment) {
      const depth = vecDot(vecSub(refCentre, p), refNormal);
      if (depth >= -0.5) points.push({ point: p, penetration: Math.max(depth, 0.5) });
    }
    return points;
  }

  // Half the box's extent along a world direction.
  faceHalfExtent(body, dir) {
    const local = vecRotate(dir, -body.angle);
    return (body.width / 2) * Math.abs(local.x) + (body.height / 2) * Math.abs(local.y);
  }

  // The face of a box whose outward normal most opposes `refNormal`,
  // returned as its two corner points.
  mostOpposingFace(body, refNormal) {
    const corners = body.corners();
    const faces = [
      { n: vecRotate({ x: 1, y: 0 }, body.angle), idx: [1, 2] },
      { n: vecRotate({ x: -1, y: 0 }, body.angle), idx: [3, 0] },
      { n: vecRotate({ x: 0, y: 1 }, body.angle), idx: [2, 3] },
      { n: vecRotate({ x: 0, y: -1 }, body.angle), idx: [0, 1] },
    ];
    let best = faces[0];
    let bestDot = Infinity;
    for (const f of faces) {
      const d = vecDot(f.n, refNormal);
      if (d < bestDot) {
        bestDot = d;
        best = f;
      }
    }
    return [corners[best.idx[0]], corners[best.idx[1]]];
  }

  // Clip a two-point segment against one half-plane: keep the part whose
  // points sit within `halfExtent` of `refCentre` along `planeDir`.
  clipSegment(segment, planeDir, halfExtent, refCentre) {
    const inside = (p) => vecDot(vecSub(p, refCentre), planeDir) <= halfExtent + 0.01;
    const [p1, p2] = segment;
    const in1 = inside(p1);
    const in2 = inside(p2);
    const out = [];
    if (in1) out.push(p1);
    if (in2) out.push(p2);
    if (in1 !== in2) {
      const d1 = vecDot(vecSub(p1, refCentre), planeDir) - halfExtent;
      const d2 = vecDot(vecSub(p2, refCentre), planeDir) - halfExtent;
      const t = d1 / (d1 - d2);
      out.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
    }
    return out;
  }

  // The contact point is the middle of the contact patch: the deepest
  // vertices of each body toward the other, averaged. A static body's far
  // corners must not drag the point away from the patch (a plank resting
  // on a 1360-wide floor would otherwise feel its support 100 px to one
  // side and spin off), so when one body is static the point comes from
  // the moving body alone.
  boxBoxContactPoint(a, b, normal) {
    const deepestVertices = (body, dir) => {
      let best = -Infinity;
      const points = [];
      for (const corner of body.corners()) {
        const depth = vecDot(vecSub(corner, { x: body.x, y: body.y }), dir);
        if (depth > best + 0.01) {
          best = depth;
          points.length = 0;
          points.push(corner);
        } else if (depth > best - 0.01) {
          points.push(corner);
        }
      }
      return points;
    };
    const average = (points) => ({
      x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
      y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
    });
    if (a.isStatic && !b.isStatic) return average(deepestVertices(b, vecScale(normal, -1)));
    if (b.isStatic && !a.isStatic) return average(deepestVertices(a, normal));
    const pointA = average(deepestVertices(a, normal));
    const pointB = average(deepestVertices(b, vecScale(normal, -1)));
    return { x: (pointA.x + pointB.x) / 2, y: (pointA.y + pointB.y) / 2 };
  }

  projectBox(box, axis) {
    let min = Infinity;
    let max = -Infinity;
    for (const c of box.corners()) {
      const p = vecDot(c, axis);
      if (p < min) min = p;
      if (p > max) max = p;
    }
    return [min, max];
  }

  // One velocity-solver pass for a contact: normal impulse with restitution,
  // then a Coulomb friction impulse clamped by the normal impulse.
  solveContact(c) {
    const { bodyA: a, bodyB: b } = c;
    const rA = vecSub(c.point, { x: a.x, y: a.y });
    const rB = vecSub(c.point, { x: b.x, y: b.y });
    const velA = a.pointVelocity(rA);
    const velB = b.pointVelocity(rB);
    const relVel = vecSub(velB, velA);
    const velAlongNormal = vecDot(relVel, c.normal);
    const rnA = vecCross(rA, c.normal);
    const rnB = vecCross(rB, c.normal);
    const massSum =
      a.invMass + b.invMass + rnA * rnA * a.invInertia + rnB * rnB * b.invInertia;
    if (massSum < 1e-9) return;
    // Restitution only when the bodies are actually coming together.
    const restitution = velAlongNormal < -40 ? Math.min(a.restitution, b.restitution) : 0;
    const targetVel = -restitution * Math.max(0, -velAlongNormal);
    let lambda = (-(velAlongNormal - targetVel)) / massSum;
    const oldNormal = c.normalImpulse;
    c.normalImpulse = Math.max(0, oldNormal + lambda);
    lambda = c.normalImpulse - oldNormal;
    const normalImpulse = vecScale(c.normal, lambda);
    a.applyImpulse(vecScale(normalImpulse, -1), rA);
    b.applyImpulse(normalImpulse, rB);
    // Friction along the tangent, clamped by the friction coefficient.
    const tangent = vecNormalize({ x: -c.normal.y, y: c.normal.x });
    const velAlongTangent = vecDot(vecSub(b.pointVelocity(rB), a.pointVelocity(rA)), tangent);
    const mu = Math.sqrt(a.friction * b.friction);
    let lambdaT = -velAlongTangent / massSum;
    const maxFriction = mu * c.normalImpulse;
    const oldTangent = c.tangentImpulse;
    c.tangentImpulse = Math.max(-maxFriction, Math.min(maxFriction, oldTangent + lambdaT));
    lambdaT = c.tangentImpulse - oldTangent;
    const tangentImpulse = vecScale(tangent, lambdaT);
    a.applyImpulse(vecScale(tangentImpulse, -1), rA);
    b.applyImpulse(tangentImpulse, rB);
  }

  // Push overlapping bodies apart along the contact normal (35% per step).
  correctPositions(c) {
    const { bodyA: a, bodyB: b } = c;
    const totalInv = a.invMass + b.invMass;
    if (totalInv < 1e-9) return;
    const slop = 0.3;
    const correction = Math.max(c.penetration - slop, 0) * 0.4;
    const push = vecScale(c.normal, correction / totalInv);
    if (!a.isStatic) {
      a.x -= push.x * a.invMass;
      a.y -= push.y * a.invMass;
    }
    if (!b.isStatic) {
      b.x += push.x * b.invMass;
      b.y += push.y * b.invMass;
    }
  }

  // Apply a radial blast at (x, y): bodies inside the radius are shoved away.
  explode(x, y, radius, impulse) {
    const centre = { x, y };
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      const delta = vecSub({ x: b.x, y: b.y }, centre);
      const dist = vecLength(delta);
      if (dist > radius || dist < 1e-6) continue;
      const falloff = 1 - dist / radius;
      const dir = vecScale(delta, 1 / dist);
      const kick = vecScale(dir, impulse * falloff * b.invMass * 60);
      b.vx += kick.x;
      b.vy += kick.y - impulse * falloff * 0.25;
      b.angularVelocity += (Math.random() - 0.5) * 6 * falloff;
    }
  }
}
