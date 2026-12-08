// Living stadium crowd: tiered spectators, Mexican waves, waving flags, ultras flares, camera flashes, and Jumbotron.

import { PITCH, WORLD } from './config.js';
import { createSeededRng } from './random.js';

export class CrowdController {
  constructor() {
    this.spectators = [];
    this.flags = [];
    this.flashes = [];
    this.flares = [];
    this.#seedStands();
  }

  #seedStands() {
    const rng = createSeededRng(7741);
    const skins = ['#f3d2b3', '#e0ac69', '#c68642', '#8d5524', '#f1c27d'];
    const neutrals = ['#334155', '#475569', '#64748b', '#1e293b', '#cbd5e1'];

    const addSection = (x0, y0, x1, y1, rows, cols, zBase, zStep, side, section) => {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const u = (c + 0.5 + rng.range(-0.22, 0.22)) / cols;
          const v = (r + 0.5 + rng.range(-0.18, 0.18)) / rows;
          const x = x0 + (x1 - x0) * u;
          const y = y0 + (y1 - y0) * v;
          const z = zBase + (section === 'north' ? (rows - 1 - r) : r) * zStep;
          const roll = rng.next();
          const allegiance = roll < 0.48
            ? side
            : roll < 0.72
              ? (side === 'home' ? 'away' : 'home')
              : 'neutral';
          this.spectators.push({
            x, y, z, section, allegiance,
            skin: rng.pick(skins),
            neutral: rng.pick(neutrals),
            phase: rng.range(0, Math.PI * 2),
            hasScarf: rng.next() < 0.28,
            waveOffset: (x / WORLD.width) * 5.0 + (y / WORLD.height) * 1.4,
          });
        }
      }
    };

    // Towering 6-row North main grandstand (far side, climbs high in Z!)
    addSection(WORLD.left - 75, WORLD.top - 122, WORLD.centerX - 24, WORLD.top - 36, 6, 42, 8, 13, 'home', 'north');
    addSection(WORLD.centerX + 24, WORLD.top - 122, WORLD.right + 75, WORLD.top - 36, 6, 42, 8, 13, 'away', 'north');

    // Deep West (Home Ultras) & East (Away End) behind-goal terraces
    addSection(WORLD.left - 220, WORLD.top - 18, WORLD.left - 66, WORLD.bottom + 14, 22, 5, 6, 9, 'home', 'west');
    addSection(WORLD.right + 66, WORLD.top - 18, WORLD.right + 220, WORLD.bottom + 14, 22, 5, 6, 9, 'away', 'east');

    // Giant waving supporter flags in Home & Away ultras sections
    for (let i = 0; i < 6; i++) {
      this.flags.push({
        x: WORLD.left + 80 + i * 195,
        y: WORLD.top - 78,
        z: 48,
        team: i < 3 ? 'home' : 'away',
        phase: i * 1.1,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.flags.push({
        x: i < 2 ? WORLD.left - 135 : WORLD.right + 135,
        y: WORLD.top + 150 + (i % 2) * 265,
        z: 22,
        team: i < 2 ? 'home' : 'away',
        phase: i * 1.6,
      });
    }
  }

  triggerGoalEruption(scoringTeam, clubColor, rng) {
    // Camera flash bursts across packed stands
    for (let i = 0; i < 26; i++) {
      this.flashes.push({
        x: WORLD.left - 60 + rng.next() * (PITCH.width + 120),
        y: WORLD.top - 42 - rng.next() * 75,
        z: 14 + rng.next() * 72,
        life: rng.range(0.18, 0.75),
        maxLife: 0.75,
        size: rng.range(6, 14),
      });
    }

    // Ultras stadium smoke flares behind the scoring end
    const flareX = scoringTeam === 'home' ? WORLD.right + 90 : WORLD.left - 90;
    for (let i = 0; i < 28; i++) {
      this.flares.push({
        x: flareX + rng.range(-25, 25),
        y: WORLD.centerY + rng.range(-210, 210),
        z: rng.range(10, 34),
        vx: (scoringTeam === 'home' ? -1 : 1) * rng.range(12, 42),
        vy: rng.range(-18, 18),
        vz: rng.range(26, 65),
        radius: rng.range(14, 34),
        color: i % 3 === 0 ? '#ffffff' : clubColor,
        life: rng.range(1.4, 2.6),
        maxLife: 2.6,
      });
    }
  }

  step(dt, match) {
    // Occasional ambient camera flash during high excitement
    if (match.crowdExcitement > 0.65 && match.rng.next() < dt * 7) {
      this.flashes.push({
        x: WORLD.left + match.rng.next() * PITCH.width,
        y: WORLD.top - 44 - match.rng.next() * 68,
        z: 16 + match.rng.next() * 68,
        life: 0.22,
        maxLife: 0.22,
        size: 9,
      });
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].life -= dt;
      if (this.flashes[i].life <= 0) this.flashes.splice(i, 1);
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.flares.splice(i, 1);
        continue;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      f.radius += dt * 18;
    }
  }

  render(ctx, camera, match) {
    const t = match.elapsedTime;
    const exc = match.crowdExcitement;
    const wave = match.crowdWave;
    const homeCol = match.homeClub.primary;
    const awayCol = match.awayClub.primary;

    // 1) Tiered spectators in 2.5D projection
    for (let i = 0; i < this.spectators.length; i++) {
      const fan = this.spectators[i];
      const waveJump = wave > 0 ? Math.max(0, Math.sin(t * 11 - fan.waveOffset)) * wave * 12 : 0;
      const bounce = Math.abs(Math.sin(t * (3.2 + exc * 5.2) + fan.phase)) * (1.5 + exc * 4.5) + waveJump;
      const p = camera.project(fan.x, fan.y, fan.z + bounce);
      const s = p.scale;

      const shirt = fan.allegiance === 'home' ? homeCol : fan.allegiance === 'away' ? awayCol : fan.neutral;

      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 5.4 * s, 4.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = fan.skin;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 5.2 * s, 2.9 * s, 0, Math.PI * 2);
      ctx.fill();

      if (fan.hasScarf && (exc > 0.52 || wave > 0.06)) {
        const sway = Math.sin(t * 12 + fan.phase) * 4.2 * s;
        ctx.strokeStyle = shirt;
        ctx.lineWidth = Math.max(1.4, 2.3 * s);
        ctx.beginPath();
        ctx.moveTo(p.x - 4.5 * s, p.y - 7 * s);
        ctx.lineTo(p.x + 4.5 * s + sway, p.y - 11.5 * s);
        ctx.stroke();
      }
    }

    // 2) Waving giant supporter flags
    for (const flag of this.flags) {
      const col = flag.team === 'home' ? homeCol : awayCol;
      const base = camera.project(flag.x, flag.y, flag.z);
      const top = camera.project(flag.x, flag.y, flag.z + 28 + wave * 10);
      const s = base.scale;
      const sway = Math.sin(t * (5 + exc * 6) + flag.phase) * 9 * s;

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = Math.max(1.2, 1.8 * s);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x + sway * 0.35, top.y);
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(top.x + sway * 0.35, top.y);
      ctx.lineTo(top.x + 22 * s + sway, top.y + 4 * s);
      ctx.lineTo(top.x + 18 * s + sway * 0.7, top.y + 14 * s);
      ctx.lineTo(top.x + sway * 0.25, top.y + 12 * s);
      ctx.closePath();
      ctx.fill();
    }

    // 3) Ultras goal smoke flares
    for (const f of this.flares) {
      const p = camera.project(f.x, f.y, f.z);
      const alpha = Math.max(0, Math.min(0.42, (f.life / f.maxLife) * 0.48));
      const rad = f.radius * p.scale;
      const g = ctx.createRadialGradient(p.x, p.y, rad * 0.1, p.x, p.y, rad);
      g.addColorStop(0, f.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4) Sparkling stadium camera flashes
    for (const fl of this.flashes) {
      const p = camera.project(fl.x, fl.y, fl.z);
      const alpha = Math.max(0, fl.life / fl.maxLife);
      const r = fl.size * p.scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, 'rgba(254, 249, 195, 0.85)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
