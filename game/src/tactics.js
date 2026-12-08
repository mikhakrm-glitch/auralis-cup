// Tactical positioning, off-ball runs, give-and-go movements, pressing triggers, and pass lane evaluation.

import { FORMATIONS, MENTALITIES, PITCH, WORLD } from './config.js';
import { clamp } from './physics.js';

export function computeFormationSpot(player, teamSide, formationId, mentalityId, ball, hasTeamPossession) {
  const formation = FORMATIONS[formationId] ?? FORMATIONS.diamond;
  const mentality = MENTALITIES[mentalityId] ?? MENTALITIES.balanced;
  const anchor = formation.anchors[player.slotIndex] ?? formation.anchors[0];

  const ballNormX = clamp((ball.x - WORLD.left) / PITCH.width, 0, 1);
  const ballNormY = clamp((ball.y - WORLD.top) / PITCH.height, 0, 1);

  let relX = anchor.x;
  let relY = anchor.y;

  if (player.isGK) {
    relX = 0.042 + (teamSide === 'home' ? ballNormX : 1 - ballNormX) * 0.04;
    relY = 0.5 + (ballNormY - 0.5) * 0.28;
  } else {
    const progress = teamSide === 'home' ? ballNormX : 1 - ballNormX;
    const shift = (progress - 0.45) * 0.34 + mentality.lineHeight + (hasTeamPossession ? 0.095 + mentality.attackShift : -0.05);
    relX = clamp(anchor.x + shift, 0.14, 0.91);
    relY = clamp(anchor.y + (ballNormY - 0.5) * 0.24, 0.1, 0.9);

    // Give-and-go sprint into attacking half-space right after passing
    if (hasTeamPossession && player.giveAndGoTimer > 0) {
      relX = clamp(relX + 0.18, 0.34, 0.94);
      relY = clamp(relY + (player.y < WORLD.centerY ? -0.07 : 0.07), 0.14, 0.86);
    } else if (hasTeamPossession && (player.role === 'ST' || player.role === 'CAM' || player.role === 'LW' || player.role === 'RW')) {
      relX = clamp(relX + 0.085, 0.28, 0.93);
      if (player.role === 'ST') {
        relY = clamp(0.5 + (ballNormY > 0.5 ? -0.15 : 0.15), 0.22, 0.78);
      }
    }
  }

  const worldX = teamSide === 'home'
    ? WORLD.left + relX * PITCH.width
    : WORLD.right - relX * PITCH.width;
  const worldY = WORLD.top + relY * PITCH.height;

  return { x: worldX, y: worldY };
}

export function findBestPassTarget(passer, teammates, opponents, aimX, aimY, preferLead = false) {
  let best = null;
  let bestScore = -Infinity;
  const aimMag = Math.hypot(aimX, aimY);
  const hasAim = aimMag > 0.1;
  const nx = hasAim ? aimX / aimMag : Math.cos(passer.facing);
  const ny = hasAim ? aimY / aimMag : Math.sin(passer.facing);
  const attackDir = passer.team === 'home' ? 1 : -1;

  for (const mate of teammates) {
    if (mate.id === passer.id) continue;
    const leadTime = preferLead || mate.giveAndGoTimer > 0 ? 0.45 : 0.22;
    const tx = clamp(mate.x + mate.vx * leadTime + (preferLead ? attackDir * 44 : 0), WORLD.left + 24, WORLD.right - 24);
    const ty = clamp(mate.y + mate.vy * leadTime, WORLD.top + 24, WORLD.bottom - 24);
    const dx = tx - passer.x;
    const dy = ty - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 42 || dist > 640) continue;

    const align = (dx / dist) * nx + (dy / dist) * ny;
    if (hasAim && align < 0.22) continue;

    let lanePenalty = 0;
    for (const opp of opponents) {
      const segDist = pointToSegmentDist(opp.x, opp.y, passer.x, passer.y, tx, ty);
      if (segDist < 28) lanePenalty += (28 - segDist) * 0.06;
    }

    const forwardBonus = ((tx - passer.x) * attackDir) / 400;
    const idealDistBonus = 1 - Math.abs(dist - 230) / 420;
    const runBonus = mate.giveAndGoTimer > 0 ? 0.45 : 0;
    const gkPenalty = mate.isGK ? -0.45 : 0;
    const score = align * 2.4 + idealDistBonus * 0.8 + forwardBonus * 0.72 + runBonus - lanePenalty + gkPenalty;

    if (score > bestScore) {
      bestScore = score;
      best = { player: mate, targetX: tx, targetY: ty, dist };
    }
  }
  return best;
}

export function findNearestInterceptor(players, team, ball, excludeId = null) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.team !== team || p.isGK || p.id === excludeId) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.001) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}
