// True 2.5D soccer ball physics: gravity, bounce, Magnus curl, post/crossbar collisions, and net spring ripples.

import { PITCH, PHYSICS, WORLD } from './config.js';

export function createBall() {
  return {
    x: WORLD.centerX,
    y: WORLD.centerY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spinZ: 0,
    rotAngle: 0,
    rollPhase: 0,
    ownerId: null,
    lastTouchTeam: null,
    lastTouchPlayerId: null,
    lastKickType: null,
    lastShotSpeedKmh: 0,
    passTargetId: null,
    passOrigin: null,
    trail: [],
  };
}

export function createGoalNets() {
  return {
    left: { bulge: 0, bulgeVel: 0, impactY: WORLD.centerY, impactZ: 18 },
    right: { bulge: 0, bulgeVel: 0, impactY: WORLD.centerY, impactZ: 18 },
  };
}

export function stepGoalNets(nets, dt) {
  for (const side of ['left', 'right']) {
    const net = nets[side];
    const springK = 52;
    const damping = 7.5;
    const accel = -springK * net.bulge - damping * net.bulgeVel;
    net.bulgeVel += accel * dt;
    net.bulge += net.bulgeVel * dt;
    if (Math.abs(net.bulge) < 0.05 && Math.abs(net.bulgeVel) < 0.05) {
      net.bulge = 0;
      net.bulgeVel = 0;
    }
  }
}

export function kickBall(ball, { vx, vy, vz = 0, spinZ = 0, kickType = 'pass', player, targetId = null }) {
  ball.ownerId = null;
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
  ball.spinZ = spinZ;
  ball.lastKickType = kickType;
  ball.lastTouchTeam = player.team;
  ball.lastTouchPlayerId = player.id;
  ball.passTargetId = targetId;
  ball.passOrigin = { x: ball.x, y: ball.y };
  player.hasBall = false;
  player.pickupLock = Math.max(player.pickupLock || 0, 0.28);
  const speedPx = Math.hypot(vx, vy, vz);
  ball.lastShotSpeedKmh = Math.round(Math.min(134, Math.max(38, speedPx * 0.145)));
}

export function stepBallPhysics(ball, nets, dt, events) {
  // Record visual motion ribbon when moving rapidly or airborne
  const speed2d = Math.hypot(ball.vx, ball.vy);
  if (speed2d > 140 || ball.z > 2) {
    ball.trail.push({
      x: ball.x,
      y: ball.y,
      z: ball.z,
      type: ball.lastKickType || 'pass',
      age: 0,
    });
    if (ball.trail.length > 28) ball.trail.shift();
  }
  for (let i = ball.trail.length - 1; i >= 0; i--) {
    ball.trail[i].age += dt;
    if (ball.trail[i].age > 0.45) {
      ball.trail.splice(i, 1);
    }
  }

  if (ball.ownerId !== null) {
    ball.spinZ *= 0.8;
    ball.rollPhase += speed2d * dt * 0.085;
    return { goalScored: null, outOfBounds: null };
  }

  // Magnus lateral curve when ball is struck with spin
  if (Math.abs(ball.spinZ) > 0.02 && speed2d > 40) {
    const perpX = -ball.vy / speed2d;
    const perpY = ball.vx / speed2d;
    const airBoost = ball.z > 2 ? 1.25 : 0.55;
    const magnusAccel = ball.spinZ * speed2d * PHYSICS.magnusFactor * airBoost;
    ball.vx += perpX * magnusAccel * dt;
    ball.vy += perpY * magnusAccel * dt;
    ball.spinZ *= Math.pow(0.55, dt);
  }

  const prevX = ball.x;
  const prevY = ball.y;

  // Integrate 3D velocity
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Gravity & turf bounce
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= PHYSICS.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 48) {
        const impact = Math.min(1, Math.abs(ball.vz) / 260);
        ball.vz = -ball.vz * PHYSICS.bounceRestitution;
        ball.vx *= 0.93;
        ball.vy *= 0.93;
        events.push({ type: 'bounce', intensity: impact, x: ball.x, y: ball.y });
      } else {
        ball.vz = 0;
      }
    }
  }

  // Air vs turf drag
  const drag = ball.z > 0.5 ? Math.pow(PHYSICS.airDrag, dt * 60) : Math.pow(PHYSICS.turfDrag, dt * 60);
  ball.vx *= drag;
  ball.vy *= drag;

  if (speed2d < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Visual spin & rolling phase
  ball.rollPhase += speed2d * dt * 0.09;
  if (speed2d > 6) {
    ball.rotAngle = Math.atan2(ball.vy, ball.vx);
  }

  // Goal posts & crossbar collision
  resolveGoalPosts(ball, events);

  // Check goal-line crossing inside the frame
  const inGoalY = ball.y > WORLD.goalTop + PHYSICS.ballRadius * 0.4 &&
    ball.y < WORLD.goalBottom - PHYSICS.ballRadius * 0.4;
  const underCrossbar = ball.z <= PITCH.goalHeight;

  let goalScored = null;
  if (inGoalY && underCrossbar) {
    if (prevX >= WORLD.left && ball.x < WORLD.left - PHYSICS.ballRadius * 0.35) {
      goalScored = 'away'; // Away scores into left goal
      triggerNetRipple(nets.left, ball, events);
    } else if (prevX <= WORLD.right && ball.x > WORLD.right + PHYSICS.ballRadius * 0.35) {
      goalScored = 'home'; // Home scores into right goal
      triggerNetRipple(nets.right, ball, events);
    }
  }

  // Constrain ball inside goal nets when already inside the goalmouth
  constrainInsideGoalNet(ball, nets, events);

  // Check out-of-bounds (touchlines or goal-line outside goal mouth)
  let outOfBounds = null;
  if (!goalScored) {
    const insideLeftMouth = ball.x < WORLD.left && inGoalY && underCrossbar;
    const insideRightMouth = ball.x > WORLD.right && inGoalY && underCrossbar;

    if (!insideLeftMouth && !insideRightMouth) {
      if (ball.y < WORLD.top - PHYSICS.ballRadius) {
        outOfBounds = { kind: 'throw', x: clamp(ball.x, WORLD.left + 26, WORLD.right - 26), y: WORLD.top + 8 };
      } else if (ball.y > WORLD.bottom + PHYSICS.ballRadius) {
        outOfBounds = { kind: 'throw', x: clamp(ball.x, WORLD.left + 26, WORLD.right - 26), y: WORLD.bottom - 8 };
      } else if (ball.x < WORLD.left - PHYSICS.ballRadius) {
        outOfBounds = { kind: 'endline', side: 'left', y: ball.y };
      } else if (ball.x > WORLD.right + PHYSICS.ballRadius) {
        outOfBounds = { kind: 'endline', side: 'right', y: ball.y };
      }
    }
  }

  return { goalScored, outOfBounds };
}

