// Tactical 6v6 soccer AI: formation positioning, off-ball runs, pressing triggers, passing, shooting, and GK diving.

import { DIFFICULTIES, FORMATIONS, MENTALITIES, PITCH, PHYSICS, WORLD } from './config.js';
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
    const attackDir = teamSide === 'home' ? 1 : -1;
    const progress = teamSide === 'home' ? ballNormX : 1 - ballNormX;
    const shift = (progress - 0.45) * 0.34 + mentality.lineHeight + (hasTeamPossession ? 0.09 + mentality.attackShift : -0.05);
    relX = clamp(anchor.x + shift, 0.14, 0.91);
    relY = clamp(anchor.y + (ballNormY - 0.5) * 0.24, 0.1, 0.9);

    // Striker and wide midfielders make diagonal runs into open half-spaces when team has the ball
    if (hasTeamPossession && (player.role === 'ST' || player.role === 'CAM' || player.role === 'LW' || player.role === 'RW')) {
      relX = clamp(relX + 0.08, 0.28, 0.93);
      if (player.role === 'ST') {
        relY = clamp(0.5 + (ballNormY > 0.5 ? -0.14 : 0.14), 0.22, 0.78);
      }
    }
    if (attackDir === -1) {
      // Handled via mirror below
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
    const leadTime = preferLead ? 0.45 : 0.22;
    const tx = clamp(mate.x + mate.vx * leadTime + (preferLead ? attackDir * 44 : 0), WORLD.left + 24, WORLD.right - 24);
    const ty = clamp(mate.y + mate.vy * leadTime, WORLD.top + 24, WORLD.bottom - 24);
    const dx = tx - passer.x;
    const dy = ty - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 42 || dist > 640) continue;

    const align = (dx / dist) * nx + (dy / dist) * ny;
    if (hasAim && align < 0.25) continue;

    // Penalize passing lane blocked by opponents
    let lanePenalty = 0;
    for (const opp of opponents) {
      const segDist = pointToSegmentDist(opp.x, opp.y, passer.x, passer.y, tx, ty);
      if (segDist < 28) lanePenalty += (28 - segDist) * 0.06;
    }

    const forwardBonus = ((tx - passer.x) * attackDir) / 420;
    const idealDistBonus = 1 - Math.abs(dist - 230) / 420;
    const gkPenalty = mate.isGK ? -0.45 : 0;
    const score = align * 2.4 + idealDistBonus * 0.8 + forwardBonus * 0.7 - lanePenalty + gkPenalty;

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

export function updateGoalkeeperAI(gk, match, dt) {
  const { ball } = match;
  const diff = DIFFICULTIES[match.difficulty] ?? DIFFICULTIES.pro;
  const goalX = gk.team === 'home' ? WORLD.left + 16 : WORLD.right - 16;
  const attackDir = gk.team === 'home' ? 1 : -1;

  // If keeper holds ball, wait briefly then distribute to open outfielder
  if (ball.ownerId === gk.id) {
    gk.aiDecisionTimer -= dt;
    gk.vx *= 0.8;
    gk.vy *= 0.8;
    gk.facing = gk.team === 'home' ? 0 : Math.PI;
    if (gk.aiDecisionTimer <= 0) {
      const teammates = match.players.filter((p) => p.team === gk.team && !p.isGK);
      const opponents = match.players.filter((p) => p.team !== gk.team);
      const target = findBestPassTarget(gk, teammates, opponents, attackDir, (match.rng.next() - 0.5) * 0.7, true);
      if (target) {
        match.executePass(gk, target.targetX, target.targetY, 0.58, target.player.id, true);
      } else {
        match.executeLoftCross(gk, attackDir, (match.rng.next() - 0.5) * 0.5);
      }
      gk.aiDecisionTimer = 0.55;
    }
    return;
  }

  // Handle active dive animation
  if (gk.diveTimer > 0) {
    gk.diveTimer = Math.max(0, gk.diveTimer - dt);
    gk.x += gk.vx * dt;
    gk.y += gk.vy * dt;
    gk.vx *= 0.92;
    gk.vy *= 0.92;
    gk.y = clamp(gk.y, WORLD.goalTop - 16, WORLD.goalBottom + 16);
    return;
  }

  // Detect incoming shot toward keeper's goal
  const headingToGoal = (gk.team === 'home' && ball.vx < -170) || (gk.team === 'away' && ball.vx > 170);
  const distToGoalX = Math.abs(ball.x - goalX);
  if (headingToGoal && distToGoalX < 380 && ball.ownerId === null) {
    const timeToLine = distToGoalX / Math.max(120, Math.abs(ball.vx));
    const predY = clamp(ball.y + ball.vy * timeToLine, WORLD.goalTop + 8, WORLD.goalBottom - 8);
    const dy = predY - gk.y;
    if (Math.abs(dy) > 22 && timeToLine < 0.58) {
      gk.diveTimer = 0.42;
      gk.diveDir = dy >= 0 ? 1 : -1;
      const diveSpeed = (245 + diff.gkReflex * 145) * gk.pace;
      gk.vx = attackDir * 32;
      gk.vy = gk.diveDir * diveSpeed;
      gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
      return;
    }
  }

  // Bisector positioning between ball and goal center
  const clampedBallY = clamp(ball.y, WORLD.goalTop - 65, WORLD.goalBottom + 65);
  const targetY = clamp(WORLD.centerY + (clampedBallY - WORLD.centerY) * 0.62, WORLD.goalTop + 18, WORLD.goalBottom - 18);
  const sweepOut = distToGoalX < 250 && Math.abs(ball.y - WORLD.centerY) < 170 ? 34 : 10;
  const targetX = gk.team === 'home' ? WORLD.left + 18 + sweepOut : WORLD.right - 18 - sweepOut;

  movePlayerToward(gk, targetX, targetY, false, dt, 0.96);
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
}

