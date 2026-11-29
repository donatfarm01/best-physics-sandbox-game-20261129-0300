// Tumbleworks — Physics Sandbox: canvas drawing.
// Sky, ground, bodies, joints, particles, star targets, the grab spring and
// floating score popups. Everything is flat vector art drawn in code — no
// image assets, so the game loads with zero network requests.

export class CanvasRenderer {
  constructor(canvas, config) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.config = config;
  }

  draw(world, view) {
    const ctx = this.ctx;
    const W = this.config.canvasWidth;
    const H = this.config.canvasHeight;
    this.drawSky(ctx, W, H, view);
    this.drawGround(ctx, W, H);
    this.drawJoints(ctx, world);
    for (const body of world.bodies) this.drawBody(ctx, body, view);
    this.drawParticles(ctx, view.particles);
    this.drawGrabSpring(ctx, view);
    this.drawPopups(ctx, view.popups);
    this.drawWind(ctx, W, H, view);
  }

  drawSky(ctx, W, H, view) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1c2b4a');
    sky.addColorStop(0.55, '#2c4a6e');
    sky.addColorStop(1, '#4a6b8a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // A low sun and a few drifting clouds for depth.
    ctx.fillStyle = 'rgba(255, 214, 130, 0.9)';
    ctx.beginPath();
    ctx.arc(1120, 90, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    for (let i = 0; i < 4; i++) {
      const cx = ((view.time * 6 + i * 340) % (W + 260)) - 130;
      const cy = 70 + i * 46;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 70, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawGround(ctx, W, H) {
    const floorY = H - 40;
    ctx.fillStyle = '#3d2f23';
    ctx.fillRect(0, floorY, W, 40);
    ctx.fillStyle = '#5d8a4a';
    ctx.fillRect(0, floorY, W, 8);
    // Grass tufts and pebbles break up the floor line.
    ctx.fillStyle = '#6fa055';
    for (let x = 24; x < W; x += 90) {
      ctx.fillRect(x, floorY - 6, 4, 6);
      ctx.fillRect(x + 8, floorY - 4, 3, 4);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, floorY + 30, W, 10);
  }

  drawJoints(ctx, world) {
    ctx.strokeStyle = '#2b2b2b';
    ctx.lineWidth = 3;
    for (const joint of world.joints) {
      const a = joint.anchorWorld(joint.bodyA, joint.localA);
      const b = joint.anchorWorld(joint.bodyB, joint.localB);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      // Bolt heads at each anchor so the structure reads as built, not glued.
      for (const p of [a, b]) {
        ctx.fillStyle = '#222';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ddd';
        ctx.beginPath();
        ctx.arc(p.x - 1, p.y - 1, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawBody(ctx, body, view) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    if (body.shape === 'circle') {
      this.drawCircleBody(ctx, body);
    } else {
      this.drawBoxBody(ctx, body);
    }
    ctx.restore();
    if (body.isTarget && !body.knockedOff) this.drawStarMarker(ctx, body, view);
  }

  drawCircleBody(ctx, body) {
    ctx.fillStyle = body.color;
    ctx.beginPath();
    ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();
    if (body.label === 'wheel') {
      // Spokes and a hub so wheels read as wheels while they roll.
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (body.radius - 3), Math.sin(a) * (body.radius - 3));
        ctx.stroke();
      }
      ctx.fillStyle = '#d8d8d8';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.label === 'star') {
      this.drawStarShape(ctx, 0, 0, body.radius * 0.95, '#ffd94d', '#c78d12');
    } else if (body.label === 'wrecker') {
      // Iron sheen: a bright arc on the upper-left so the wrecking ball
      // reads as metal, not just a dark circle.
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, body.radius - 6, Math.PI * 0.9, Math.PI * 1.6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(-body.radius * 0.4, -body.radius * 0.4, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // A highlight dot marks the spin of plain balls.
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(body.radius * 0.45, -body.radius * 0.45, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBoxBody(ctx, body) {
    const hw = body.width / 2;
    const hh = body.height / 2;
    ctx.fillStyle = body.color;
    ctx.fillRect(-hw, -hh, body.width, body.height);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.strokeRect(-hw, -hh, body.width, body.height);
    if (body.label === 'plank') {
      // Wood grain lines along the plank.
      ctx.strokeStyle = 'rgba(90,50,10,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -hh / 3);
      ctx.lineTo(hw - 6, -hh / 3);
      ctx.moveTo(-hw + 6, hh / 3);
      ctx.lineTo(hw - 6, hh / 3);
      ctx.stroke();
    } else if (body.label === 'crate') {
      // Cross braces so crates read as crates.
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hh + 4);
      ctx.lineTo(hw - 4, hh - 4);
      ctx.moveTo(hw - 4, -hh + 4);
      ctx.lineTo(-hw + 4, hh - 4);
      ctx.stroke();
    } else if (body.label === 'pedestal') {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(-hw, -hh, body.width, 6);
    }
  }

  // A five-pointed star path, reused for targets and for the star bodies.
  drawStarShape(ctx, cx, cy, radius, fill, stroke) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? radius : radius * 0.45;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  // A pulsing ring above a live target so the goal is obvious at a glance.
  // The pulse follows game time, so it freezes with the game when paused.
  drawStarMarker(ctx, body, view) {
    const pulse = 1 + 0.12 * Math.sin((view.time * 1000) / 300);
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.strokeStyle = 'rgba(255, 217, 77, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, (body.radius + 10) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawGrabSpring(ctx, view) {
    if (!view.grabbedBody || !view.mouseDown) return;
    const body = view.grabbedBody;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(view.mouseX, view.mouseY);
    ctx.lineTo(body.x, body.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(view.mouseX, view.mouseY, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPopups(ctx, popups) {
    ctx.textAlign = 'center';
    for (const p of popups) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  drawWind(ctx, W, H, view) {
    if (!view.windOn) return;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    const t = view.time;
    for (let i = 0; i < 6; i++) {
      const y = 120 + i * 90;
      const x = ((t * 260 + i * 211) % (W + 200)) - 100;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 70, y);
      ctx.stroke();
    }
  }
}