function resolveGoalPosts(ball, events) {
  const posts = [
    { x: WORLD.left, y: WORLD.goalTop },
    { x: WORLD.left, y: WORLD.goalBottom },
    { x: WORLD.right, y: WORLD.goalTop },
    { x: WORLD.right, y: WORLD.goalBottom },
  ];

  // Vertical posts
  if (ball.z <= PITCH.goalHeight + PHYSICS.ballRadius) {
    for (const post of posts) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const dist = Math.hypot(dx, dy);
      const minDist = PHYSICS.ballRadius + PHYSICS.postRadius;
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        ball.x = post.x + nx * minDist;
        ball.y = post.y + ny * minDist;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 1.85 * dot * nx) * 0.82;
          ball.vy = (ball.vy - 1.85 * dot * ny) * 0.82;
          events.push({ type: 'post', x: post.x, y: post.y, z: ball.z });
        }
      }
    }
  }

  // Horizontal crossbar collision
  const nearCrossbarHeight = Math.abs(ball.z - PITCH.goalHeight) < PHYSICS.ballRadius + 3.5;
  const inGoalY = ball.y >= WORLD.goalTop && ball.y <= WORLD.goalBottom;
  if (nearCrossbarHeight && inGoalY) {
    for (const lineX of [WORLD.left, WORLD.right]) {
      if (Math.abs(ball.x - lineX) < PHYSICS.ballRadius + PHYSICS.postRadius) {
        ball.vx = -ball.vx * 0.72;
        ball.vz = Math.abs(ball.vz) * 0.55 + 75;
        ball.x = lineX + (lineX === WORLD.left ? PHYSICS.ballRadius + 5 : -(PHYSICS.ballRadius + 5));
        events.push({ type: 'post', x: lineX, y: ball.y, z: PITCH.goalHeight });
      }
    }
  }
}

function triggerNetRipple(net, ball, events) {
  const speed = Math.hypot(ball.vx, ball.vy);
  net.bulgeVel = Math.min(260, 95 + speed * 0.34);
  net.impactY = clamp(ball.y, WORLD.goalTop + 12, WORLD.goalBottom - 12);
  net.impactZ = clamp(ball.z, 6, PITCH.goalHeight - 4);
  events.push({ type: 'net', x: ball.x, y: ball.y, z: ball.z });
}

function constrainInsideGoalNet(ball, nets, events) {
  const inGoalY = ball.y >= WORLD.goalTop + 4 && ball.y <= WORLD.goalBottom - 4;
  if (!inGoalY) return;

  if (ball.x < WORLD.left - 2) {
    const backX = WORLD.left - PITCH.goalDepth + PHYSICS.ballRadius;
    if (ball.x < backX) {
      ball.x = backX;
      ball.vx = -ball.vx * 0.25;
      ball.vy *= 0.45;
      triggerNetRipple(nets.left, ball, events);
    }
    if (ball.y < WORLD.goalTop + PHYSICS.ballRadius) {
      ball.y = WORLD.goalTop + PHYSICS.ballRadius;
      ball.vy = Math.abs(ball.vy) * 0.3;
    } else if (ball.y > WORLD.goalBottom - PHYSICS.ballRadius) {
      ball.y = WORLD.goalBottom - PHYSICS.ballRadius;
      ball.vy = -Math.abs(ball.vy) * 0.3;
    }
  } else if (ball.x > WORLD.right + 2) {
    const backX = WORLD.right + PITCH.goalDepth - PHYSICS.ballRadius;
    if (ball.x > backX) {
      ball.x = backX;
      ball.vx = -ball.vx * 0.25;
      ball.vy *= 0.45;
      triggerNetRipple(nets.right, ball, events);
    }
    if (ball.y < WORLD.goalTop + PHYSICS.ballRadius) {
      ball.y = WORLD.goalTop + PHYSICS.ballRadius;
      ball.vy = Math.abs(ball.vy) * 0.3;
    } else if (ball.y > WORLD.goalBottom - PHYSICS.ballRadius) {
      ball.y = WORLD.goalBottom - PHYSICS.ballRadius;
      ball.vy = -Math.abs(ball.vy) * 0.3;
    }
  }
}

export function separatePlayers(players) {
  const minDist = PHYSICS.playerRadius * 1.95;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
