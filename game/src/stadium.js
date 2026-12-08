// 2.5D Broadcast Estadio Auralis: projected striped pitch, regulation lines, tiered roofed stands, LED boards, and 3D rippling goals.

import { PITCH, WORLD } from './config.js';
import { CrowdController } from './crowd.js';

export class StadiumRenderer {
  constructor() {
    this.crowd = new CrowdController();
  }

  step(dt, match) {
    this.crowd.step(dt, match);
  }

  triggerGoalEruption(scoringTeam, clubColor, rng) {
    this.crowd.triggerGoalEruption(scoringTeam, clubColor, rng);
  }

  renderBase(ctx, camera, match) {
    // 1) Twilight stadium sky & tiered architectural bowl behind the pitch
    this.#drawStadiumBowl(ctx, camera, match);

    // 2) Living tiered crowd, giant waving flags, ultras flares & flashes
    this.crowd.render(ctx, camera, match);

    // 3) Cantilevered North roof canopy & glowing fascia floodlight strip
    this.#drawNorthRoofCanopy(ctx, camera, match);

    // 4) Projected 2.5D trapezoid emerald striped turf & apron
    this.#drawProjectedPitch(ctx, camera);

    // 5) Crisp regulation chalk markings projected onto trapezoid surface
    this.#drawPitchMarkings(ctx, camera);

    // 6) Perimeter LED advertising boards & supporter railing banners
    this.#drawLedBoards(ctx, camera, match);
    this.#drawSupporterBanners(ctx, camera, match);

    // 7) Vertical 3D fluttering corner flags
    this.#drawCornerFlags(ctx, camera, match.elapsedTime);
  }

  renderGoals(ctx, camera, match) {
    this.#drawGoal3D(ctx, camera, 'left', match.nets.left, match.homeClub.primary);
    this.#drawGoal3D(ctx, camera, 'right', match.nets.right, match.awayClub.primary);
  }