export function updateOutfieldAI(player, match, dt, isHumanControlled, isSecondManPress) {
  if (isHumanControlled) return;

  const { ball, players } = match;
  const diff = DIFFICULTIES[match.difficulty] ?? DIFFICULTIES.pro;
  const teamSide = player.team;
  const attackDir = teamSide === 'home' ? 1 : -1;
  const enemyGoalX = teamSide === 'home' ? WORLD.right : WORLD.left;
  const mentalityId = teamSide === 'home' ? match.homeMentality : match.awayMentality;
  const formationId = teamSide === 'home' ? match.homeFormation : match.awayFormation;
  const owner = ball.ownerId !== null ? players.find((p) => p.id === ball.ownerId) : null;
  const teamHasBall = owner ? owner.team === teamSide : ball.lastTouchTeam === teamSide;

  // 1) AI with the ball: decide whether to shoot, pass, loft cross, or dribble into space
  if (ball.ownerId === player.id) {
    player.aiDecisionTimer -= dt;
    const distToEnemyGoal = Math.hypot(enemyGoalX - player.x, WORLD.centerY - player.y);
    const teammates = players.filter((p) => p.team === teamSide);
    const opponents = players.filter((p) => p.team !== teamSide);

    // Count nearby defenders pressing
    let nearestOppDist = Infinity;
    let nearestOpp = null;
    for (const opp of opponents) {
      const d = Math.hypot(opp.x - player.x, opp.y - player.y);
      if (d < nearestOppDist) {
        nearestOppDist = d;
        nearestOpp = opp;
      }
    }

    if (player.aiDecisionTimer <= 0) {
      // Check if an opponent is directly blocking the shooting lane
      const shotLaneBlocked = opponents.some((opp) =>
        !opp.isGK && pointToSegmentDist(opp.x, opp.y, player.x, player.y, enemyGoalX, WORLD.centerY) < 26,
      );

      // Rising shot opportunity inside or near the box when lane is clear
      if (distToEnemyGoal < 265 && Math.abs(player.y - WORLD.centerY) < 175 && !shotLaneBlocked) {
        const cornerY = player.y < WORLD.centerY ? WORLD.goalBottom - 28 : WORLD.goalTop + 28;
        const aimDx = enemyGoalX - player.x;
        const aimDy = cornerY - player.y + (match.rng.next() - 0.5) * (1 - diff.shotSkill) * 78;
        const power = clamp(0.58 + (distToEnemyGoal / 380) * 0.32, 0.52, 0.88);
        match.executeShot(player, aimDx, aimDy, power);
        player.aiDecisionTimer = diff.reaction + 0.85;
        return;
      }

      // Shape a passing move when pressed, lane is blocked, or a teammate makes a forward run
      const passOption = findBestPassTarget(player, teammates, opponents, attackDir, (WORLD.centerY - player.y) * 0.002, distToEnemyGoal < 460);
      const shouldPass = passOption && (
        shotLaneBlocked ||
        nearestOppDist < 78 ||
        (passOption.targetX - player.x) * attackDir > 65 ||
        match.rng.next() < 0.44 * diff.passSkill
      );
      if (shouldPass) {
        const weight = clamp(passOption.dist / 420, 0.25, 0.82);
        match.executePass(player, passOption.targetX, passOption.targetY, weight, passOption.player.id, passOption.dist > 300);
        player.aiDecisionTimer = diff.reaction + 0.36;
        return;
      }

      player.aiDecisionTimer = diff.reaction + 0.26;
    }

    // Dribble toward goal while sidestepping nearest defender
    let targetX = enemyGoalX - attackDir * 95;
    let targetY = WORLD.centerY + (player.y > WORLD.centerY ? -45 : 45);
    if (nearestOpp && nearestOppDist < 95) {
      const evadeY = player.y > nearestOpp.y ? 75 : -75;
      targetY = clamp(player.y + evadeY, WORLD.top + 48, WORLD.bottom - 48);
    }
    const wantSprint = player.stamina > 36 && nearestOppDist > 68;
    movePlayerToward(player, targetX, targetY, wantSprint, dt, 1.0);
    return;
  }

  // 2) Chasing loose ball or pressing opponent ball carrier
  const isClosestChaser = isPrimaryChaser(player, players, ball, teamSide);
  const shouldPress = isSecondManPress || (!teamHasBall && isClosestChaser);

  if (shouldPress) {
    const leadX = ball.x + ball.vx * 0.16;
    const leadY = ball.y + ball.vy * 0.16;
    const distBall = Math.hypot(leadX - player.x, leadY - player.y);
    const sprintPress = player.stamina > 24 && distBall > 38;
    movePlayerToward(player, leadX, leadY, sprintPress, dt, isSecondManPress ? 1.04 : 0.98);
    if (isSecondManPress) {
      player.isPressing = true;
    }

    // Attempt tackle when close to opponent carrier
    if (owner && owner.team !== teamSide && distBall < PHYSICS.tackleReach + 4 && player.tackleCooldown <= 0) {
      if (match.rng.next() < (0.35 + diff.reaction) * 1.4 || isSecondManPress) {
        match.attemptTackle(player);
      }
    }
    return;
  }

  // 3) Receiving incoming pass
  if (ball.ownerId === null && ball.passTargetId === player.id) {
    const meetX = clamp(ball.x + ball.vx * 0.25, WORLD.left + 16, WORLD.right - 16);
    const meetY = clamp(ball.y + ball.vy * 0.25, WORLD.top + 16, WORLD.bottom - 16);
    movePlayerToward(player, meetX, meetY, player.stamina > 25, dt, 1.04);
    return;
  }

  // 4) Tactical formation positioning & off-ball support runs
  const spot = computeFormationSpot(player, teamSide, formationId, mentalityId, ball, teamHasBall);
  const distSpot = Math.hypot(spot.x - player.x, spot.y - player.y);
  const wantSprint = distSpot > 155 && player.stamina > 45;
  movePlayerToward(player, spot.x, spot.y, wantSprint, dt, 0.94);

  if (distSpot < 16) {
    player.facing = Math.atan2(ball.y - player.y, ball.x - player.x);
  }
}

