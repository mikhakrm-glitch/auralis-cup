// Procedural Estadio Auralis stadium: mowed striped pitch, markings, 3D rippling goals, animated stands, LED boards, floodlights.

import { PITCH, WORLD } from './config.js';
import { createSeededRng } from './random.js';

export class StadiumRenderer {
  constructor() {
    this.pitchCache = null;
    this.spectators = [];
    this.banners = [];
    this.#buildSpectators();
  }

  #buildSpectators() {
    const rng = createSeededRng(4207);
    const skinTones = ['#f3d2b3', '#e0ac69', '#c68642', '#8d5524', '#f1c27d'];
    const neutralClothes = ['#334155', '#475569', '#64748b', '#1e293b', '#e2e8f0'];

    const addStand = (x0, y0, x1, y1, rows, cols, side, section) => {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const u = (c + 0.5 + rng.range(-0.22, 0.22)) / cols;
          const v = (r + 0.5 + rng.range(-0.18, 0.18)) / rows;
          const x = x0 + (x1 - x0) * u;
          const y = y0 + (y1 - y0) * v;
          const loyaltyRoll = rng.next();
          const allegiance = loyaltyRoll < 0.44
            ? (side === 'home' ? 'home' : 'away')
            : loyaltyRoll < 0.68
              ? (side === 'home' ? 'away' : 'home')
              : 'neutral';
          this.spectators.push({
            x,
            y,
            row: r,
            section,
            allegiance,
            skin: rng.pick(skinTones),
            neutral: rng.pick(neutralClothes),
            phase: rng.range(0, Math.PI * 2),
            hasScarf: rng.next() < 0.24,
            waveOffset: (x / WORLD.width) * 4.5 + (y / WORLD.height) * 1.8,
          });
        }
      }
    };

    // North & South main stands
    addStand(WORLD.left - 36, 12, WORLD.centerX - 18, WORLD.top - 34, 4, 38, 'home', 'north');
    addStand(WORLD.centerX + 18, 12, WORLD.right + 36, WORLD.top - 34, 4, 38, 'away', 'north');
    addStand(WORLD.left - 36, WORLD.bottom + 34, WORLD.centerX - 18, WORLD.height - 12, 4, 38, 'home', 'south');
    addStand(WORLD.centerX + 18, WORLD.bottom + 34, WORLD.right + 36, WORLD.height - 12, 4, 38, 'away', 'south');

    // Deep multi-tier behind-goal terraces (West = Home End, East = Away End) filling full 16:9 width
    addStand(14, WORLD.top - 10, WORLD.left - 66, WORLD.bottom + 10, 28, 6, 'home', 'west');
    addStand(WORLD.right + 66, WORLD.top - 10, WORLD.width - 14, WORLD.bottom + 10, 28, 6, 'away', 'east');
  }

  #ensurePitchCache() {
    if (this.pitchCache) return this.pitchCache;
    const canvas = document.createElement('canvas');
    canvas.width = WORLD.width;
    canvas.height = WORLD.height;
    const ctx = canvas.getContext('2d');

    // Deep stadium bowl concrete deck
    const bowlGrad = ctx.createRadialGradient(
      WORLD.centerX,
      WORLD.centerY,
      PITCH.height * 0.45,
      WORLD.centerX,
      WORLD.centerY,
      WORLD.width * 0.65,
    );
    bowlGrad.addColorStop(0, '#132033');
    bowlGrad.addColorStop(1, '#080e19');
    ctx.fillStyle = bowlGrad;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Concrete stand tiers
    this.#drawStandStructure(ctx);

    // Dark emerald turf apron surrounding the regulation pitch
    const apronPad = 24;
    ctx.fillStyle = '#144c2e';
    ctx.fillRect(
      WORLD.left - apronPad,
      WORLD.top - apronPad,
      PITCH.width + apronPad * 2,
      PITCH.height + apronPad * 2,
    );

    // Alternating mowed grass stripes on regulation pitch
    const stripeCount = 14;
    const stripeW = PITCH.width / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1d7642' : '#22844b';
      ctx.fillRect(WORLD.left + i * stripeW, WORLD.top, stripeW + 0.5, PITCH.height);
    }

    // Subtle horizontal cross-cut sheen for authentic stadium turf
    const rowStripes = 8;
    const rowH = PITCH.height / rowStripes;
    for (let r = 0; r < rowStripes; r++) {
      if (r % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.024)';
        ctx.fillRect(WORLD.left, WORLD.top + r * rowH, PITCH.width, rowH);
      }
    }

    // Subtle grass grain texture
    const rng = createSeededRng(909);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
    for (let i = 0; i < 2400; i++) {
      const gx = WORLD.left + rng.next() * PITCH.width;
      const gy = WORLD.top + rng.next() * PITCH.height;
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Subtle goalmouth turf wear
    for (const gx of [WORLD.left + 22, WORLD.right - 22]) {
      const wear = ctx.createRadialGradient(gx, WORLD.centerY, 8, gx, WORLD.centerY, 64);
      wear.addColorStop(0, 'rgba(130, 114, 72, 0.16)');
      wear.addColorStop(1, 'rgba(130, 114, 72, 0)');
      ctx.fillStyle = wear;
      ctx.beginPath();
      ctx.arc(gx, WORLD.centerY, 64, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp regulation pitch chalk markings
    this.#drawPitchLines(ctx);

    // Technical area dugouts at south touchline
    this.#drawDugouts(ctx);

    this.pitchCache = canvas;
    return canvas;
  }

  #drawStandStructure(ctx) {
    // Tiered seating decks on all four sides
    ctx.fillStyle = '#0e192b';
    ctx.fillRect(WORLD.left - 44, 6, PITCH.width + 88, WORLD.top - 34);
    ctx.fillRect(WORLD.left - 44, WORLD.bottom + 28, PITCH.width + 88, WORLD.height - WORLD.bottom - 34);
    ctx.fillRect(6, WORLD.top - 14, WORLD.left - 64, PITCH.height + 28);
    ctx.fillRect(WORLD.right + 58, WORLD.top - 14, WORLD.width - WORLD.right - 64, PITCH.height + 28);

    // Tier concrete step lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 4; i++) {
      const yN = 10 + i * 20;
      ctx.beginPath();
      ctx.moveTo(WORLD.left - 40, yN);
      ctx.lineTo(WORLD.right + 40, yN);
      ctx.stroke();

      const yS = WORLD.bottom + 30 + i * 20;
      ctx.beginPath();
      ctx.moveTo(WORLD.left - 40, yS);
      ctx.lineTo(WORLD.right + 40, yS);
      ctx.stroke();
    }

    // Vertical terrace tiers on East & West ends
    for (let c = 1; c <= 5; c++) {
      const xW = 12 + c * 28;
      ctx.beginPath();
      ctx.moveTo(xW, WORLD.top - 10);
      ctx.lineTo(xW, WORLD.bottom + 10);
      ctx.stroke();

      const xE = WORLD.width - 12 - c * 28;
      ctx.beginPath();
      ctx.moveTo(xE, WORLD.top - 10);
      ctx.lineTo(xE, WORLD.bottom + 10);
      ctx.stroke();
    }

    // Center aisle walkways and behind-goal vomitories
    ctx.fillStyle = '#1b283d';
    ctx.fillRect(WORLD.centerX - 10, 6, 20, WORLD.top - 34);
    ctx.fillRect(WORLD.centerX - 10, WORLD.bottom + 28, 20, WORLD.height - WORLD.bottom - 34);
    ctx.fillRect(6, WORLD.centerY - 12, WORLD.left - 64, 24);
    ctx.fillRect(WORLD.right + 58, WORLD.centerY - 12, WORLD.width - WORLD.right - 64, 24);

    // Corner concrete floodlight bases
    ctx.fillStyle = '#162338';
    ctx.fillRect(6, 6, WORLD.left - 56, WORLD.top - 28);
    ctx.fillRect(WORLD.right + 50, 6, WORLD.width - WORLD.right - 56, WORLD.top - 28);
    ctx.fillRect(6, WORLD.bottom + 22, WORLD.left - 56, WORLD.height - WORLD.bottom - 28);
    ctx.fillRect(WORLD.right + 50, WORLD.bottom + 22, WORLD.width - WORLD.right - 56, WORLD.height - WORLD.bottom - 28);
  }

  #drawPitchLines(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 252, 250, 0.88)';
    ctx.fillStyle = 'rgba(248, 252, 250, 0.92)';
    ctx.lineWidth = 3;

    // Outer boundary
    ctx.strokeRect(WORLD.left, WORLD.top, PITCH.width, PITCH.height);

    // Halfway line & center circle
    ctx.beginPath();
    ctx.moveTo(WORLD.centerX, WORLD.top);
    ctx.lineTo(WORLD.centerX, WORLD.bottom);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(WORLD.centerX, WORLD.centerY, PITCH.centerCircleRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(WORLD.centerX, WORLD.centerY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Left penalty area, goal area, spot & arc
    const paTop = WORLD.centerY - PITCH.penaltyAreaHeight * 0.5;
    const gaTop = WORLD.centerY - PITCH.goalAreaHeight * 0.5;
    ctx.strokeRect(WORLD.left, paTop, PITCH.penaltyAreaWidth, PITCH.penaltyAreaHeight);
    ctx.strokeRect(WORLD.left, gaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);
    ctx.beginPath();
    ctx.arc(WORLD.left + PITCH.penaltySpotDist, WORLD.centerY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(WORLD.left + PITCH.penaltySpotDist, WORLD.centerY, 82, -0.76, 0.76);
    ctx.stroke();

    // Right penalty area, goal area, spot & arc
    ctx.strokeRect(WORLD.right - PITCH.penaltyAreaWidth, paTop, PITCH.penaltyAreaWidth, PITCH.penaltyAreaHeight);
    ctx.strokeRect(WORLD.right - PITCH.goalAreaWidth, gaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);
    ctx.beginPath();
    ctx.arc(WORLD.right - PITCH.penaltySpotDist, WORLD.centerY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(WORLD.right - PITCH.penaltySpotDist, WORLD.centerY, 82, Math.PI - 0.76, Math.PI + 0.76);
    ctx.stroke();

    // Four corner arcs
    const r = PITCH.cornerArcRadius;
    ctx.beginPath();
    ctx.arc(WORLD.left, WORLD.top, r, 0, Math.PI * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(WORLD.right, WORLD.top, r, Math.PI * 0.5, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(WORLD.right, WORLD.bottom, r, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(WORLD.left, WORLD.bottom, r, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();

    // Subtle pitch-side turf emblem at midfield apron
    ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.textAlign = 'center';
    ctx.fillText('ESTADIO AURALIS', WORLD.centerX, WORLD.top - 8);
    ctx.restore();
  }

  #drawDugouts(ctx) {
    for (const dx of [WORLD.centerX - 165, WORLD.centerX + 55]) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(dx, WORLD.bottom + 8, 110, 14);
      ctx.strokeRect(dx, WORLD.bottom + 8, 110, 14);
    }
  }

  renderBase(ctx, match) {
    const cache = this.#ensurePitchCache();
    ctx.drawImage(cache, 0, 0);

    // Animated stadium crowd reacting to excitement & goal Mexican wave
    this.#drawSpectators(ctx, match);

    // Supporter railing banners behind both goals
    this.#drawSupporterBanners(ctx, match);

    // Animated perimeter LED boards
    this.#drawLedBoards(ctx, match);

    // Fluttering corner flags
    this.#drawCornerFlags(ctx, match.elapsedTime);
  }

  #drawSupporterBanners(ctx, match) {
    ctx.save();
    // West Home End vertical railing banner
    const drawEndBanner = (x, color, textColor, label) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, WORLD.top + 60, 12, 185);
      ctx.fillRect(x, WORLD.bottom - 245, 12, 185);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, WORLD.top + 60, 12, 185);
      ctx.strokeRect(x, WORLD.bottom - 245, 12, 185);

      ctx.font = '900 8px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const cy of [WORLD.top + 152, WORLD.bottom - 152]) {
        ctx.save();
        ctx.translate(x + 6, cy);
        ctx.rotate(-Math.PI * 0.5);
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
    };

    drawEndBanner(WORLD.left - 62, match.homeClub.primary, match.homeClub.secondary, `${match.homeClub.name.toUpperCase()} ULTRAS`);
    drawEndBanner(WORLD.right + 50, match.awayClub.primary, match.awayClub.secondary, `${match.awayClub.name.toUpperCase()} END`);
    ctx.restore();
  }

  renderGoals(ctx, match) {
    this.#drawGoal(ctx, 'left', match.nets.left, match.homeClub.primary);
    this.#drawGoal(ctx, 'right', match.nets.right, match.awayClub.primary);
  }

  renderFloodlightAtmosphere(ctx, match) {
    ctx.save();
    const corners = [
      { x: 18, y: 18, tx: WORLD.left + 210, ty: WORLD.top + 170 },
      { x: WORLD.width - 18, y: 18, tx: WORLD.right - 210, ty: WORLD.top + 170 },
      { x: 18, y: WORLD.height - 18, tx: WORLD.left + 210, ty: WORLD.bottom - 170 },
      { x: WORLD.width - 18, y: WORLD.height - 18, tx: WORLD.right - 210, ty: WORLD.bottom - 170 },
    ];

    const boost = match.crowdWave > 0.1 ? 0.11 : 0.065;
    for (const lamp of corners) {
      const grad = ctx.createRadialGradient(lamp.x, lamp.y, 12, lamp.tx, lamp.ty, 460);
      grad.addColorStop(0, `rgba(255, 249, 224, ${boost * 1.9})`);
      grad.addColorStop(0.45, `rgba(219, 234, 254, ${boost})`);
      grad.addColorStop(1, 'rgba(219, 234, 254, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lamp.tx, lamp.ty, 460, 0, Math.PI * 2);
      ctx.fill();

      // Floodlight tower housing bulb cluster
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  #drawSpectators(ctx, match) {
    const t = match.elapsedTime;
    const excitement = match.crowdExcitement;
    const wave = match.crowdWave;
    const homeCol = match.homeClub.primary;
    const awayCol = match.awayClub.primary;

    for (let i = 0; i < this.spectators.length; i++) {
      const fan = this.spectators[i];
      const wavePulse = wave > 0 ? Math.max(0, Math.sin(t * 11 - fan.waveOffset)) * wave * 7.5 : 0;
      const bounce = Math.abs(Math.sin(t * (3.2 + excitement * 5.2) + fan.phase)) * (1.2 + excitement * 3.4) + wavePulse;

      const drawX = fan.x;
      const drawY = fan.y - bounce;

      const shirt = fan.allegiance === 'home'
        ? homeCol
        : fan.allegiance === 'away'
          ? awayCol
          : fan.neutral;

      // Body / jersey
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.ellipse(drawX, drawY + 2, 5.2, 4.0, 0, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.fillStyle = fan.skin;
      ctx.beginPath();
      ctx.arc(drawX, drawY - 2.6, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Raised scarf/flag during excitement or goals
      if (fan.hasScarf && (excitement > 0.55 || wave > 0.08)) {
        const sway = Math.sin(t * 12 + fan.phase) * 3.5;
        ctx.strokeStyle = shirt;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(drawX - 4, drawY - 5);
        ctx.lineTo(drawX + 4 + sway, drawY - 8 - wavePulse * 0.4);
        ctx.stroke();
      }
    }
  }

  #drawLedBoards(ctx, match) {
    const isGoalAlert = match.phase === 'goal' || match.ledAlertTimer > 0;
    const flash = Math.sin(match.elapsedTime * 14) > 0;
    const stripYTop = WORLD.top - 29;
    const stripYBot = WORLD.bottom + 24;
    const stripH = 10;

    for (const y of [stripYTop, stripYBot]) {
      ctx.fillStyle = isGoalAlert && match.phase === 'goal'
        ? (flash ? '#f5b700' : '#0b1930')
        : '#0b1629';
      ctx.fillRect(WORLD.left - 8, y, PITCH.width + 16, stripH);

      ctx.strokeStyle = isGoalAlert && match.phase === 'goal'
        ? '#fde047'
        : 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(WORLD.left - 8, y, PITCH.width + 16, stripH);

      ctx.save();
      ctx.beginPath();
      ctx.rect(WORLD.left - 6, y, PITCH.width + 12, stripH);
      ctx.clip();

      const msg = isGoalAlert && match.ledAlertText
        ? `   ★   ${match.ledAlertText}   ★   `
        : `   ESTADIO AURALIS  ·  ${match.homeClub.name.toUpperCase()} vs ${match.awayClub.name.toUpperCase()}  ·  AURALIS CUP MATCHDAY   `;
      const scroll = (match.elapsedTime * (match.phase === 'goal' ? 140 : 48)) % 420;
      ctx.font = '800 8px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = isGoalAlert && match.phase === 'goal'
        ? (flash ? '#0b1322' : '#fde047')
        : '#7dd3fc';
      ctx.textBaseline = 'middle';
      for (let x = WORLD.left - scroll; x < WORLD.right + 420; x += 420) {
        ctx.fillText(msg, x, y + stripH * 0.54);
      }
      ctx.restore();
    }
  }

  #drawCornerFlags(ctx, elapsed) {
    const corners = [
      { x: WORLD.left, y: WORLD.top },
      { x: WORLD.right, y: WORLD.top },
      { x: WORLD.left, y: WORLD.bottom },
      { x: WORLD.right, y: WORLD.bottom },
    ];
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      const wave = Math.sin(elapsed * 7 + i * 1.4) * 3;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x, c.y - 16);
      ctx.stroke();

      ctx.fillStyle = '#f5b700';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 16);
      ctx.lineTo(c.x + 11, c.y - 13 + wave);
      ctx.lineTo(c.x, c.y - 9);
      ctx.closePath();
      ctx.fill();
    }
  }

  #drawGoal(ctx, side, netState, accentColor) {
    const isLeft = side === 'left';
    const lineX = isLeft ? WORLD.left : WORLD.right;
    const dir = isLeft ? -1 : 1;
    const depth = PITCH.goalDepth;
    const lift = 22; // 2.5D vertical crossbar offset
    const bulge = netState.bulge;
    const impactY = netState.impactY;

    const topY = WORLD.goalTop;
    const botY = WORLD.goalBottom;

    ctx.save();

    // Shadow inside goal mouth and crisp turf drop shadow for the 3D frame
    ctx.fillStyle = 'rgba(4, 14, 10, 0.36)';
    ctx.fillRect(
      isLeft ? lineX - depth : lineX,
      topY,
      depth,
      PITCH.goalWidth,
    );

    // Subtle crossbar/post shadow projected onto the grass
    ctx.strokeStyle = 'rgba(4, 12, 8, 0.28)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(lineX + dir * 6, topY + 6);
    ctx.lineTo(lineX + dir * 6, botY + 6);
    ctx.stroke();

    // Spring-deformed white net mesh
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.5)';
    ctx.lineWidth = 1.25;

    const rows = 10;
    const cols = 6;
    const deformAt = (xNorm, yPos) => {
      const distY = Math.abs(yPos - impactY);
      const yFactor = Math.max(0, 1 - distY / (PITCH.goalWidth * 0.68));
      return dir * bulge * yFactor * xNorm * 1.05;
    };

    // Horizontal net strands (from front line to back stanchion)
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const yBase = topY + PITCH.goalWidth * t;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const cn = c / cols;
        const x = lineX + dir * depth * cn + deformAt(cn, yBase);
        const y = yBase - lift * (1 - cn * 0.45);
        if (c === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Vertical net strands
    for (let c = 1; c <= cols; c++) {
      const cn = c / cols;
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) {
        const t = r / rows;
        const yBase = topY + PITCH.goalWidth * t;
        const x = lineX + dir * depth * cn + deformAt(cn, yBase);
        const y = yBase - lift * (1 - cn * 0.45);
        if (r === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Back stanchion support frame
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(lineX + dir * depth, topY - lift * 0.55);
    ctx.lineTo(lineX + dir * depth, botY - lift * 0.55);
    ctx.stroke();

    // Metallic white goalposts and elevated crossbar
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Top & bottom side roof bars
    ctx.beginPath();
    ctx.moveTo(lineX, topY - lift);
    ctx.lineTo(lineX + dir * depth, topY - lift * 0.55);
    ctx.lineTo(lineX + dir * depth, topY);
    ctx.moveTo(lineX, botY - lift);
    ctx.lineTo(lineX + dir * depth, botY - lift * 0.55);
    ctx.lineTo(lineX + dir * depth, botY);
    ctx.stroke();

    // Front posts & crossbar (brightest)
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(lineX, topY);
    ctx.lineTo(lineX, topY - lift);
    ctx.lineTo(lineX, botY - lift);
    ctx.lineTo(lineX, botY);
    ctx.stroke();

    // Ground post base discs
    ctx.fillStyle = '#ffffff';
    for (const py of [topY, botY]) {
      ctx.beginPath();
      ctx.arc(lineX, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