  renderFloodlightAtmosphere(ctx, camera, match) {
    ctx.save();
    const pylons = [
      { x: WORLD.left - 180, y: WORLD.top - 110, z: 145, tx: WORLD.left + 210, ty: WORLD.top + 170 },
      { x: WORLD.right + 180, y: WORLD.top - 110, z: 145, tx: WORLD.right - 210, ty: WORLD.top + 170 },
      { x: WORLD.left - 190, y: WORLD.bottom + 50, z: 120, tx: WORLD.left + 220, ty: WORLD.bottom - 160 },
      { x: WORLD.right + 190, y: WORLD.bottom + 50, z: 120, tx: WORLD.right - 220, ty: WORLD.bottom - 160 },
    ];
    const boost = match.crowdWave > 0.1 ? 0.12 : 0.07;

    for (const lamp of pylons) {
      const src = camera.project(lamp.x, lamp.y, lamp.z);
      const tgt = camera.project(lamp.tx, lamp.ty, 0);
      const rad = 360 * tgt.scale;

      // Volumetric twilight beam cone onto pitch
      const grad = ctx.createRadialGradient(src.x, src.y, 10, tgt.x, tgt.y, rad);
      grad.addColorStop(0, `rgba(255, 251, 232, ${boost * 2.1})`);
      grad.addColorStop(0.42, `rgba(219, 234, 254, ${boost})`);
      grad.addColorStop(1, 'rgba(219, 234, 254, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(tgt.x, tgt.y, rad, 0, Math.PI * 2);
      ctx.fill();

      // Steel pylon mast + glowing warm floodlight head
      const base = camera.project(lamp.x, lamp.y, 0);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 3 * src.scale;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(src.x, src.y);
      ctx.stroke();

      const flare = ctx.createRadialGradient(src.x, src.y, 2, src.x, src.y, 34 * src.scale);
      flare.addColorStop(0, 'rgba(255, 253, 235, 0.95)');
      flare.addColorStop(0.35, 'rgba(254, 240, 138, 0.42)');
      flare.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(src.x, src.y, 34 * src.scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  #fillQuad(ctx, camera, p1, p2, p3, p4, fillStyle, strokeStyle = null, lineWidth = 1) {
    const a = camera.project(p1[0], p1[1], p1[2] || 0);
    const b = camera.project(p2[0], p2[1], p2[2] || 0);
    const c = camera.project(p3[0], p3[1], p3[2] || 0);
    const d = camera.project(p4[0], p4[1], p4[2] || 0);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  #drawStadiumBowl(ctx, camera, match) {
    // North towering tiered stand concrete deck
    this.#fillQuad(
      ctx, camera,
      [WORLD.left - 90, WORLD.top - 134, 90],
      [WORLD.right + 90, WORLD.top - 134, 90],
      [WORLD.right + 90, WORLD.top - 30, 0],
      [WORLD.left - 90, WORLD.top - 30, 0],
      '#0e1a2e', 'rgba(255,255,255,0.08)', 1.2,
    );

    // Horizontal concrete riser lines on North grandstand
    for (let r = 1; r <= 5; r++) {
      const t = r / 6;
      const y = WORLD.top - 30 - t * 104;
      const z = t * 88;
      const a = camera.project(WORLD.left - 85, y, z);
      const b = camera.project(WORLD.right + 85, y, z);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // West & East behind-goal terraced stands
    this.#fillQuad(
      ctx, camera,
      [WORLD.left - 245, WORLD.top - 28, 46],
      [WORLD.left - 58, WORLD.top - 28, 0],
      [WORLD.left - 58, WORLD.bottom + 24, 0],
      [WORLD.left - 245, WORLD.bottom + 24, 46],
      '#0d182b', 'rgba(255,255,255,0.07)', 1,
    );
    this.#fillQuad(
      ctx, camera,
      [WORLD.right + 58, WORLD.top - 28, 0],
      [WORLD.right + 245, WORLD.top - 28, 46],
      [WORLD.right + 245, WORLD.bottom + 24, 46],
      [WORLD.right + 58, WORLD.bottom + 24, 0],
      '#0d182b', 'rgba(255,255,255,0.07)', 1,
    );

    // Dugouts along near south apron
    for (const dx of [WORLD.centerX - 180, WORLD.centerX + 70]) {
      this.#fillQuad(
        ctx, camera,
        [dx, WORLD.bottom + 14, 10],
        [dx + 110, WORLD.bottom + 14, 10],
        [dx + 110, WORLD.bottom + 30, 0],
        [dx, WORLD.bottom + 30, 0],
        'rgba(15, 23, 42, 0.9)', 'rgba(148, 163, 184, 0.35)', 1.2,
      );
    }

    // Center aisle staircase on North stand
    this.#fillQuad(
      ctx, camera,
      [WORLD.centerX - 16, WORLD.top - 134, 90],
      [WORLD.centerX + 16, WORLD.top - 134, 90],
      [WORLD.centerX + 16, WORLD.top - 30, 0],
      [WORLD.centerX - 16, WORLD.top - 30, 0],
      '#1e293b',
    );
  }

  #drawNorthRoofCanopy(ctx, camera, match) {
    // Sleek cantilevered stadium roof shadow & fascia above North stand
    this.#fillQuad(
      ctx, camera,
      [WORLD.left - 110, WORLD.top - 148, 128],
      [WORLD.right + 110, WORLD.top - 148, 128],
      [WORLD.right + 110, WORLD.top - 116, 98],
      [WORLD.left - 110, WORLD.top - 116, 98],
      '#091222', 'rgba(148, 163, 184, 0.24)', 1.5,
    );

    // Glowing roof LED light strip
    const l0 = camera.project(WORLD.left - 96, WORLD.top - 116, 97);
    const l1 = camera.project(WORLD.right + 96, WORLD.top - 116, 97);
    ctx.strokeStyle = match.phase === 'goal' ? '#fde047' : 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = match.phase === 'goal' ? 3.2 : 2;
    ctx.beginPath();
    ctx.moveTo(l0.x, l0.y);
    ctx.lineTo(l1.x, l1.y);
    ctx.stroke();
  }

  #drawProjectedPitch(ctx, camera) {
    // Outer dark emerald turf surround apron
    const padX = 56;
    const padY = 28;
    this.#fillQuad(
      ctx, camera,
      [WORLD.left - padX, WORLD.top - padY, 0],
      [WORLD.right + padX, WORLD.top - padY, 0],
      [WORLD.right + padX, WORLD.bottom + padY, 0],
      [WORLD.left - padX, WORLD.bottom + padY, 0],
      '#124b2c',
    );

    // 14 alternating mowed grass stripes projected cleanly in perspective
    const stripes = 14;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i++) {
      const x0 = WORLD.left + i * stripeW;
      const x1 = x0 + stripeW + 0.6;
      this.#fillQuad(
        ctx, camera,
        [x0, WORLD.top, 0],
        [x1, WORLD.top, 0],
        [x1, WORLD.bottom, 0],
        [x0, WORLD.bottom, 0],
        i % 2 === 0 ? '#1b7a43' : '#238c4e',
      );
    }

    // Subtle cross-cut stadium sheen bands
    const rows = 6;
    const rowH = PITCH.height / rows;
    for (let r = 0; r < rows; r += 2) {
      const y0 = WORLD.top + r * rowH;
      const y1 = y0 + rowH;
      this.#fillQuad(
        ctx, camera,
        [WORLD.left, y0, 0],
        [WORLD.right, y0, 0],
        [WORLD.right, y1, 0],
        [WORLD.left, y1, 0],
        'rgba(255, 255, 255, 0.028)',
      );
    }

    // Warm floodlit center-pitch luminance bloom
    const c = camera.project(WORLD.centerX, WORLD.centerY, 0);
    const bloom = ctx.createRadialGradient(c.x, c.y, 40, c.x, c.y, 520 * c.scale);
    bloom.addColorStop(0, 'rgba(255, 253, 232, 0.08)');
    bloom.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
    ctx.fillStyle = bloom;
    this.#fillQuad(
      ctx, camera,
      [WORLD.left, WORLD.top, 0],
      [WORLD.right, WORLD.top, 0],
      [WORLD.right, WORLD.bottom, 0],
      [WORLD.left, WORLD.bottom, 0],
      bloom,
    );
  }

  #drawPitchMarkings(ctx, camera) {
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 252, 250, 0.92)';
    ctx.fillStyle = 'rgba(248, 252, 250, 0.95)';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';

    const line = (x0, y0, x1, y1) => {
      const a = camera.project(x0, y0, 0);
      const b = camera.project(x1, y1, 0);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };

    const rect = (x, y, w, h) => {
      this.#fillQuad(ctx, camera, [x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0], null, 'rgba(248,252,250,0.92)', 2.5);
    };

    const arc = (cx, cy, r, a0, a1, steps = 32) => {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = a0 + (a1 - a0) * (i / steps);
        const p = camera.project(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    };

    const spot = (cx, cy, r = 4.2) => {
      const p = camera.project(cx, cy, 0);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * p.scale, r * p.scale * camera.yTilt, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    // Pitch touchlines & goal lines
    rect(WORLD.left, WORLD.top, PITCH.width, PITCH.height);

    // Halfway line, center circle, center spot
    line(WORLD.centerX, WORLD.top, WORLD.centerX, WORLD.bottom);
    arc(WORLD.centerX, WORLD.centerY, PITCH.centerCircleRadius, 0, Math.PI * 2, 48);
    spot(WORLD.centerX, WORLD.centerY, 5);

    // Penalty areas, 6-yard boxes, penalty spots, penalty arcs
    const paTop = WORLD.centerY - PITCH.penaltyAreaHeight * 0.5;
    const gaTop = WORLD.centerY - PITCH.goalAreaHeight * 0.5;
    rect(WORLD.left, paTop, PITCH.penaltyAreaWidth, PITCH.penaltyAreaHeight);
    rect(WORLD.left, gaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);
    spot(WORLD.left + PITCH.penaltySpotDist, WORLD.centerY);
    arc(WORLD.left + PITCH.penaltySpotDist, WORLD.centerY, 82, -0.76, 0.76, 20);

    rect(WORLD.right - PITCH.penaltyAreaWidth, paTop, PITCH.penaltyAreaWidth, PITCH.penaltyAreaHeight);
    rect(WORLD.right - PITCH.goalAreaWidth, gaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);
    spot(WORLD.right - PITCH.penaltySpotDist, WORLD.centerY);
    arc(WORLD.right - PITCH.penaltySpotDist, WORLD.centerY, 82, Math.PI - 0.76, Math.PI + 0.76, 20);

    // Corner arcs
    const cr = PITCH.cornerArcRadius;
    arc(WORLD.left, WORLD.top, cr, 0, Math.PI * 0.5, 10);
    arc(WORLD.right, WORLD.top, cr, Math.PI * 0.5, Math.PI, 10);
    arc(WORLD.right, WORLD.bottom, cr, Math.PI, Math.PI * 1.5, 10);
    arc(WORLD.left, WORLD.bottom, cr, Math.PI * 1.5, Math.PI * 2, 10);

    ctx.restore();
  }

  #drawLedBoards(ctx, camera, match) {
    const isGoal = match.phase === 'goal';
    const flash = Math.sin(match.elapsedTime * 15) > 0;
    const boardY = WORLD.top - 29;
    const boardH = 14;

    const bg = isGoal ? (flash ? '#f5b700' : '#0b1830') : '#0a1426';
    const border = isGoal ? '#fde047' : 'rgba(56, 189, 248, 0.45)';
    this.#fillQuad(
      ctx, camera,
      [WORLD.left - 18, boardY, boardH],
      [WORLD.right + 18, boardY, boardH],
      [WORLD.right + 18, boardY, 0],
      [WORLD.left - 18, boardY, 0],
      bg, border, 1.3,
    );

    // Crisp LED message text along far touchline board
    const mid = camera.project(WORLD.centerX, boardY, boardH * 0.5);
    const leftP = camera.project(WORLD.left, boardY, boardH * 0.5);
    const rightP = camera.project(WORLD.right, boardY, boardH * 0.5);

    ctx.save();
    ctx.beginPath();
    ctx.rect(leftP.x, mid.y - 9, rightP.x - leftP.x, 18);
    ctx.clip();

    const msg = isGoal && match.ledAlertText
      ? `  ★  ${match.ledAlertText}  ★  `
      : `  ESTADIO AURALIS  ·  ${match.homeClub.name.toUpperCase()} vs ${match.awayClub.name.toUpperCase()}  ·  AURALIS CUP  `;
    const scroll = (match.elapsedTime * (isGoal ? 130 : 42)) % 340;
    ctx.font = `900 ${Math.max(8, Math.round(9.5 * mid.scale))}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = isGoal ? (flash ? '#0b1322' : '#fde047') : '#7dd3fc';
    ctx.textBaseline = 'middle';
    for (let x = leftP.x - scroll; x < rightP.x + 340; x += 340) {
      ctx.fillText(msg, x, mid.y + 0.5);
    }
    ctx.restore();
  }

  #drawSupporterBanners(ctx, camera, match) {
    // Bold club banners flanking behind-goal railings
    this.#fillQuad(
      ctx, camera,
      [WORLD.left - 58, WORLD.top + 30, 12],
      [WORLD.left - 58, WORLD.goalTop - 18, 12],
      [WORLD.left - 58, WORLD.goalTop - 18, 0],
      [WORLD.left - 58, WORLD.top + 30, 0],
      match.homeClub.primary, 'rgba(255,255,255,0.4)', 1,
    );
    this.#fillQuad(
      ctx, camera,
      [WORLD.left - 58, WORLD.goalBottom + 18, 12],
      [WORLD.left - 58, WORLD.bottom - 30, 12],
      [WORLD.left - 58, WORLD.bottom - 30, 0],
      [WORLD.left - 58, WORLD.goalBottom + 18, 0],
      match.homeClub.primary, 'rgba(255,255,255,0.4)', 1,
    );
    this.#fillQuad(
      ctx, camera,
      [WORLD.right + 58, WORLD.top + 30, 12],
      [WORLD.right + 58, WORLD.goalTop - 18, 12],
      [WORLD.right + 58, WORLD.goalTop - 18, 0],
      [WORLD.right + 58, WORLD.top + 30, 0],
      match.awayClub.primary, 'rgba(255,255,255,0.4)', 1,
    );
    this.#fillQuad(
      ctx, camera,
      [WORLD.right + 58, WORLD.goalBottom + 18, 12],
      [WORLD.right + 58, WORLD.bottom - 30, 12],
      [WORLD.right + 58, WORLD.bottom - 30, 0],
      [WORLD.right + 58, WORLD.goalBottom + 18, 0],
      match.awayClub.primary, 'rgba(255,255,255,0.4)', 1,
    );
  }

  #drawCornerFlags(ctx, camera, elapsed) {
    const corners = [
      [WORLD.left, WORLD.top],
      [WORLD.right, WORLD.top],
      [WORLD.left, WORLD.bottom],
      [WORLD.right, WORLD.bottom],
    ];
    for (let i = 0; i < corners.length; i++) {
      const [cx, cy] = corners[i];
      const base = camera.project(cx, cy, 0);
      const top = camera.project(cx, cy, 24);
      const wave = Math.sin(elapsed * 7.5 + i * 1.3) * 3.2 * top.scale;

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(1.5, 2 * base.scale);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();

      ctx.fillStyle = '#f5b700';
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x + 12 * top.scale, top.y + 3 * top.scale + wave);
      ctx.lineTo(top.x, top.y + 7.5 * top.scale);
      ctx.closePath();
      ctx.fill();
    }
  }

  #drawGoal3D(ctx, camera, side, netState, accentColor) {
    const isLeft = side === 'left';
    const lineX = isLeft ? WORLD.left : WORLD.right;
    const dir = isLeft ? -1 : 1;
    const depth = PITCH.goalDepth;
    const height = PITCH.goalHeight;
    const topY = WORLD.goalTop;
    const botY = WORLD.goalBottom;
    const bulge = netState.bulge;
    const impactY = netState.impactY;
    const impactZ = netState.impactZ;

    const deform = (xNorm, yPos, zPos) => {
      const dy = Math.abs(yPos - impactY) / (PITCH.goalWidth * 0.65);
      const dz = Math.abs(zPos - impactZ) / (height * 0.9);
      const falloff = Math.max(0, 1 - Math.hypot(dy, dz * 0.7));
      return dir * bulge * falloff * xNorm * 1.15;
    };

    ctx.save();

    // Ground shadow inside the goal frame
    this.#fillQuad(
      ctx, camera,
      [lineX, topY, 0],
      [lineX + dir * depth, topY, 0],
      [lineX + dir * depth, botY, 0],
      [lineX, botY, 0],
      'rgba(4, 16, 10, 0.34)',
    );

    // 3D Back Net Mesh (vertical & horizontal strands with spring ripple!)
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.48)';
    ctx.lineWidth = 1.15;
    const ySteps = 10;
    const zSteps = 6;
    const xSteps = 4;

    // Back wall horizontal strands
    for (let zi = 0; zi <= zSteps; zi++) {
      const z = (zi / zSteps) * height;
      const backDepth = depth * (1 - (zi / zSteps) * 0.2);
      ctx.beginPath();
      for (let yi = 0; yi <= ySteps; yi++) {
        const y = topY + (yi / ySteps) * PITCH.goalWidth;
        const p = camera.project(lineX + dir * backDepth + deform(1, y, z), y, z);
        if (yi === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    // Back wall vertical strands
    for (let yi = 0; yi <= ySteps; yi++) {
      const y = topY + (yi / ySteps) * PITCH.goalWidth;
      ctx.beginPath();
      for (let zi = 0; zi <= zSteps; zi++) {
        const z = (zi / zSteps) * height;
        const backDepth = depth * (1 - (zi / zSteps) * 0.2);
        const p = camera.project(lineX + dir * backDepth + deform(1, y, z), y, z);
        if (zi === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    // Roof net strands connecting crossbar to top-back bar
    for (let yi = 0; yi <= ySteps; yi++) {
      const y = topY + (yi / ySteps) * PITCH.goalWidth;
      const f = camera.project(lineX, y, height);
      const b = camera.project(lineX + dir * depth * 0.8 + deform(0.9, y, height), y, height);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (let xi = 1; xi < xSteps; xi++) {
      const xn = xi / xSteps;
      ctx.beginPath();
      for (let yi = 0; yi <= ySteps; yi++) {
        const y = topY + (yi / ySteps) * PITCH.goalWidth;
        const p = camera.project(lineX + dir * depth * 0.8 * xn + deform(xn, y, height), y, height);
        if (yi === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    // Side nets (top side & bottom side)
    for (const sy of [topY, botY]) {
      for (let zi = 1; zi < zSteps; zi++) {
        const z = (zi / zSteps) * height;
        const backDepth = depth * (1 - (zi / zSteps) * 0.2);
        const f = camera.project(lineX, sy, z);
        const b = camera.project(lineX + dir * backDepth, sy, z);
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Club-colored rear stanchion bar
    const bt0 = camera.project(lineX + dir * depth * 0.8, topY, height);
    const bt1 = camera.project(lineX + dir * depth * 0.8, botY, height);
    const bb0 = camera.project(lineX + dir * depth, topY, 0);
    const bb1 = camera.project(lineX + dir * depth, botY, 0);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(bb0.x, bb0.y);
    ctx.lineTo(bt0.x, bt0.y);
    ctx.lineTo(bt1.x, bt1.y);
    ctx.lineTo(bb1.x, bb1.y);
    ctx.stroke();

    // Metallic white 3D front posts, elevated crossbar, and side supports
    const fp0 = camera.project(lineX, topY, 0);
    const fc0 = camera.project(lineX, topY, height);
    const fc1 = camera.project(lineX, botY, height);
    const fp1 = camera.project(lineX, botY, 0);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Top & bottom side roof arms
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(fc0.x, fc0.y);
    ctx.lineTo(bt0.x, bt0.y);
    ctx.moveTo(fc1.x, fc1.y);
    ctx.lineTo(bt1.x, bt1.y);
    ctx.stroke();

    // Crisp bright front goalposts & crossbar
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(fp0.x, fp0.y);
    ctx.lineTo(fc0.x, fc0.y);
    ctx.lineTo(fc1.x, fc1.y);
    ctx.lineTo(fp1.x, fp1.y);
    ctx.stroke();

    ctx.restore();
  }
}
