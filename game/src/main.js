// Tumbleworks — Physics Sandbox: the game loop, input and HUD.
// Wires the physics world, the tools, the scenes and the renderer together:
// fixed-step simulation, mouse + keyboard play, wind and gravity toggles,
// the star goal and the score. The toolbar lives in index.html; this file
// keeps its buttons, the canvas and the scoreboard in sync.

import { SandboxConfig } from './config.js';
import { PhysicsWorld } from './physics.js';
import { DemoScenes, SceneName } from './scenes.js';
import { CanvasRenderer } from './render.js';
import { SandboxTools, ToolKind, ToolList } from './tools.js';
import { ImpactSounds } from './sound.js';

const GRAVITY_MODES = ['normal', 'moon', 'zero'];
const GRAVITY_LABELS = { normal: 'Earth', moon: 'Moon', zero: 'Zero-G' };

export class SandboxGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.config = SandboxConfig;
    this.world = new PhysicsWorld(this.config);
    this.renderer = new CanvasRenderer(canvas, this.config);
    this.sounds = new ImpactSounds();
    this.scenes = new DemoScenes(this.world, this.config);
    this.tools = new SandboxTools(this.world, this.config, (type, detail) => this.onToolEvent(type, detail));
    this.score = 0;
    this.starsKnocked = 0;
    this.particles = [];
    this.popups = [];
    this.time = 0;
    this.paused = false;
    this.windOn = false;
    this.windPhase = 0;
    this.gravityMode = 'normal';
    this.sceneName = SceneName.TOWER;
    this.sceneHint = '';
    this.frameCount = 0;
    this.lastFpsAt = performance.now();
    this.fps = 0;
    this.bombFlash = 0;
  }

  start() {
    const params = new URLSearchParams(window.location.search);
    const scene = params.get('scene') || SceneName.TOWER;
    this.loadScene(scene);
    this.bindToolbar();
    this.bindCanvas();
    this.bindKeyboard();
    this.updateHud();
    let last = performance.now();
    const loop = (now) => {
      const elapsed = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!this.paused) this.update(elapsed);
      this.renderer.draw(this.world, this.view());
      // Rolling frame rate: an exponential average, so the HUD shows a live
      // number from the first frames instead of 0 until a one-second bucket.
      if (elapsed > 0) this.fps = this.fps * 0.9 + (1 / elapsed) * 0.1;
      this.frameCount++;
      if (now - this.lastFpsAt >= 250) {
        this.lastFpsAt = now;
        this.updateHud();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // The view object the renderer reads each frame (no extra allocations
  // inside draw calls beyond this one per frame).
  view() {
    return {
      time: this.time,
      particles: this.particles,
      popups: this.popups,
      grabbedBody: this.tools.grabbedBody,
      mouseDown: this.tools.mouse.down,
      mouseX: this.tools.mouse.x,
      mouseY: this.tools.mouse.y,
      windOn: this.windOn,
      bombFlash: this.bombFlash,
    };
  }

  loadScene(name) {
    let info;
    if (name === SceneName.WRECKING) info = this.scenes.buildWrecking();
    else if (name === SceneName.BRIDGE) info = this.scenes.buildBridge();
    else if (name === SceneName.RUBBLE) info = this.scenes.buildRubble();
    else info = this.scenes.buildTower();
    this.sceneName = info.name;
    this.sceneHint = info.hint;
    this.starsKnocked = info.starsKnocked || 0;
    this.score = this.starsKnocked * this.config.starScore;
    this.particles = [];
    this.popups = [];
    this.world.time = 0;
    this.time = 0;
    this.setSceneButton(info.name);
    this.updateHud();
  }

  update(elapsed) {
    this.time += elapsed;
    // Wind swells and fades on a slow sine so gusts come and go.
    if (this.windOn) {
      this.windPhase += elapsed;
      this.world.windForce = Math.sin(this.windPhase * 0.9) * this.config.windPeakForce;
    } else {
      this.world.windForce = 0;
    }
    const step = this.config.stepSeconds;
    let accumulator = elapsed;
    while (accumulator >= step) {
      this.tools.applyGrabForce(step);
      this.world.step(step);
      accumulator -= step;
    }
    // Score the joints that snapped during this frame.
    this.checkBrokenJoints();
    this.scenes.checkStars((star) => this.onStarKnocked(star));
    this.updateParticles(elapsed);
    this.updatePopups(elapsed);
    if (this.bombFlash > 0) this.bombFlash = Math.max(0, this.bombFlash - elapsed * 2);
  }

  checkBrokenJoints() {
    // Joints remove themselves when they break; the world keeps no broken
    // list, so count the difference against the previous frame's total.
    const now = this.world.joints.length;
    if (this.jointCount !== undefined && now < this.jointCount) {
      const broken = this.jointCount - now;
      this.addScore(broken * this.config.jointBreakScore, 'Joint snapped!');
      this.sounds.pop();
    }
    this.jointCount = now;
  }

  onStarKnocked(star) {
    this.starsKnocked++;
    this.addScore(this.config.starScore, 'Star knocked off! +100', star.x, star.y);
    this.burstParticles(star.x, star.y, '#ffd94d', 24);
    this.sounds.pop();
    this.updateHud();
    if (this.starsKnocked >= this.scenes.stars.length) {
      this.addPopup('All stars down — you win the range!', this.config.canvasWidth / 2, 120, '#ffd94d');
    }
  }

  onToolEvent(type, detail) {
    if (type === 'bomb') {
      this.burstParticles(detail.x, detail.y, '#ff9a3d', 40);
      this.burstParticles(detail.x, detail.y, '#5a5a5a', 20);
      this.bombFlash = 1;
      this.sounds.boom();
    } else if (type === 'spawn') {
      this.sounds.thud(0.3);
    } else if (type === 'erase') {
      this.burstParticles(detail.body.x, detail.body.y, '#bbbbbb', 12);
    }
  }

  addScore(points, text, x, y) {
    this.score += points;
    if (text) {
      this.addPopup(text, x ?? this.config.canvasWidth / 2, y ?? 160, '#ffffff');
    }
    this.updateHud();
  }

  addPopup(text, x, y, color) {
    this.popups.push({ text, x, y, color, life: 1.6, maxLife: 1.6 });
  }

  updatePopups(elapsed) {
    for (const p of this.popups) {
      p.life -= elapsed;
      p.y -= 24 * elapsed;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
  }

  burstParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 220;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: 2 + Math.random() * 4,
        color,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.2,
      });
    }
  }

  updateParticles(elapsed) {
    for (const p of this.particles) {
      p.life -= elapsed;
      p.x += p.vx * elapsed;
      p.y += p.vy * elapsed;
      p.vy += 500 * elapsed;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // ---- Toolbar wiring (buttons live in index.html) ----
  bindToolbar() {
    const toolbar = document.getElementById('toolbar');
    for (const tool of ToolList) {
      const button = document.createElement('button');
      button.className = 'tool-button';
      button.dataset.tool = tool.kind;
      button.innerHTML = `<span class="tool-name">${tool.name}</span><span class="tool-key">${tool.key}</span><span class="tool-hint">${tool.hint}</span>`;
      button.addEventListener('click', () => {
        this.tools.setTool(tool.kind);
        this.markActiveTool();
        this.sounds.unlock();
      });
      toolbar.appendChild(button);
    }
    document.getElementById('wind-button').addEventListener('click', () => this.toggleWind());
    document.getElementById('gravity-button').addEventListener('click', () => this.cycleGravity());
    document.getElementById('scene-button').addEventListener('click', () => this.cycleScene());
    document.getElementById('reset-button').addEventListener('click', () => this.loadScene(this.sceneName));
    document.getElementById('pause-button').addEventListener('click', () => this.togglePause());
    document.getElementById('sound-button').addEventListener('click', (event) => {
      this.sounds.enabled = !this.sounds.enabled;
      event.currentTarget.textContent = this.sounds.enabled ? 'Sound: on' : 'Sound: off';
    });
    this.markActiveTool();
  }

  markActiveTool() {
    for (const button of document.querySelectorAll('.tool-button')) {
      button.classList.toggle('active', button.dataset.tool === this.tools.activeTool);
    }
    const active = ToolList.find((t) => t.kind === this.tools.activeTool);
    document.getElementById('active-tool').textContent = active ? active.name : '';
  }

  setSceneButton(name) {
    const labels = { tower: 'Scene: Tower', wrecking: 'Scene: Wrecker', bridge: 'Scene: Bridge', rubble: 'Scene: Rubble' };
    document.getElementById('scene-button').textContent = labels[name] || 'Scene';
    document.getElementById('scene-hint').textContent = this.sceneHint;
  }

  toggleWind() {
    this.windOn = !this.windOn;
    document.getElementById('wind-button').textContent = this.windOn ? 'Wind: on' : 'Wind: off';
    document.getElementById('wind-button').classList.toggle('active', this.windOn);
  }

  cycleGravity() {
    const index = GRAVITY_MODES.indexOf(this.gravityMode);
    this.gravityMode = GRAVITY_MODES[(index + 1) % GRAVITY_MODES.length];
    this.world.setGravity(this.gravityMode);
    document.getElementById('gravity-button').textContent = `Gravity: ${GRAVITY_LABELS[this.gravityMode]}`;
  }

  cycleScene() {
    const order = [SceneName.TOWER, SceneName.WRECKING, SceneName.BRIDGE, SceneName.RUBBLE];
    const next = order[(order.indexOf(this.sceneName) + 1) % order.length];
    this.loadScene(next);
  }

  togglePause() {
    this.paused = !this.paused;
    document.getElementById('pause-button').textContent = this.paused ? 'Resume' : 'Pause';
  }

  // ---- Canvas input: mouse (and touch) drives the active tool ----
  bindCanvas() {
    const toGame = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    this.canvas.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.sounds.unlock();
      const p = toGame(event);
      this.canvas.setPointerCapture(event.pointerId);
      this.tools.press(p.x, p.y);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      const p = toGame(event);
      this.tools.move(p.x, p.y);
    });
    this.canvas.addEventListener('pointerup', () => this.tools.release());
    this.canvas.addEventListener('pointercancel', () => this.tools.release());
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
      const tool = ToolList.find((t) => t.key === event.key);
      if (tool) {
        this.tools.setTool(tool.kind);
        this.markActiveTool();
        return;
      }
      if (event.key === 'w' || event.key === 'W') this.toggleWind();
      else if (event.key === 'g' || event.key === 'G') this.cycleGravity();
      else if (event.key === 'r' || event.key === 'R') this.loadScene(this.sceneName);
      else if (event.key === ' ') {
        event.preventDefault();
        this.togglePause();
      } else if (event.key === 'c' || event.key === 'C') this.cycleScene();
    });
  }

  updateHud() {
    document.getElementById('score-value').textContent = String(this.score);
    document.getElementById('stars-value').textContent = `${this.starsKnocked}/${this.scenes.stars.length}`;
    document.getElementById('bodies-value').textContent = String(this.world.bodies.length);
    document.getElementById('fps-value').textContent = String(Math.round(this.fps));
  }
}

// Boot the game once the page's DOM is ready.
window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game-canvas');
  canvas.width = SandboxConfig.canvasWidth;
  canvas.height = SandboxConfig.canvasHeight;
  const game = new SandboxGame(canvas);
  window.tumbleworks = game; // handy for playtests and screenshots
  game.start();
});