export function movePlayerToward(player, targetX, targetY, sprinting, dt, speedScale = 1) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    player.vx *= 0.72;
    player.vy *= 0.72;
    player.isSprinting = false;
    return;
  }
  const dirX = dx / dist;
  const dirY = dy / dist;
  applyPlayerMovement(player, dirX, dirY, sprinting, dt, speedScale, Math.min(1, dist / 26));
}

export function applyPlayerMovement(player, dirX, dirY, sprinting, dt, speedScale = 1, throttle = 1) {
  const hasInput = Math.hypot(dirX, dirY) > 0.05;
  const canSprint = sprinting && hasInput && player.stamina > 6;
  player.isSprinting = canSprint;

  const staminaFactor = player.stamina < 22
    ? PHYSICS.tiredSpeedFactor + (player.stamina / 22) * (1 - PHYSICS.tiredSpeedFactor)
    : 1;
  const dribbleFactor = player.hasBall ? PHYSICS.dribbleSpeedFactor : 1;
  const sprintFactor = canSprint ? PHYSICS.sprintMultiplier : 1;
  const maxSpeed = PHYSICS.baseRunSpeed * player.pace * staminaFactor * dribbleFactor * sprintFactor * speedScale * throttle;

  const targetVx = dirX * maxSpeed;
  const targetVy = dirY * maxSpeed;
  const accel = hasInput ? 11.5 : 9.5;
  player.vx += (targetVx - player.vx) * Math.min(1, accel * dt);
  player.vy += (targetVy - player.vy) * Math.min(1, accel * dt);

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Keep players inside the stadium touchline apron
  player.x = clamp(player.x, WORLD.left - 18, WORLD.right + 18);
  player.y = clamp(player.y, WORLD.top - 18, WORLD.bottom + 18);

  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 10) {
    player.facing = Math.atan2(player.vy, player.vx);
    player.stridePhase += speed * dt * 0.085;
  }

  // Stamina drain and recovery
  if (canSprint) {
    const drain = player.hasBall ? PHYSICS.staminaDrainDribbleSprint : PHYSICS.staminaDrainSprint;
    player.stamina = Math.max(0, player.stamina - drain * dt);
  } else if (player.isPressing) {
    player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainPress * 0.55 * dt);
  } else if (speed > 20) {
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRegenWalk * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRegenIdle * dt);
  }
}

function isPrimaryChaser(player, players, ball, teamSide) {
  const myDist = Math.hypot(player.x - ball.x, player.y - ball.y);
  for (const other of players) {
    if (other.team !== teamSide || other.isGK || other.id === player.id) continue;
    const d = Math.hypot(other.x - ball.x, other.y - ball.y);
    if (d + 8 < myDist) return false;
  }
  return true;
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.001) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}
