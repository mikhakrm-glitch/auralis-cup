// High-DPI 2.5D soccer renderer: broadcast camera, athletic players, kits, stamina arcs, rising ball, trajectory ribbons, radar.

import { PITCH, PHYSICS, WORLD } from './config.js';
import { clamp } from './physics.js';
import { StadiumRenderer } from './stadium.js';

export class MatchRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stadium = new StadiumRenderer();

    this.camera = {
      x: WORLD.centerX,
      y: WORLD.centerY,
      zoom: 0.9,
    };
    this.viewTransform = { scale: 1, offsetX: 0, offsetY: 0, width: 1280, height: 720 };
  }

  screenToWorld(screenX, screenY) {
    const { scale, offsetX, offsetY } = this.viewTransform;
    return {
      x: (screenX - offsetX) / scale,
      y: (screenY - offsetY) / scale,
    };
  }

  render(match, input, dt = 1 / 60) {
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = this.canvas.clientWidth || 1280;
    const cssH = this.canvas.clientHeight || 720;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Clear backdrop
    ctx.fillStyle = '#060c16';
    ctx.fillRect(0, 0, cssW, cssH);

    // Compute smooth broadcast camera framing (always keeps whole pitch readable)
    this.#updateCamera(match, cssW, cssH, dt);

    const shakeX = match.cameraShake > 0 ? Math.sin(match.elapsedTime * 54) * match.cameraShake : 0;
    const shakeY = match.cameraShake > 0 ? Math.cos(match.elapsedTime * 47) * match.cameraShake * 0.7 : 0;

    const scale = this.camera.zoom;
    const offsetX = cssW * 0.5 - this.camera.x * scale + shakeX;
    const offsetY = cssH * 0.5 - this.camera.y * scale + shakeY;
    this.viewTransform = { scale, offsetX, offsetY, width: cssW, height: cssH };

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 1) Stadium base, striped turf, markings, stands, LED boards, corner flags
    this.stadium.renderBase(ctx, match);

    // 2) On-pitch tactical guides (pass lane, aim reticle, shot charge arc, pressing ring)
    this.#renderTacticalOverlays(ctx, match, input);

    // 3) Ground ball shadow + traveling pass/shot trajectory ribbon
    this.#renderBallTrail(ctx, match.ball);
    this.#renderBallShadow(ctx, match.ball);

    // 4) Players sorted by Y for crisp 2.5D depth overlap
    const sortedPlayers = [...match.players].sort((a, b) => a.y - b.y);
    for (const p of sortedPlayers) {
      this.#renderPlayer(ctx, p, match);
    }

    // 5) Elevated 2.5D soccer ball (renders above players when rising!)
    this.#renderBall(ctx, match.ball);

    // 6) 3D goals with spring-deformed nets (drawn over ball/keepers near line for authentic depth)
    this.stadium.renderGoals(ctx, match);

    // 7) Turf dust & goal celebration confetti
    this.#renderParticles(ctx, match.particles);

    // 8) Atmospheric twilight floodlight beams
    this.stadium.renderFloodlightAtmosphere(ctx, match);

    ctx.restore();

    // 9) Live screen-space tactical radar minimap (when in live/goal/kickoff phases)
    if (match.phase !== 'title' && match.phase !== 'fulltime') {
      this.#renderTacticalRadar(ctx, match, cssW, cssH);
    }

    ctx.restore();
  }

  #updateCamera(match, viewW, viewH, dt) {
    // Fit the full 16:9 stadium wall-to-wall while keeping both goals and stands framed cleanly
    const baseFitX = viewW / (WORLD.width * 0.99);
    const baseFitY = viewH / (WORLD.height * 0.985);
    const baseZoom = Math.min(baseFitX, baseFitY);

    let desiredZoom = baseZoom * 1.01;
    let desiredX = WORLD.centerX + (match.ball.x - WORLD.centerX) * 0.1;
    let desiredY = WORLD.centerY + 22 + (match.ball.y - WORLD.centerY) * 0.06;

    if (match.phase === 'goal') {
      desiredZoom = baseZoom * 1.08;
      desiredX = WORLD.centerX + (match.ball.x - WORLD.centerX) * 0.22;
      desiredY = WORLD.centerY + 14 + (match.ball.y - WORLD.centerY) * 0.14;
    } else if (match.phase === 'title' || match.phase === 'fulltime') {
      desiredZoom = baseZoom * 1.01;
      desiredX = WORLD.centerX;
      desiredY = WORLD.centerY;
    }

    const lerp = Math.min(1, dt * 5.2);
    this.camera.zoom += (desiredZoom - this.camera.zoom) * lerp;
    this.camera.x += (desiredX - this.camera.x) * lerp;
    this.camera.y += (desiredY - this.camera.y) * lerp;
  }

  #renderTacticalOverlays(ctx, match, input) {
    if (match.phase !== 'live' && match.phase !== 'kickoff') return;
    const active = match.getActivePlayer();
    if (!active || match.spectateAI) return;

    ctx.save();

    // Pass target preview lane when human holds ball
    if (match.ball.ownerId === active.id && match.passPreview) {
      const target = match.passPreview;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(active.x, active.y);
      ctx.lineTo(target.targetX, target.targetY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Receiver target diamond ring
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(target.targetX, target.targetY, 17, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active traveling pass target beacon
    if (match.ball.ownerId === null && match.ball.passTargetId) {
      const recv = match.players.find((p) => p.id === match.ball.passTargetId);
      if (recv) {
        const pulse = 1 + Math.sin(match.elapsedTime * 14) * 0.14;
        ctx.strokeStyle = recv.team === 'home' ? 'rgba(245, 183, 0, 0.72)' : 'rgba(248, 113, 113, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(recv.x, recv.y, 21 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 2nd-Man Teammate Press indicator
    if (match.secondPressId) {
      const presser = match.players.find((p) => p.id === match.secondPressId);
      if (presser) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(presser.x, presser.y, 23, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // On-pitch curved shot power & loft gauge when charging shot
    const charge = input ? (input.shotCharging ? input.shotCharge : 0) : 0;
    if (charge > 0.02 && match.ball.ownerId === active.id) {
      const aimAngle = input && input.mouseActive
        ? Math.atan2(input.mouseWorld.y - active.y, input.mouseWorld.x - active.x)
        : active.facing;
      const arcSpan = Math.PI * 0.68;
      const startA = aimAngle - arcSpan * 0.5;
      const endA = startA + arcSpan * charge;

      // Track
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(active.x, active.y, 29, startA, startA + arcSpan);
      ctx.stroke();

      // Filled power arc (emerald -> gold sweet spot -> crimson)
      ctx.strokeStyle = charge < 0.45 ? '#34d399' : charge < 0.84 ? '#f5b700' : '#ef4444';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(active.x, active.y, 29, startA, endA);
      ctx.stroke();

      // Directional aiming arrow
      const arrowLen = 42 + charge * 44;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(active.x + Math.cos(aimAngle) * 24, active.y + Math.sin(aimAngle) * 24);
      ctx.lineTo(active.x + Math.cos(aimAngle) * arrowLen, active.y + Math.sin(aimAngle) * arrowLen);
      ctx.stroke();
    }

    // Subtle mouse pitch aim reticle
    if (input && input.mouseActive) {
      const mx = clamp(input.mouseWorld.x, WORLD.left, WORLD.right);
      const my = clamp(input.mouseWorld.y, WORLD.top, WORLD.bottom);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, my, 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  #renderPlayer(ctx, p, match) {
    const club = p.team === 'home' ? match.homeClub : match.awayClub;
    const isActive = !match.spectateAI && p.id === match.activePlayerId;
    const primary = p.isGK ? club.gkColor : club.primary;
    const secondary = p.isGK ? '#0f172a' : club.secondary;

    ctx.save();
    ctx.translate(p.x, p.y);

    // 1) Active controlled player luminous ground ring & facing chevron
    if (isActive) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, 21.5, 0, Math.PI * 2);
      ctx.stroke();

      // Directional facing pointer
      ctx.save();
      ctx.rotate(p.facing);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(27.5, 0);
      ctx.lineTo(20.5, -4.8);
      ctx.lineTo(20.5, 4.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2) Stamina ring beneath player (always visible for active, sprinting, pressing, or tired players)
    if (isActive || p.isSprinting || p.isPressing || p.stamina < 82) {
      const frac = clamp(p.stamina / 100, 0, 1);
      const barW = 24;
      const barY = 21;
      ctx.fillStyle = 'rgba(6, 12, 22, 0.72)';
      ctx.fillRect(-barW * 0.5, barY, barW, 3.6);
      ctx.fillStyle = frac > 0.45 ? '#34d399' : frac > 0.22 ? '#f5b700' : '#ef4444';
      ctx.fillRect(-barW * 0.5, barY, barW * frac, 3.6);
    }

    // Subtle speed-burst lines behind sprinting players
    if (p.isSprinting && Math.hypot(p.vx, p.vy) > 160) {
      ctx.save();
      ctx.rotate(p.facing);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-16, -6);
      ctx.lineTo(-27, -6);
      ctx.moveTo(-18, 0);
      ctx.lineTo(-31, 0);
      ctx.moveTo(-16, 6);
      ctx.lineTo(-27, 6);
      ctx.stroke();
      ctx.restore();
    }

    // 3) Ground contact shadow (shifted slightly from twilight floodlight angle)
    ctx.fillStyle = 'rgba(3, 10, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(2.5, 6.5, p.diveTimer > 0 ? 19 : 13.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4) Stylized athletic silhouette rotated to facing (or stretched for GK dive)
    ctx.save();
    if (p.diveTimer > 0) {
      ctx.rotate(p.diveDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      ctx.scale(1.42, 0.84);
      // Outstretched diving goalkeeper arms & glowing white gloves
      ctx.strokeStyle = primary;
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, -7);
      ctx.lineTo(19, -5);
      ctx.moveTo(4, 7);
      ctx.lineTo(19, 5);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      for (const gy of [-5, 5]) {
        ctx.beginPath();
        ctx.arc(21, gy, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.rotate(p.facing);
    }

    const stride = Math.sin(p.stridePhase) * (Math.hypot(p.vx, p.vy) > 16 ? 5.5 : 0.6);

    // Animated striding boots, socks & legs
    ctx.fillStyle = club.accent;
    ctx.beginPath();
    ctx.ellipse(stride * 0.65, -6.5, 4.4, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(-stride * 0.65, 6.5, 4.4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(stride + 2.5, -6.5, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(-stride + 2.5, 6.5, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Swinging athletic arms
    ctx.strokeStyle = primary;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(-stride * 0.7 + 4, -14.5);
    ctx.moveTo(0, 11);
    ctx.lineTo(stride * 0.7 + 4, 14.5);
    ctx.stroke();

    // Shorts hint
    ctx.fillStyle = club.shorts;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 8.8, 10.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Athletic torso / shoulders with original kit pattern
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.5, 13.8, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = primary;
    ctx.fillRect(-14, -16, 28, 32);

    ctx.fillStyle = secondary;
    if (!p.isGK) {
      if (club.pattern === 'stripes') {
        ctx.fillRect(-14, -10, 28, 4.5);
        ctx.fillRect(-14, 5.5, 28, 4.5);
      } else if (club.pattern === 'sash') {
        ctx.beginPath();
        ctx.moveTo(-12, -14);
        ctx.lineTo(-4, -14);
        ctx.lineTo(12, 14);
        ctx.lineTo(4, 14);
        ctx.closePath();
        ctx.fill();
      } else if (club.pattern === 'hoops') {
        ctx.fillRect(-3.5, -16, 7, 32);
      } else if (club.pattern === 'halves') {
        ctx.fillRect(-14, 0, 28, 16);
      }
    } else {
      // Goalkeeper sleeve accents & gloves
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, -11, 3.6, 0, Math.PI * 2);
      ctx.arc(8, 11, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp kit outline for instant readability at speed
    ctx.strokeStyle = 'rgba(9, 15, 26, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.5, 13.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Raised celebration arms if just scored
    if (p.celebrateTimer > 0) {
      ctx.strokeStyle = primary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(2, -11);
      ctx.lineTo(14, -16);
      ctx.moveTo(2, 11);
      ctx.lineTo(14, 16);
      ctx.stroke();
    }

    // Head + subtle hair crown
    ctx.fillStyle = '#f1c79f';
    ctx.beginPath();
    ctx.arc(2.2, 0, 5.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.slotIndex % 2 === 0 ? '#1e293b' : '#451a03';
    ctx.beginPath();
    ctx.arc(0.4, 0, 5.2, Math.PI * 0.52, Math.PI * 1.48);
    ctx.fill();

    ctx.restore();

    // 5) Crisp upright jersey number badge above/behind head
    ctx.font = '900 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(6, 11, 20, 0.92)';
    ctx.strokeText(String(p.num), 0, -18);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(p.num), 0, -18);

    // Role tag for active player
    if (isActive) {
      ctx.font = '800 8px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(p.name.split(' ')[1] || p.name, 0, -27);
    }

    ctx.restore();
  }

  #renderBallTrail(ctx, ball) {
    if (ball.trail.length < 2) return;
    ctx.save();
    for (let i = 1; i < ball.trail.length; i++) {
      const a = ball.trail[i - 1];
      const b = ball.trail[i];
      const frac = i / ball.trail.length;
      const ay = a.y - a.z * 0.96;
      const by = b.y - b.z * 0.96;

      const isShot = b.type === 'shot';
      const isLoft = b.type === 'loft' || b.type === 'through';
      const color = isShot
        ? `rgba(250, 204, 21, ${frac * 0.85})`
        : isLoft
          ? `rgba(56, 189, 248, ${frac * 0.78})`
          : `rgba(255, 255, 255, ${frac * 0.56})`;

      ctx.strokeStyle = color;
      ctx.lineWidth = (isShot ? 10.5 : 6.5) * frac;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, ay);
      ctx.lineTo(b.x, by);
      ctx.stroke();

      // Draw crisp ground projection line for rising shots & lofted passes to highlight 3D altitude
      if ((isShot || isLoft) && b.z > 4) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${frac * 0.24})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  #renderBallShadow(ctx, ball) {
    const heightScale = clamp(1 - ball.z / 135, 0.34, 1);
    const alpha = clamp(0.46 - ball.z / 210, 0.16, 0.46);
    ctx.save();
    ctx.fillStyle = `rgba(2, 8, 6, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(
      ball.x + ball.z * 0.2,
      ball.y + 4,
      PHYSICS.ballRadius * 1.2 * heightScale,
      PHYSICS.ballRadius * 0.76 * heightScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  #renderBall(ctx, ball) {
    const visualY = ball.y - ball.z * 0.96;
    const scale = 1 + clamp(ball.z * 0.013, 0, 0.6);
    const r = PHYSICS.ballRadius * scale;

    ctx.save();
    ctx.translate(ball.x, visualY);

    // Subtle luminous halo so the ball reads unmistakably at speed
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 260 || ball.z > 10) {
      const halo = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.1);
      halo.addColorStop(0, ball.lastKickType === 'shot' ? 'rgba(253, 224, 71, 0.42)' : 'rgba(255, 255, 255, 0.28)');
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spherical white leather shading
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.35, r * 0.12, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#e2e8f0');
    grad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating pentagon panels
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.rotate(ball.rotAngle + ball.rollPhase * 0.45);
    ctx.fillStyle = '#0f172a';
    const px = Math.sin(ball.rollPhase) * r * 0.34;
    const py = Math.cos(ball.rollPhase * 0.7) * r * 0.25;
    this.#drawPentagon(ctx, px, py, r * 0.34);
    this.#drawPentagon(ctx, px + r * 0.78, py - r * 0.35, r * 0.28);
    this.#drawPentagon(ctx, px - r * 0.76, py + r * 0.38, r * 0.28);
    this.#drawPentagon(ctx, px - r * 0.22, py - r * 0.78, r * 0.28);
    this.#drawPentagon(ctx, px + r * 0.25, py + r * 0.78, r * 0.28);
    ctx.restore();

    // Crisp rim outline
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  #drawPentagon(ctx, cx, cy, radius) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI * 0.5;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  #renderParticles(ctx, particles) {
    for (const pt of particles) {
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      const vy = pt.y - pt.z * 0.82;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pt.x, vy);
      if (pt.kind === 'confetti') {
        ctx.rotate(pt.rot || 0);
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.size * 0.5, -pt.size * 0.28, pt.size, pt.size * 0.56);
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  #renderTacticalRadar(ctx, match, viewW, viewH) {
    const rw = 136;
    const rh = 72;
    const rx = (viewW - rw) * 0.5;
    const ry = viewH - rh - 36;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 14, 26, 0.76)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 8);
    ctx.fill();
    ctx.stroke();

    // Pitch outline inside radar
    const pad = 8;
    const pw = rw - pad * 2;
    const ph = rh - pad * 2;
    const px = rx + pad;
    const py = ry + pad;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.5, py);
    ctx.lineTo(px + pw * 0.5, py + ph);
    ctx.stroke();

    // Players as colored radar dots
    for (const p of match.players) {
      const nx = clamp((p.x - WORLD.left) / PITCH.width, 0, 1);
      const ny = clamp((p.y - WORLD.top) / PITCH.height, 0, 1);
      const club = p.team === 'home' ? match.homeClub : match.awayClub;
      ctx.fillStyle = p.isGK ? club.gkColor : club.primary;
      ctx.beginPath();
      ctx.arc(px + nx * pw, py + ny * ph, p.id === match.activePlayerId ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (p.id === match.activePlayerId) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Ball dot
    const bx = clamp((match.ball.x - WORLD.left) / PITCH.width, 0, 1);
    const by = clamp((match.ball.y - WORLD.top) / PITCH.height, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px + bx * pw, py + by * ph, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
