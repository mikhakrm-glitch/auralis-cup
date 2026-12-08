// 6v6 soccer AI: decision-making, shooting, passing combinations, pressing, and angle-bisector diving goalkeepers.

import { DIFFICULTIES, PHYSICS, WORLD } from './config.js';
import { clamp } from './physics.js';
import { computeFormationSpot, findBestPassTarget, pointToSegmentDist } from './tactics.js';

export function updateGoalkeeperAI(gk, match, dt) {
  const { ball } = match;
  const diff = DIFFICULTIES[match.difficulty] ?? DIFFICULTIES.pro;
  const goalX = gk.team === 'home' ? WORLD.left + 16 : WORLD.right - 16;
  const attackDir = gk.team === 'home' ? 1 : -1;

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

  if (gk.diveTimer > 0) {
    gk.diveTimer = Math.max(0, gk.diveTimer - dt);
    gk.x += gk.vx * dt;
    gk.y += gk.vy * dt;
    gk.vx *= 0.92;
    gk.vy *= 0.92;
    gk.y = clamp(gk.y, WORLD.goalTop - 16, WORLD.goalBottom + 16);
    return;
  }

  const headingToGoal = (gk.team === 'home' && ball.vx < -170) || (gk.team === 'away' && ball.vx > 170);
  const distToGoalX = Math.abs(ball.x - goalX);
  if (headingToGoal && distToGoalX < 380 && ball.ownerId === null) {
    const timeToLine = distToGoalX / Math.max(120, Math.abs(ball.vx));
    const predY = clamp(ball.y + ball.vy * timeToLine, WORLD.goalTop + 8, WORLD.goalBottom - 8);
    const dy = predY - gk.y;
    if (Math.abs(dy) > 22 && timeToLine < 0.58) {
      gk.diveTimer = 0.45;
      gk.diveDir = dy >= 0 ? 1 : -1;
      const diveSpeed = (245 + diff.gkReflex * 145) * gk.pace;
      gk.vx = attackDir * 32;
      gk.vy = gk.diveDir * diveSpeed;
      gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
      return;
    }
  }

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

  if (ball.ownerId === player.id) {
    player.aiDecisionTimer -= dt;
    const distToEnemyGoal = Math.hypot(enemyGoalX - player.x, WORLD.centerY - player.y);
    const teammates = players.filter((p) => p.team === teamSide);
    const opponents = players.filter((p) => p.team !== teamSide);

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
      const shotLaneBlocked = opponents.some((opp) =>
        !opp.isGK && pointToSegmentDist(opp.x, opp.y, player.x, player.y, enemyGoalX, WORLD.centerY) < 26,
      );

      if (distToEnemyGoal < 265 && Math.abs(player.y - WORLD.centerY) < 175 && !shotLaneBlocked) {
        const cornerY = player.y < WORLD.centerY ? WORLD.goalBottom - 28 : WORLD.goalTop + 28;
        const aimDx = enemyGoalX - player.x;
        const aimDy = cornerY - player.y + (match.rng.next() - 0.5) * (1 - diff.shotSkill) * 78;
        const power = clamp(0.58 + (distToEnemyGoal / 380) * 0.32, 0.52, 0.88);
        match.executeShot(player, aimDx, aimDy, power);
        player.aiDecisionTimer = diff.reaction + 0.85;
        return;
      }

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

    let targetX = enemyGoalX - attackDir * 95;
    let targetY = WORLD.centerY + (player.y > WORLD.centerY ? -45 : 45);
    if (nearestOpp && nearestOppDist < 95) {
      targetY = clamp(player.y + (player.y > nearestOpp.y ? 75 : -75), WORLD.top + 48, WORLD.bottom - 48);
    }
    movePlayerToward(player, targetX, targetY, player.stamina > 36 && nearestOppDist > 68, dt, 1.0);
    return;
  }

  const isClosestChaser = isPrimaryChaser(player, players, ball, teamSide);
  const shouldPress = isSecondManPress || (!teamHasBall && isClosestChaser);

  if (shouldPress) {
    const leadX = ball.x + ball.vx * 0.16;
    const leadY = ball.y + ball.vy * 0.16;
    const distBall = Math.hypot(leadX - player.x, leadY - player.y);
    movePlayerToward(player, leadX, leadY, player.stamina > 24 && distBall > 38, dt, isSecondManPress ? 1.04 : 0.98);
    if (isSecondManPress) player.isPressing = true;

    if (owner && owner.team !== teamSide && distBall < PHYSICS.tackleReach + 4 && player.tackleCooldown <= 0) {
      if (match.rng.next() < (0.35 + diff.reaction) * 1.4 || isSecondManPress) {
        match.attemptTackle(player);
      }
    }
    return;
  }

  if (ball.ownerId === null && ball.passTargetId === player.id) {
    const meetX = clamp(ball.x + ball.vx * 0.25, WORLD.left + 16, WORLD.right - 16);
    const meetY = clamp(ball.y + ball.vy * 0.25, WORLD.top + 16, WORLD.bottom - 16);
    movePlayerToward(player, meetX, meetY, player.stamina > 25, dt, 1.04);
    return;
  }

  const spot = computeFormationSpot(player, teamSide, formationId, mentalityId, ball, teamHasBall);
  const distSpot = Math.hypot(spot.x - player.x, spot.y - player.y);
  const wantSprint = (distSpot > 155 || player.giveAndGoTimer > 0) && player.stamina > 35;
  movePlayerToward(player, spot.x, spot.y, wantSprint, dt, player.giveAndGoTimer > 0 ? 1.04 : 0.94);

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
  applyPlayerMovement(player, dx / dist, dy / dist, sprinting, dt, speedScale, Math.min(1, dist / 26));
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

  const accel = hasInput ? 11.5 : 9.5;
  player.vx += (dirX * maxSpeed - player.vx) * Math.min(1, accel * dt);
  player.vy += (dirY * maxSpeed - player.vy) * Math.min(1, accel * dt);
  player.x = clamp(player.x + player.vx * dt, WORLD.left - 18, WORLD.right + 18);
  player.y = clamp(player.y + player.vy * dt, WORLD.top - 18, WORLD.bottom + 18);

  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 10) {
    player.facing = Math.atan2(player.vy, player.vx);
    player.stridePhase += speed * dt * 0.085;
  }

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
    if (Math.hypot(other.x - ball.x, other.y - ball.y) + 8 < myDist) return false;
  }
  return true;
}
