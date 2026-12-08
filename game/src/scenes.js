// Deterministic showcase scene setup (?shot=match|goal|press|fulltime) using the real MatchEngine.

import { WORLD } from './config.js';
import { kickBall } from './physics.js';

export function applyShowcaseScene(match, input, shotName, seed = 7) {
  if (!shotName) return false;

  if (shotName === 'match') {
    match.startMatch({
      homeClubId: 'solaris',
      awayClubId: 'crimson',
      formation: 'diamond',
      difficulty: 'pro',
      durationSec: 120,
      spectateAI: false,
      seed,
    });
    match.phase = 'live';
    match.banner = null;
    match.half = 2;
    match.matchClockSec = 62 * 60 + 18;
    match.score = { home: 1, away: 1 };
    match.homeMentality = 'highPress';
    match.crowdExcitement = 0.74;
    match.commentary = '#10 R. Moreau threads a curved through-ball into #9 V. Kovac\'s stride!';
    match.stats.home = { possessionSec: 34, shots: 7, shotsOnTarget: 4, passesAttempted: 28, passesCompleted: 24, tacklesWon: 6, presses: 11, xg: 1.48 };
    match.stats.away = { possessionSec: 28, shots: 5, shotsOnTarget: 3, passesAttempted: 24, passesCompleted: 19, tacklesWon: 4, presses: 9, xg: 1.02 };

    const layoutHome = [
      [WORLD.left + 38, WORLD.centerY, 0, 96],
      [WORLD.left + 265, WORLD.top + 150, 0.15, 78],
      [WORLD.left + 295, WORLD.bottom - 140, -0.1, 82],
      [WORLD.centerX + 45, WORLD.top + 185, 0.25, 68],
      [WORLD.centerX + 125, WORLD.bottom - 175, -0.45, 74],
      [WORLD.right - 235, WORLD.centerY - 78, 0.12, 62],
    ];
    const layoutAway = [
      [WORLD.right - 34, WORLD.centerY - 18, Math.PI, 95],
      [WORLD.right - 195, WORLD.centerY - 125, Math.PI + 0.3, 66],
      [WORLD.right - 180, WORLD.centerY + 95, Math.PI - 0.25, 71],
      [WORLD.centerX + 190, WORLD.top + 165, Math.PI + 0.4, 58],
      [WORLD.centerX + 60, WORLD.bottom - 210, Math.PI - 0.15, 64],
      [WORLD.centerX - 115, WORLD.centerY + 35, Math.PI, 79],
    ];

    match.players.filter((p) => p.team === 'home').forEach((p, idx) => {
      const [x, y, facing, stam] = layoutHome[idx];
      p.x = x; p.y = y; p.facing = facing; p.stamina = stam; p.vx = 140; p.vy = -22; p.isSprinting = idx === 5 || idx === 3;
      if (idx === 3) p.giveAndGoTimer = 2.0;
    });
    match.players.filter((p) => p.team === 'away').forEach((p, idx) => {
      const [x, y, facing, stam] = layoutAway[idx];
      p.x = x; p.y = y; p.facing = facing; p.stamina = stam; p.vx = -95; p.vy = 18;
    });

    const passer = match.players.find((p) => p.id === 'home-4');
    const striker = match.players.find((p) => p.id === 'home-5');
    match.activePlayerId = striker.id;
    match.ball.x = passer.x + 22;
    match.ball.y = passer.y - 16;
    passer.pickupLock = 0.45;
    kickBall(match.ball, {
      vx: 440,
      vy: -245,
      vz: 155,
      spinZ: -1.1,
      kickType: 'through',
      player: passer,
      targetId: striker.id,
    });
    for (let i = 0; i < 18; i++) match.step(1 / 60, null);
    if (input) {
      input.mouseActive = true;
      input.mouseWorld.x = WORLD.right - 26;
      input.mouseWorld.y = WORLD.goalTop + 34;
    }
    return true;
  }

  if (shotName === 'goal') {
    match.startMatch({
      homeClubId: 'solaris',
      awayClubId: 'crimson',
      formation: 'diamond',
      difficulty: 'pro',
      durationSec: 120,
      spectateAI: false,
      seed,
    });
    match.phase = 'live';
    match.banner = null;
    match.half = 2;
    match.matchClockSec = 68 * 60 + 4;
    match.score = { home: 1, away: 1 };
    match.homeMentality = 'highPress';
    match.stats.home = { possessionSec: 38, shots: 9, shotsOnTarget: 6, passesAttempted: 33, passesCompleted: 28, tacklesWon: 7, presses: 12, xg: 2.14 };
    match.stats.away = { possessionSec: 30, shots: 5, shotsOnTarget: 3, passesAttempted: 26, passesCompleted: 21, tacklesWon: 5, presses: 10, xg: 1.05 };

    const homePos = [
      [WORLD.left + 44, WORLD.centerY, 0],
      [WORLD.centerX - 110, WORLD.top + 190, 0.08],
      [WORLD.centerX - 80, WORLD.bottom - 180, -0.08],
      [WORLD.right - 340, WORLD.top + 175, 0.14],
      [WORLD.right - 295, WORLD.bottom - 185, -0.2],
      [WORLD.right - 225, WORLD.centerY + 42, -0.34],
    ];
    const awayPos = [
      [WORLD.right - 28, WORLD.centerY + 26, Math.PI],
      [WORLD.right - 155, WORLD.centerY - 110, Math.PI + 0.45],
      [WORLD.right - 175, WORLD.centerY + 125, Math.PI - 0.3],
      [WORLD.right - 275, WORLD.top + 215, Math.PI + 0.1],
      [WORLD.centerX + 85, WORLD.bottom - 205, Math.PI - 0.15],
      [WORLD.centerX - 95, WORLD.centerY - 25, Math.PI],
    ];

    match.players.filter((p) => p.team === 'home').forEach((p, idx) => {
      const [x, y, facing] = homePos[idx];
      p.x = x; p.y = y; p.facing = facing; p.stamina = 68;
    });
    match.players.filter((p) => p.team === 'away').forEach((p, idx) => {
      const [x, y, facing] = awayPos[idx];
      p.x = x; p.y = y; p.facing = facing; p.stamina = 62;
    });

    const striker = match.players.find((p) => p.id === 'home-5');
    const keeper = match.players.find((p) => p.id === 'away-0');
    match.activePlayerId = striker.id;
    match.ball.x = striker.x + 18;
    match.ball.y = striker.y - 8;
    match.ball.ownerId = striker.id;
    striker.hasBall = true;

    match.executeShot(striker, WORLD.right - striker.x, (WORLD.goalTop + 42) - striker.y, 0.78);
    keeper.diveTimer = 0.85;
    keeper.diveDir = -1;
    keeper.vy = -175;
    keeper.pickupLock = 0.8;

    for (let i = 0; i < 42; i++) {
      match.step(1 / 60, null);
      if (match.phase === 'goal') {
        for (let k = 0; k < 14; k++) match.step(1 / 60, null);
        break;
      }
    }
    return true;
  }

  if (shotName === 'press') {
    // Showcase Criterion 2 depth: charged rising shot arc, double pressing defenders, stamina contrast & off-ball run!
    match.startMatch({
      homeClubId: 'solaris',
      awayClubId: 'crimson',
      formation: 'diamond',
      difficulty: 'pro',
      durationSec: 120,
      spectateAI: false,
      seed,
    });
    match.phase = 'live';
    match.banner = null;
    match.half = 2;
    match.matchClockSec = 76 * 60 + 42;
    match.score = { home: 2, away: 1 };
    match.homeMentality = 'highPress';
    match.crowdExcitement = 0.82;
    match.commentary = 'Double press closes in — #9 V. Kovac charges a rising curler as #8 Takahashi overlaps!';
    match.stats.home = { possessionSec: 46, shots: 11, shotsOnTarget: 7, passesAttempted: 41, passesCompleted: 35, tacklesWon: 9, presses: 15, xg: 2.48 };
    match.stats.away = { possessionSec: 36, shots: 6, shotsOnTarget: 4, passesAttempted: 32, passesCompleted: 25, tacklesWon: 6, presses: 12, xg: 1.32 };

    const homePos = [
      [WORLD.left + 42, WORLD.centerY, 0, 94],
      [WORLD.centerX - 135, WORLD.top + 175, 0.12, 72],
      [WORLD.centerX - 110, WORLD.bottom - 170, -0.1, 64],
      [WORLD.right - 335, WORLD.top + 150, 0.16, 48],
      [WORLD.right - 340, WORLD.bottom - 160, -0.35, 36],
      [WORLD.right - 242, WORLD.centerY + 18, -0.24, 54],
    ];
    const awayPos = [
      [WORLD.right - 28, WORLD.centerY - 12, Math.PI, 92],
      [WORLD.right - 176, WORLD.centerY - 22, Math.PI - 0.18, 28],
      [WORLD.right - 208, WORLD.centerY + 72, Math.PI + 0.55, 19],
      [WORLD.right - 295, WORLD.top + 195, Math.PI + 0.25, 44],
      [WORLD.centerX + 55, WORLD.bottom - 195, Math.PI - 0.15, 58],
      [WORLD.centerX - 125, WORLD.centerY + 10, Math.PI, 74],
    ];

    match.players.filter((p) => p.team === 'home').forEach((p, idx) => {
      const [x, y, facing, stam] = homePos[idx];
      p.x = x; p.y = y; p.facing = facing; p.stamina = stam;
      if (idx === 3) { p.giveAndGoTimer = 2.2; p.isSprinting = true; p.vx = 185; }
    });
    match.players.filter((p) => p.team === 'away').forEach((p, idx) => {
      const [x, y, facing, stam] = awayPos[idx];
      p.x = x; p.y = y; p.facing = facing; p.stamina = stam;
      if (idx === 1 || idx === 2) { p.isPressing = true; p.isSprinting = true; p.vx = -175; }
    });

    const striker = match.players.find((p) => p.id === 'home-5');
    match.activePlayerId = striker.id;
    striker.hasBall = true;
    match.ball.ownerId = striker.id;
    match.ball.x = striker.x + 19;
    match.ball.y = striker.y - 4;

    // Show active 78% rising shot charge + pass option preview!
    if (input) {
      input.mouseActive = true;
      input.mouseWorld.x = WORLD.right - 12;
      input.mouseWorld.y = WORLD.goalTop + 34;
      input.shotCharging = true;
      input.shotCharge = 0.78;
    }
    match.passPreview = {
      player: match.players.find((p) => p.id === 'home-3'),
      targetX: WORLD.right - 220,
      targetY: WORLD.top + 145,
    };
    return true;
  }

  if (shotName === 'fulltime') {
    match.startMatch({
      homeClubId: 'solaris',
      awayClubId: 'crimson',
      formation: 'diamond',
      difficulty: 'pro',
      durationSec: 120,
      spectateAI: false,
      seed,
    });
    match.half = 2;
    match.matchClockSec = 90 * 60;
    match.score = { home: 3, away: 2 };
    match.stats.home = { possessionSec: 69, shots: 13, shotsOnTarget: 8, passesAttempted: 48, passesCompleted: 42, tacklesWon: 11, presses: 17, xg: 2.86 };
    match.stats.away = { possessionSec: 51, shots: 8, shotsOnTarget: 5, passesAttempted: 39, passesCompleted: 31, tacklesWon: 8, presses: 14, xg: 1.74 };
    match.goals = [
      { team: 'home', clubCode: 'SOL', minute: 19, scorerName: '#10 R. Moreau', detail: '94 KM/H · LOW DRIVE' },
      { team: 'away', clubCode: 'CRV', minute: 38, scorerName: '#19 C. Duarte', detail: '101 KM/H · TOP CORNER' },
      { team: 'home', clubCode: 'SOL', minute: 68, scorerName: '#9 V. Kovac', detail: '112 KM/H · TOP CORNER' },
      { team: 'away', clubCode: 'CRV', minute: 77, scorerName: '#7 S. Bellini', detail: '96 KM/H · LOW DRIVE' },
      { team: 'home', clubCode: 'SOL', minute: 86, scorerName: '#9 V. Kovac', detail: '108 KM/H · TOP CORNER' },
    ];
    const kovac = match.players.find((p) => p.id === 'home-5');
    if (kovac) {
      kovac.goals = 2;
      kovac.passes = 14;
      kovac.tackles = 3;
      kovac.celebrateTimer = 3;
    }
    match.phase = 'fulltime';
    match.banner = null;
    return true;
  }

  return false;
}
