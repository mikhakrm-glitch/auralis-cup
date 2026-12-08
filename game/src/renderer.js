// High-DPI 2.5D Broadcast Renderer: standing 3/4 athletes, diving keepers, high-visibility 3D rising ball, tactical overlays & radar.

import { PITCH, PHYSICS, WORLD } from './config.js';
import { clamp } from './physics.js';
import { BroadcastCamera } from './camera.js';
import { StadiumRenderer } from './stadium.js';

export class MatchRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = new BroadcastCamera();
    this.stadium = new StadiumRenderer();
  }

  screenToWorld(screenX, screenY) {
    return this.camera.screenToWorld(screenX, screenY);
  }

  stepEffects(dt, match) {
    this.stadium.step(dt, match);
  }

  triggerGoalEruption(scoringTeam, clubColor, rng) {
    this.stadium.triggerGoalEruption(scoringTeam, clubColor, rng);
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

    // Rich twilight stadium sky backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, cssH);
    sky.addColorStop(0, '#070f1e');
    sky.addColorStop(0.35, '#0c1b33');
    sky.addColorStop(1, '#060c17');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cssW, cssH);

    this.camera.update(match, cssW, cssH, dt);

    // 1) 2.5D Stadium bowl, living crowd, roof, trapezoid pitch, lines, LEDs, flags
    this.stadium.renderBase(ctx, this.camera, match);

    // 2) On-pitch tactical guides (pass lane, off-ball run arrows, shot power arc, pressing rings)
    this.#renderTacticalOverlays(ctx, match, input);

    // 3) Ball ground shadow & 3D rising trajectory ribbon
    this.#renderBallShadow(ctx, match.ball);
    this.#renderBallTrail(ctx, match.ball);

    // 4) Depth-sorted 3/4 standing athletes & 3D ball
    const entities = [
      ...match.players.map((p) => ({ kind: 'player', y: p.y, data: p })),
      { kind: 'ball', y: match.ball.y + (match.ball.z > 18 ? 45 : 2), data: match.ball },
    ].sort((a, b) => a.y - b.y);

    for (const ent of entities) {
      if (ent.kind === 'player') {
        this.#renderAthlete3Q(ctx, ent.data, match);
      } else {
        this.#renderBall3D(ctx, ent.data);
      }
    }

    // 5) 3D Goals with spring-deformed net meshes
    this.stadium.renderGoals(ctx, this.camera, match);

    // 6) Turf dust & goal celebration confetti
    this.#renderParticles(ctx, match.particles);

    // 7) Volumetric twilight floodlight beams
    this.stadium.renderFloodlightAtmosphere(ctx, this.camera, match);

    // 8) Live translucent tactical radar minimap
    if (match.phase !== 'title' && match.phase !== 'fulltime') {
      this.#renderTacticalRadar(ctx, match, cssW, cssH);
    }

    ctx.restore();
  }

  #renderTacticalOverlays(ctx, match, input) {
    if (match.phase !== 'live' && match.phase !== 'kickoff') return;
    const active = match.getActivePlayer();
    const cam = this.camera;

    ctx.save();

    // Off-ball attacking run / give-and-go lane arrows
    for (const p of match.players) {
      if (p.team === 'home' && !p.isGK && p.id !== match.activePlayerId && p.giveAndGoTimer > 0) {
        const a = cam.project(p.x, p.y, 2);
        const b = cam.project(clamp(p.x + 125, WORLD.left + 40, WORLD.right - 40), p.y + (p.y < WORLD.centerY ? -22 : 22), 2);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        this.#drawArrowHead(ctx, a.x, a.y, b.x, b.y, '#34d399', 8);
      }
    }

    // Pressing indicators on pressing teammates or double-pressing defenders
    for (const p of match.players) {
      if (p.isPressing || p.id === match.secondPressId) {
        const pt = cam.project(p.x, p.y, 1);
        const r = 24 * pt.scale;
        ctx.strokeStyle = p.team === 'home' ? '#38bdf8' : '#f87171';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, r, r * cam.yTilt, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (!active || match.spectateAI) {
      ctx.restore();
      return;
    }

    // Smart pass preview lane + receiver lock ring when human holds ball
    if (match.ball.ownerId === active.id && match.passPreview) {
      const a = cam.project(active.x, active.y, 2);
      const b = cam.project(match.passPreview.targetX, match.passPreview.targetY, 2);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.56)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 19 * b.scale, 19 * b.scale * cam.yTilt, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Traveling pass target beacon
    if (match.ball.ownerId === null && match.ball.passTargetId) {
      const recv = match.players.find((p) => p.id === match.ball.passTargetId);
      if (recv) {
        const rp = cam.project(recv.x, recv.y, 1);
        const pulse = 1 + Math.sin(match.elapsedTime * 14) * 0.14;
        ctx.strokeStyle = recv.team === 'home' ? 'rgba(245, 183, 0, 0.82)' : 'rgba(248, 113, 113, 0.7)';
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, 23 * rp.scale * pulse, 23 * rp.scale * pulse * cam.yTilt, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Glowing curved Shot Power & Loft Gauge around active player's feet
    const charge = input && input.shotCharging ? input.shotCharge : 0;
    if (charge > 0.02 && match.ball.ownerId === active.id) {
      const ap = cam.project(active.x, active.y, 2);
      const aimAngle = input && input.mouseActive
        ? Math.atan2(input.mouseWorld.y - active.y, input.mouseWorld.x - active.x)
        : active.facing;

      const arcR = 34 * ap.scale;
      const span = Math.PI * 0.78;
      const startA = aimAngle - span * 0.5;
      const endA = startA + span * charge;

      ctx.save();
      ctx.translate(ap.x, ap.y);
      ctx.scale(1, cam.yTilt);

      ctx.strokeStyle = 'rgba(6, 12, 22, 0.78)';
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, arcR, startA, startA + span);
      ctx.stroke();

      const gaugeColor = charge < 0.45 ? '#34d399' : charge < 0.86 ? '#f5b700' : '#ef4444';
      ctx.strokeStyle = gaugeColor;
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, startA, endA);
      ctx.stroke();
      ctx.restore();

      // Projected rising shot aim preview arrow
      const aimLen = 68 + charge * 85;
      const tip = cam.project(
        active.x + Math.cos(aimAngle) * aimLen,
        active.y + Math.sin(aimAngle) * aimLen,
        14 + charge * 26,
      );
      ctx.strokeStyle = gaugeColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ap.x, ap.y - 6 * ap.scale);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      this.#drawArrowHead(ctx, ap.x, ap.y - 6 * ap.scale, tip.x, tip.y, gaugeColor, 10);
    }

    // Subtle mouse reticle projected on grass
    if (input && input.mouseActive) {
      const mx = clamp(input.mouseWorld.x, WORLD.left, WORLD.right);
      const my = clamp(input.mouseWorld.y, WORLD.top, WORLD.bottom);
      const mp = cam.project(mx, my, 1);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(mp.x, mp.y, 10 * mp.scale, 10 * mp.scale * cam.yTilt, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  #drawArrowHead(ctx, x0, y0, x1, y1, color, size) {
    const a = Math.atan2(y1 - y0, x1 - x0);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(a - 0.45) * size, y1 - Math.sin(a - 0.45) * size);
    ctx.lineTo(x1 - Math.cos(a + 0.45) * size, y1 - Math.sin(a + 0.45) * size);
    ctx.closePath();
    ctx.fill();
  }

  #renderAthlete3Q(ctx, p, match) {
    const cam = this.camera;
    const club = p.team === 'home' ? match.homeClub : match.awayClub;
    const isActive = !match.spectateAI && p.id === match.activePlayerId;
    const primary = p.isGK ? club.gkColor : club.primary;
    const secondary = p.isGK ? '#0f172a' : club.secondary;

    const foot = cam.project(p.x, p.y, 0);
    const s = foot.scale;
    const facingRight = Math.cos(p.facing) >= 0;
    const dirSign = facingRight ? 1 : -1;
    const speed = Math.hypot(p.vx, p.vy);
    const stride = Math.sin(p.stridePhase) * (speed > 18 ? 6.5 : 0.5);

    ctx.save();
    ctx.translate(foot.x, foot.y);

    // 1) Active controlled player luminous oval & facing chevron
    if (isActive) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 19 * s, 19 * s * cam.yTilt, 0, 0, Math.PI * 2);
      ctx.stroke();

      const tip = cam.project(p.x + Math.cos(p.facing) * 28, p.y + Math.sin(p.facing) * 28, 0);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(tip.x - foot.x, tip.y - foot.y, 3.6 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2) Elongated directional floodlight drop shadow
    ctx.fillStyle = 'rgba(2, 10, 7, 0.42)';
    ctx.beginPath();
    ctx.ellipse(3.5 * s, 2.5 * s, (p.diveTimer > 0 ? 22 : 12.5) * s, 6.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3) Speed-burst streaks behind sprinting players
    if (p.isSprinting && speed > 165) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 1.6;
      for (const oy of [-10, -17, -24]) {
        ctx.beginPath();
        ctx.moveTo(-dirSign * 11 * s, oy * s);
        ctx.lineTo(-dirSign * 24 * s, oy * s);
        ctx.stroke();
      }
    }

    // 4) Full-stretch horizontal airborne Goalkeeper Dive pose!
    if (p.diveTimer > 0) {
      const diveLift = 16 * s;
      const diveSign = p.diveDir >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(0, -diveLift);
      ctx.rotate(diveSign * 0.58);

      // Stretched legs
      ctx.strokeStyle = club.shorts;
      ctx.lineWidth = 4.6 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4 * s, 2 * s);
      ctx.lineTo(-18 * s, 6 * s);
      ctx.moveTo(-4 * s, -2 * s);
      ctx.lineTo(-16 * s, -4 * s);
      ctx.stroke();

      // Torso horizontal
      ctx.fillStyle = primary;
      ctx.strokeStyle = '#09111f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-8 * s, -7.5 * s, 20 * s, 15 * s, 6 * s);
      ctx.fill();
      ctx.stroke();

      // Outstretched arms + bright white goalkeeper gloves!
      ctx.strokeStyle = primary;
      ctx.lineWidth = 4.2 * s;
      ctx.beginPath();
      ctx.moveTo(10 * s, -4 * s);
      ctx.lineTo(25 * s, -7 * s);
      ctx.moveTo(10 * s, 4 * s);
      ctx.lineTo(25 * s, 5 * s);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.3;
      for (const gy of [-7, 5]) {
        ctx.beginPath();
        ctx.arc(27 * s, gy * s, 4.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Head
      ctx.fillStyle = '#f1c79f';
      ctx.beginPath();
      ctx.arc(13 * s, -9.5 * s, 5.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // 4b) Upright 3/4 Broadcast Athlete silhouette!
      const bob = Math.abs(Math.sin(p.stridePhase)) * (speed > 18 ? 2.4 : 0) * s;

      // Back & front legs (socks + boots)
      const drawLeg = (offsetX, isFront) => {
        const hipX = (isFront ? 2.2 : -2.2) * s;
        const hipY = -12 * s - bob;
        const footX = hipX + offsetX * s;
        const footY = -1 * s;
        ctx.strokeStyle = club.accent;
        ctx.lineWidth = 3.6 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(footX, footY);
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.ellipse(footX + dirSign * 2 * s, footY, 4.2 * s, 2.3 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      };
      drawLeg(-stride, false);
      drawLeg(stride, true);

      // Shorts
      ctx.fillStyle = club.shorts;
      ctx.strokeStyle = 'rgba(9, 15, 26, 0.85)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-7.2 * s, -17.5 * s - bob, 14.4 * s, 8.2 * s, 3 * s);
      ctx.fill();
      ctx.stroke();

      // Athletic Jersey Torso with original club pattern
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-9.2 * s, -32 * s - bob, 18.4 * s, 16.5 * s, 5 * s);
      ctx.clip();

      ctx.fillStyle = primary;
      ctx.fillRect(-11 * s, -34 * s - bob, 22 * s, 20 * s);

      ctx.fillStyle = secondary;
      if (!p.isGK) {
        if (club.pattern === 'sash') {
          ctx.beginPath();
          ctx.moveTo(-10 * s, -33 * s - bob);
          ctx.lineTo(-2 * s, -33 * s - bob);
          ctx.lineTo(10 * s, -15 * s - bob);
          ctx.lineTo(2 * s, -15 * s - bob);
          ctx.closePath();
          ctx.fill();
        } else if (club.pattern === 'stripes') {
          ctx.fillRect(-7.5 * s, -34 * s - bob, 3.8 * s, 20 * s);
          ctx.fillRect(3.7 * s, -34 * s - bob, 3.8 * s, 20 * s);
        } else if (club.pattern === 'hoops') {
          ctx.fillRect(-11 * s, -26 * s - bob, 22 * s, 5 * s);
        } else if (club.pattern === 'halves') {
          ctx.fillRect(0, -34 * s - bob, 11 * s, 20 * s);
        }
      }
      ctx.restore();

      // Crisp torso outline
      ctx.strokeStyle = 'rgba(6, 11, 20, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-9.2 * s, -32 * s - bob, 18.4 * s, 16.5 * s, 5 * s);
      ctx.stroke();

      // Arms (raised in goal celebration or swinging while sprinting)
      ctx.strokeStyle = primary;
      ctx.lineWidth = 3.6 * s;
      ctx.lineCap = 'round';
      if (p.celebrateTimer > 0) {
        ctx.beginPath();
        ctx.moveTo(-8.5 * s, -28 * s - bob);
        ctx.lineTo(-14.5 * s, -41 * s - bob);
        ctx.moveTo(8.5 * s, -28 * s - bob);
        ctx.lineTo(14.5 * s, -41 * s - bob);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-8.5 * s, -28 * s - bob);
        ctx.lineTo((-11 - stride * 0.45) * s, -19 * s - bob);
        ctx.moveTo(8.5 * s, -28 * s - bob);
        ctx.lineTo((11 + stride * 0.45) * s, -19 * s - bob);
        ctx.stroke();
        if (p.isGK) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc((-11 - stride * 0.45) * s, -18.5 * s - bob, 2.7 * s, 0, Math.PI * 2);
          ctx.arc((11 + stride * 0.45) * s, -18.5 * s - bob, 2.7 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Jersey number printed crisply on torso
      ctx.font = `900 ${Math.max(8, Math.round(10.5 * s))}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = 'rgba(6, 11, 20, 0.92)';
      ctx.strokeText(String(p.num), 0, -23.5 * s - bob);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(p.num), 0, -23.5 * s - bob);

      // Head + hair crown
      ctx.fillStyle = '#f1c79f';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, -37.2 * s - bob, 5.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = p.slotIndex % 2 === 0 ? '#1e293b' : '#451a03';
      ctx.beginPath();
      ctx.arc(-dirSign * 0.8 * s, -38.8 * s - bob, 5.1 * s, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
    }

    // 5) Floating active player name tag & stamina bar beneath boots
    if (isActive) {
      ctx.font = `900 ${Math.max(9, Math.round(10 * s))}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(6, 11, 20, 0.92)';
      const tag = `#${p.num} ${p.name.split(' ')[1] || p.name}`;
      ctx.strokeText(tag, 0, -49 * s);
      ctx.fillStyle = '#fde047';
      ctx.fillText(tag, 0, -49 * s);
    }

    if (isActive || p.isSprinting || p.isPressing || p.stamina < 85) {
      const frac = clamp(p.stamina / 100, 0, 1);
      const barW = 26 * s;
      const barY = 9.5 * s;
      ctx.fillStyle = 'rgba(5, 10, 20, 0.82)';
      ctx.fillRect(-barW * 0.5, barY, barW, 4 * s);
      ctx.fillStyle = frac > 0.45 ? '#34d399' : frac > 0.22 ? '#f5b700' : '#ef4444';
      ctx.fillRect(-barW * 0.5, barY, barW * frac, 4 * s);
    }

    ctx.restore();
  }

  #renderBallShadow(ctx, ball) {
    const p = this.camera.project(ball.x + ball.z * 0.16, ball.y, 0);
    const hScale = clamp(1 - ball.z / 145, 0.35, 1);
    const alpha = clamp(0.5 - ball.z / 210, 0.16, 0.5);
    ctx.save();
    ctx.fillStyle = `rgba(2, 8, 6, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 2, PHYSICS.ballRadius * 1.35 * p.scale * hScale, PHYSICS.ballRadius * 0.78 * p.scale * hScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  #renderBallTrail(ctx, ball) {
    if (ball.trail.length < 2) return;
    const cam = this.camera;
    ctx.save();
    for (let i = 1; i < ball.trail.length; i++) {
      const a = ball.trail[i - 1];
      const b = ball.trail[i];
      const frac = i / ball.trail.length;
      const pa = cam.project(a.x, a.y, a.z);
      const pb = cam.project(b.x, b.y, b.z);

      const isShot = b.type === 'shot';
      const isLoft = b.type === 'loft' || b.type === 'through';
      ctx.strokeStyle = isShot
        ? `rgba(250, 204, 21, ${frac * 0.92})`
        : isLoft
          ? `rgba(56, 189, 248, ${frac * 0.86})`
          : `rgba(255, 255, 255, ${frac * 0.65})`;
      ctx.lineWidth = (isShot ? 12 : 7.5) * frac * pb.scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();

      // Ground projection shadow trace for airborne rising shots & curved passes
      if ((isShot || isLoft) && b.z > 4) {
        const ga = cam.project(a.x, a.y, 0);
        const gb = cam.project(b.x, b.y, 0);
        ctx.strokeStyle = `rgba(255, 255, 255, ${frac * 0.28})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ga.x, ga.y);
        ctx.lineTo(gb.x, gb.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  #renderBall3D(ctx, ball) {
    const p = this.camera.project(ball.x, ball.y, ball.z);
    // Slightly bolder visual presence (+20%) so the ball reads unmistakably at speed & thumbnail size
    const r = PHYSICS.ballRadius * 1.22 * p.scale * (1 + clamp(ball.z * 0.005, 0, 0.35));

    ctx.save();
    ctx.translate(p.x, p.y);

    // High-visibility luminous halo at speed or height
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 200 || ball.z > 8) {
      const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.3);
      halo.addColorStop(0, ball.lastKickType === 'shot' ? 'rgba(253, 224, 71, 0.55)' : 'rgba(186, 230, 253, 0.42)');
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // White leather sphere
    const grad = ctx.createRadialGradient(-r * 0.34, -r * 0.35, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.68, '#f1f5f9');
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
    const px = Math.sin(ball.rollPhase) * r * 0.32;
    const py = Math.cos(ball.rollPhase * 0.7) * r * 0.24;
    this.#drawPentagon(ctx, px, py, r * 0.35);
    this.#drawPentagon(ctx, px + r * 0.76, py - r * 0.35, r * 0.28);
    this.#drawPentagon(ctx, px - r * 0.76, py + r * 0.38, r * 0.28);
    this.#drawPentagon(ctx, px - r * 0.22, py - r * 0.78, r * 0.28);
    this.#drawPentagon(ctx, px + r * 0.25, py + r * 0.78, r * 0.28);
    ctx.restore();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.lineWidth = 1.6;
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
    const cam = this.camera;
    for (const pt of particles) {
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      const p = cam.project(pt.x, pt.y, pt.z);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      if (pt.kind === 'confetti') {
        ctx.rotate(pt.rot || 0);
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.size * 0.5 * p.scale, -pt.size * 0.28 * p.scale, pt.size * p.scale, pt.size * 0.56 * p.scale);
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * p.scale, 0, Math.PI * 2);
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
    ctx.fillStyle = 'rgba(7, 14, 26, 0.8)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 8);
    ctx.fill();
    ctx.stroke();

    const pad = 7;
    const pw = rw - pad * 2;
    const ph = rh - pad * 2;
    const px = rx + pad;
    const py = ry + pad;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.5, py);
    ctx.lineTo(px + pw * 0.5, py + ph);
    ctx.stroke();

    for (const p of match.players) {
      const nx = clamp((p.x - WORLD.left) / PITCH.width, 0, 1);
      const ny = clamp((p.y - WORLD.top) / PITCH.height, 0, 1);
      const club = p.team === 'home' ? match.homeClub : match.awayClub;
      ctx.fillStyle = p.isGK ? club.gkColor : club.primary;
      ctx.beginPath();
      ctx.arc(px + nx * pw, py + ny * ph, p.id === match.activePlayerId ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (p.id === match.activePlayerId) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    const bx = clamp((match.ball.x - WORLD.left) / PITCH.width, 0, 1);
    const by = clamp((match.ball.y - WORLD.top) / PITCH.height, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px + bx * pw, py + by * ph, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
