// Core match state machine: kickoff, live flow, goals, set-piece restarts, halftime, full-time, and statistics.

import { CLUBS, FORMATIONS, MENTALITIES, PITCH, PHYSICS, WORLD, getClubById } from './config.js';
import { createSeededRng } from './random.js';
import { createBall, createGoalNets, kickBall, separatePlayers, stepBallPhysics, stepGoalNets, clamp } from './physics.js';
import { applyPlayerMovement, updateGoalkeeperAI, updateOutfieldAI } from './ai.js';
import { findBestPassTarget, findNearestInterceptor } from './tactics.js';

export class MatchEngine {
  constructor(audio, options = {}) {
    this.audio = audio;
    this.rng = createSeededRng(options.seed ?? 7);

    this.homeClub = getClubById(options.homeClubId ?? 'solaris');
    this.awayClub = getClubById(options.awayClubId ?? 'crimson');
    this.homeFormation = options.formation ?? 'diamond';
    this.awayFormation = 'press';
    this.homeMentality = 'balanced';
    this.awayMentality = 'balanced';
    this.difficulty = options.difficulty ?? 'pro';
    this.realDurationSec = options.durationSec ?? 120;
    this.spectateAI = Boolean(options.spectateAI);

    this.phase = 'title'; // title | kickoff | live | goal | restart | halftime | fulltime
    this.paused = false;
    this.half = 1;
    this.matchClockSec = 0; // 0 .. 5400 virtual match seconds (90:00)
    this.stoppageAddedMin = 0;
    this.phaseTimer = 0;

    this.score = { home: 0, away: 0 };
    this.goals = [];
    this.stats = this.#createEmptyStats();

    this.ball = createBall();
    this.nets = createGoalNets();
    this.players = [];
    this.activePlayerId = null;
    this.secondPressId = null;
    this.passPreview = null;

    this.particles = [];
    this.crowdWave = 0;
    this.crowdExcitement = 0.25;
    this.ledAlertText = '';
    this.ledAlertTimer = 0;
    this.cameraShake = 0;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.isGoldenGoal = false;
    this.commentary = 'Estadio Auralis under floodlights — ready for kickoff.';
    this.onGoalEruption = options.onGoalEruption ?? null;
    this.banner = null;
    this.elapsedTime = 0;

    this.restartState = null;
    this.buildSquads();
    this.arrangeKickoff('home');
  }

  configure(options) {
    if (options.homeClubId) this.homeClub = getClubById(options.homeClubId);
    if (options.awayClubId) this.awayClub = getClubById(options.awayClubId);
    if (this.awayClub.id === this.homeClub.id) {
      this.awayClub = CLUBS.find((c) => c.id !== this.homeClub.id) ?? CLUBS[1];
    }
    if (options.formation) this.homeFormation = options.formation;
    if (options.difficulty) this.difficulty = options.difficulty;
    if (options.durationSec) this.realDurationSec = options.durationSec;
    if (typeof options.spectateAI === 'boolean') this.spectateAI = options.spectateAI;
    if (typeof options.seed === 'number') this.rng = createSeededRng(options.seed);
  }

  startMatch(options = {}) {
    this.configure(options);
    this.score = { home: 0, away: 0 };
    this.goals = [];
    this.stats = this.#createEmptyStats();
    this.half = 1;
    this.matchClockSec = 0;
    this.stoppageAddedMin = 0;
    this.isGoldenGoal = false;
    this.slowMoTimer = 0;
    this.commentary = `Kickoff at Estadio Auralis: ${this.homeClub.name} vs ${this.awayClub.name}!`;
    this.homeMentality = 'balanced';
    this.awayMentality = 'balanced';
    this.paused = false;
    this.particles = [];
    this.crowdWave = 0;
    this.crowdExcitement = 0.32;
    this.ledAlertText = `${this.homeClub.name.toUpperCase()} VS ${this.awayClub.name.toUpperCase()}`;
    this.ledAlertTimer = 4.5;

    this.buildSquads();
    this.arrangeKickoff('home');
    this.phase = 'kickoff';
    this.phaseTimer = 1.25;
    this.banner = {
      kicker: 'ESTADIO AURALIS · 1ST HALF',
      title: 'KICK OFF',
      sub: `${this.homeClub.name} vs ${this.awayClub.name}`,
      accent: this.homeClub.primary,
    };
    this.audio?.playWhistle('short');
  }

  buildSquads() {
    this.players = [];
    const buildSide = (team, club, formationId) => {
      const formation = FORMATIONS[formationId] ?? FORMATIONS.diamond;
      for (let i = 0; i < club.roster.length; i++) {
        const spec = club.roster[i];
        const anchor = formation.anchors[i];
        this.players.push({
          id: `${team}-${i}`,
          team,
          slotIndex: i,
          num: spec.num,
          name: spec.name,
          role: anchor.role,
          isGK: i === 0,
          pace: spec.pace,
          skill: spec.skill,
          x: WORLD.centerX,
          y: WORLD.centerY,
          vx: 0,
          vy: 0,
          facing: team === 'home' ? 0 : Math.PI,
          stamina: 100,
          stridePhase: i * 1.1,
          hasBall: false,
          isSprinting: false,
          isPressing: false,
          tackleTimer: 0,
          tackleCooldown: 0,
          pickupLock: 0,
          stunTimer: 0,
          diveTimer: 0,
          diveDir: 1,
          giveAndGoTimer: 0,
          celebrateTimer: 0,
          aiDecisionTimer: 0.25 + i * 0.08,
          goals: 0,
          assists: 0,
          tackles: 0,
          passes: 0,
        });
      }
    };

    buildSide('home', this.homeClub, this.homeFormation);
    buildSide('away', this.awayClub, this.awayFormation);
    this.activePlayerId = 'home-5';
  }

  arrangeKickoff(kickoffTeam) {
    this.ball = createBall();
    const placeTeam = (team, formationId) => {
      const formation = FORMATIONS[formationId] ?? FORMATIONS.diamond;
      const sidePlayers = this.players.filter((p) => p.team === team);
      for (const p of sidePlayers) {
        const anchor = formation.anchors[p.slotIndex];
        let relX = anchor.x * 0.7;
        let relY = anchor.y;
        if (p.slotIndex === 5) {
          relX = team === kickoffTeam ? 0.485 : 0.41;
          relY = 0.5;
        }
        p.x = team === 'home' ? WORLD.left + relX * PITCH.width : WORLD.right - relX * PITCH.width;
        p.y = WORLD.top + relY * PITCH.height;
        p.vx = 0;
        p.vy = 0;
        p.facing = team === 'home' ? 0 : Math.PI;
        p.hasBall = false;
        p.tackleTimer = 0;
        p.diveTimer = 0;
        p.celebrateTimer = 0;
        p.pickupLock = 0;
      }
    };

    placeTeam('home', this.homeFormation);
    placeTeam('away', this.awayFormation);
    this.activePlayerId = 'home-5';
  }

  setMentality(mentalityId) {
    if (MENTALITIES[mentalityId]) {
      this.homeMentality = mentalityId;
    }
  }

  getActivePlayer() {
    return this.players.find((p) => p.id === this.activePlayerId) ?? this.players.find((p) => p.team === 'home' && !p.isGK);
  }

  getFormattedClock() {
    const totalSeconds = Math.floor(this.matchClockSec);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  step(dt, input) {
    this.elapsedTime += dt;
    this.#updateParticles(dt);
    stepGoalNets(this.nets, dt);

    if (this.ledAlertTimer > 0) {
      this.ledAlertTimer = Math.max(0, this.ledAlertTimer - dt);
    }
    this.cameraShake = Math.max(0, this.cameraShake - dt * 24);
    this.crowdWave = Math.max(0, this.crowdWave - dt * 0.42);

    if (this.paused) return;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // Brief cinematic slow-motion micro-cut right after a rising goal hits the net
    let simDt = dt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      simDt = dt * 0.38;
    }

    // Title screen runs a lively live attract match in the background
    if (this.phase === 'title') {
      this.#stepAttractMode(dt);
      return;
    }

    if (this.phase === 'fulltime') {
      this.crowdExcitement += (0.28 - this.crowdExcitement) * dt;
      return;
    }

    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'live';
        this.banner = null;
      }
      return;
    }

    if (this.phase === 'halftime') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.half = 2;
        this.matchClockSec = 45 * 60;
        this.stoppageAddedMin = 0;
        for (const p of this.players) {
          p.stamina = Math.min(100, p.stamina + 38);
        }
        this.arrangeKickoff('away');
        this.phase = 'kickoff';
        this.phaseTimer = 1.1;
        this.banner = {
          kicker: 'ESTADIO AURALIS · 2ND HALF',
          title: 'SECOND HALF',
          sub: `${this.homeClub.code} ${this.score.home} - ${this.score.away} ${this.awayClub.code}`,
          accent: '#22d38a',
        };
        this.audio?.playWhistle('short');
      }
      return;
    }

    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      this.#stepGoalCelebration(simDt);
      if (this.phaseTimer <= 0) {
        if (this.isGoldenGoal) {
          this.phase = 'fulltime';
          this.banner = null;
          this.audio?.playWhistle('fulltime');
          return;
        }
        const concedingTeam = this.goals[this.goals.length - 1]?.team === 'home' ? 'away' : 'home';
        this.arrangeKickoff(concedingTeam);
        this.phase = 'kickoff';
        this.phaseTimer = 0.95;
        this.banner = null;
        this.audio?.playWhistle('short');
      }
      return;
    }

    if (this.phase === 'restart') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.#completeRestart();
      }
      return;
    }

    // Live play simulation
    this.#advanceMatchClock(dt);
    this.#updateHumanAndAI(dt, input);
    separatePlayers(this.players);
    this.#resolveBallOwnershipAndDribble(dt);

    const events = [];
    const phys = stepBallPhysics(this.ball, this.nets, dt, events);
    this.#handlePhysicsEvents(events);

    if (phys.goalScored) {
      this.#onGoalScored(phys.goalScored);
      return;
    }
    if (phys.outOfBounds) {
      this.#beginRestart(phys.outOfBounds);
      return;
    }

    // Track possession and dynamic crowd excitement
    const owner = this.players.find((p) => p.id === this.ball.ownerId);
    const activeTeam = owner ? owner.team : this.ball.lastTouchTeam;
    if (activeTeam === 'home') this.stats.home.possessionSec += dt;
    else if (activeTeam === 'away') this.stats.away.possessionSec += dt;

    const inBoxDanger = (this.ball.x > WORLD.right - 220 || this.ball.x < WORLD.left + 220) && Math.abs(this.ball.y - WORLD.centerY) < 210;
    const targetExcitement = inBoxDanger ? 0.78 : (Math.hypot(this.ball.vx, this.ball.vy) > 420 ? 0.62 : 0.3);
    this.crowdExcitement += (targetExcitement - this.crowdExcitement) * Math.min(1, dt * 2.4);
    this.audio?.updateCrowdExcitement(this.crowdExcitement);
  }

  startGoldenGoal() {
    this.isGoldenGoal = true;
    this.half = 3;
    this.matchClockSec = 90 * 60;
    this.stoppageAddedMin = 0;
    for (const p of this.players) p.stamina = Math.min(100, p.stamina + 45);
    this.arrangeKickoff('home');
    this.phase = 'kickoff';
    this.phaseTimer = 1.1;
    this.commentary = 'GOLDEN GOAL EXTRA TIME — next goal wins the Auralis Cup!';
    this.banner = {
      kicker: 'EXTRA TIME · SUDDEN DEATH',
      title: 'GOLDEN GOAL',
      sub: 'Next goal wins the match!',
      accent: '#f5b700',
    };
    this.audio?.playWhistle('short');
  }

  executeShot(player, aimDx, aimDy, power) {
    const mag = Math.hypot(aimDx, aimDy) || 1;
    const nx = aimDx / mag;
    const ny = aimDy / mag;

    const staminaPenalty = player.stamina < 20 ? 0.86 : 1;
    const clampedPower = clamp(power, 0.15, 1);
    const speed = (PHYSICS.minShotSpeed + (PHYSICS.maxShotSpeed - PHYSICS.minShotSpeed) * clampedPower) * staminaPenalty;
    // Calibrated rising curve: low tap stays driven; 0.60-0.88 rises crisply into top corner; >0.94 risks flying over bar
    const loftCurve = clampedPower < 0.88
      ? 42 + PHYSICS.maxShotLoft * Math.pow(clampedPower / 0.88, 1.08) * 0.82
      : 42 + PHYSICS.maxShotLoft * (0.82 + (clampedPower - 0.88) * 2.8);
    const loft = loftCurve * (0.94 + player.skill * 0.08);

    // Realistic inward-bending Magnus curl: finesse shots bend cleanly toward the inside of the far corner
    const projectedGoalY = player.y + ny * Math.abs((player.team === 'home' ? WORLD.right : WORLD.left) - player.x) / Math.max(0.25, Math.abs(nx));
    const aimingTopCorner = projectedGoalY < WORLD.centerY;
    const dirSign = nx >= 0 ? 1 : -1;
    const spinZ = (aimingTopCorner ? 1 : -1) * dirSign * (0.45 + clampedPower * 0.52);

    kickBall(this.ball, {
      vx: nx * speed,
      vy: ny * speed,
      vz: loft,
      spinZ,
      kickType: 'shot',
      player,
    });
    player.hasBall = false;
    player.pickupLock = 0.28;
    player.facing = Math.atan2(ny, nx);

    const teamStats = this.stats[player.team];
    teamStats.shots += 1;
    const goalX = player.team === 'home' ? WORLD.right : WORLD.left;
    const tGoal = Math.abs(goalX - player.x) / Math.max(80, Math.abs(nx * speed));
    const projectedY = player.y + ny * speed * tGoal;
    const onTarget = projectedY >= WORLD.goalTop - 16 && projectedY <= WORLD.goalBottom + 16 && ((goalX - player.x) * nx > 0);
    if (onTarget) teamStats.shotsOnTarget += 1;
    const distGoal = Math.hypot(goalX - player.x, WORLD.centerY - player.y);
    teamStats.xg += clamp(0.48 - distGoal / 950, 0.04, 0.46) * (onTarget ? 1.2 : 0.55);

    this.hitStopTimer = clampedPower > 0.65 ? 0.032 : 0.015;
    this.cameraShake = Math.max(this.cameraShake, 2.5 + clampedPower * 4.5);
    this.commentary = `#${player.num} ${player.name} unleashes a ${clampedPower > 0.62 ? 'rising' : 'driven'} strike!`;
    this.spawnTurfBurst(this.ball.x, this.ball.y, 10, '#d9f99d');
    this.audio?.playKick(clampedPower, 0.8);
  }

  executePass(player, targetX, targetY, weight, targetId = null, isThrough = false, triggerGiveAndGo = false) {
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    const speed = clamp(PHYSICS.passBaseSpeed + dist * 0.45 + weight * 150, PHYSICS.passBaseSpeed, PHYSICS.passMaxSpeed);
    const vz = isThrough ? 82 : 16 + weight * 38;
    const spinZ = isThrough ? (ny > 0 ? -0.45 : 0.45) : 0;

    kickBall(this.ball, {
      vx: nx * speed,
      vy: ny * speed,
      vz,
      spinZ,
      kickType: isThrough ? 'through' : 'pass',
      player,
      targetId,
    });
    player.hasBall = false;
    player.pickupLock = 0.24;
    player.facing = Math.atan2(ny, nx);
    player.passes += 1;
    if (triggerGiveAndGo) {
      player.giveAndGoTimer = 2.4;
      this.commentary = `Give-and-go! #${player.num} ${player.name} passes and sprints into space!`;
    } else if (isThrough) {
      const receiver = this.players.find((p) => p.id === targetId);
      this.commentary = `#${player.num} ${player.name} threads a curved through-ball${receiver ? ` for #${receiver.num} ${receiver.name}` : ''}!`;
    }

    this.stats[player.team].passesAttempted += 1;
    this.spawnTurfBurst(this.ball.x, this.ball.y, 5, '#bef264');
    this.audio?.playKick(0.32 + weight * 0.22, 0.15);

    if (player.team === 'home' && targetId && !this.spectateAI) {
      this.activePlayerId = targetId;
    }
  }

  executeLoftCross(player, aimDx, aimDy) {
    const mag = Math.hypot(aimDx, aimDy) || 1;
    const nx = aimDx / mag;
    const ny = aimDy / mag;
    kickBall(this.ball, {
      vx: nx * PHYSICS.loftCrossSpeed,
      vy: ny * PHYSICS.loftCrossSpeed,
      vz: PHYSICS.loftCrossVz,
      spinZ: (ny >= 0 ? -0.95 : 0.95),
      kickType: 'loft',
      player,
    });
    player.hasBall = false;
    player.pickupLock = 0.26;
    player.facing = Math.atan2(ny, nx);
    this.stats[player.team].passesAttempted += 1;
    this.spawnTurfBurst(this.ball.x, this.ball.y, 7, '#fde68a');
    this.audio?.playKick(0.55, 0.95);
  }

  attemptTackle(player) {
    if (player.tackleCooldown > 0 || player.stunTimer > 0) return;
    player.tackleTimer = PHYSICS.tackleDuration;
    player.tackleCooldown = PHYSICS.tackleCooldown;
    player.stamina = Math.max(0, player.stamina - 8);
    const lungeDirX = Math.cos(player.facing);
    const lungeDirY = Math.sin(player.facing);
    player.vx = lungeDirX * 330;
    player.vy = lungeDirY * 330;
    this.stats[player.team].presses += 1;
    this.spawnTurfBurst(player.x, player.y, 6, '#86efac');

    const distBall = Math.hypot(this.ball.x - player.x, this.ball.y - player.y);
    if (distBall <= PHYSICS.tackleReach + 10 && this.ball.z < 22) {
      const prevOwner = this.players.find((p) => p.id === this.ball.ownerId);
      if (prevOwner && prevOwner.team !== player.team) {
        prevOwner.hasBall = false;
        prevOwner.stunTimer = 0.42;
        prevOwner.pickupLock = 0.52;
      }
      this.ball.ownerId = player.id;
      player.hasBall = true;
      player.tackles += 1;
      this.stats[player.team].tacklesWon += 1;
      this.ball.lastTouchTeam = player.team;
      this.ball.lastTouchPlayerId = player.id;
      this.audio?.playKick(0.35, 0);
      if (player.team === 'home' && !this.spectateAI) {
        this.activePlayerId = player.id;
      }
    }
  }

  spawnTurfBurst(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const sp = this.rng.range(35, 130);
      this.particles.push({
        x,
        y,
        z: this.rng.range(1, 5),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: this.rng.range(40, 120),
        size: this.rng.range(2, 4.2),
        color,
        life: this.rng.range(0.28, 0.55),
        maxLife: 0.55,
        kind: 'turf',
      });
    }
  }

  spawnGoalConfetti(scoringTeam) {
    const club = scoringTeam === 'home' ? this.homeClub : this.awayClub;
    const colors = [club.primary, club.secondary, club.accent, '#ffffff', '#fde047', '#38bdf8'];
    const goalX = scoringTeam === 'home' ? WORLD.right : WORLD.left;
    const inwardDir = scoringTeam === 'home' ? -1 : 1;
    for (let i = 0; i < 120; i++) {
      const band = i % 3;
      let x, y, vx, vy;
      if (band === 0) {
        // Erupt from behind the goalmouth stands
        x = goalX + (scoringTeam === 'home' ? this.rng.range(8, 70) : this.rng.range(-70, -8));
        y = WORLD.centerY + this.rng.range(-230, 230);
        vx = inwardDir * this.rng.range(60, 220);
        vy = this.rng.range(-90, 90);
      } else {
        // Erupt from north and south sidelines near the attacking third
        const fromTop = band === 1;
        x = clamp(goalX + inwardDir * this.rng.range(10, 320), WORLD.left - 80, WORLD.right + 80);
        y = fromTop ? WORLD.top - this.rng.range(5, 45) : WORLD.bottom + this.rng.range(5, 45);
        vx = this.rng.range(-95, 95);
        vy = (fromTop ? 1 : -1) * this.rng.range(75, 200);
      }
      this.particles.push({
        x,
        y,
        z: this.rng.range(24, 92),
        vx,
        vy,
        vz: this.rng.range(75, 175),
        size: this.rng.range(4.5, 8.2),
        color: colors[i % colors.length],
        life: this.rng.range(1.8, 3.0),
        maxLife: 3.0,
        rot: this.rng.range(0, Math.PI * 2),
        vrot: this.rng.range(-9, 9),
        kind: 'confetti',
      });
    }
  }

  getManOfTheMatch() {
    let best = this.players[5];
    let bestScore = -1;
    for (const p of this.players) {
      const score = p.goals * 4.5 + p.assists * 2.5 + p.tackles * 1.1 + p.passes * 0.25 + (p.team === 'home' && this.score.home > this.score.away ? 0.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    const club = best.team === 'home' ? this.homeClub : this.awayClub;
    return {
      player: best,
      club,
      rating: Math.min(9.9, 7.2 + best.goals * 0.8 + best.tackles * 0.2 + best.passes * 0.05).toFixed(1),
    };
  }

  #createEmptyStats() {
    const empty = () => ({
      possessionSec: 0.01,
      shots: 0,
      shotsOnTarget: 0,
      passesAttempted: 0,
      passesCompleted: 0,
      tacklesWon: 0,
      presses: 0,
      xg: 0,
    });
    return { home: empty(), away: empty() };
  }

  #advanceMatchClock(dt) {
    const virtualScale = (90 * 60) / this.realDurationSec;
    this.matchClockSec += dt * virtualScale;

    if (this.half === 1 && this.matchClockSec >= 45 * 60) {
      const attackingDanger = Math.abs(this.ball.x - WORLD.centerX) > PITCH.width * 0.34;
      if (attackingDanger && this.matchClockSec < 47 * 60) {
        this.stoppageAddedMin = 2;
      } else {
        this.matchClockSec = 45 * 60;
        this.phase = 'halftime';
        this.phaseTimer = 2.4;
        this.banner = {
          kicker: 'HALF TIME · ESTADIO AURALIS',
          title: `${this.homeClub.code} ${this.score.home} - ${this.score.away} ${this.awayClub.code}`,
          sub: 'Squads recovering stamina · 2nd half starting shortly',
          accent: '#38bdf8',
        };
        this.audio?.playWhistle('halftime');
      }
    } else if (this.half === 2 && this.matchClockSec >= 90 * 60) {
      const attackingDanger = Math.abs(this.ball.x - WORLD.centerX) > PITCH.width * 0.34;
      if (attackingDanger && this.matchClockSec < 92.5 * 60) {
        this.stoppageAddedMin = 2;
      } else {
        this.matchClockSec = 90 * 60;
        this.phase = 'fulltime';
        this.banner = null;
        this.audio?.playWhistle('fulltime');
      }
    }
  }

  #updateHumanAndAI(dt, input) {
    // Decrement player cooldowns and clear per-tick flags
    for (const p of this.players) {
      p.isPressing = false;
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.pickupLock = Math.max(0, p.pickupLock - dt);
      p.stunTimer = Math.max(0, p.stunTimer - dt);
      p.giveAndGoTimer = Math.max(0, (p.giveAndGoTimer || 0) - dt);
      if (p.tackleTimer > 0) {
        p.tackleTimer = Math.max(0, p.tackleTimer - dt);
        p.x = clamp(p.x + p.vx * dt, WORLD.left - 18, WORLD.right + 18);
        p.y = clamp(p.y + p.vy * dt, WORLD.top - 18, WORLD.bottom + 18);
        p.vx *= 0.9;
        p.vy *= 0.9;
      }
    }

    // Ensure active player stays on home ball carrier if human owns ball
    const ballOwner = this.players.find((p) => p.id === this.ball.ownerId);
    if (!this.spectateAI && ballOwner && ballOwner.team === 'home' && !ballOwner.isGK) {
      this.activePlayerId = ballOwner.id;
    }
    const active = this.getActivePlayer();

    // Compute live pass target preview for human player
    this.passPreview = null;
    if (!this.spectateAI && active && input) {
      const aimVec = this.#getHumanAimVector(active, input);
      const teammates = this.players.filter((p) => p.team === 'home');
      const opponents = this.players.filter((p) => p.team === 'away');
      if (this.ball.ownerId === active.id) {
        this.passPreview = findBestPassTarget(active, teammates, opponents, aimVec.x, aimVec.y, input.passCharge > 0.35);
      }
    }

    // Process human input
    this.secondPressId = null;
    if (!this.spectateAI && active && input) {
      if (active.stunTimer <= 0 && active.tackleTimer <= 0) {
        const move = input.getMoveVector();
        applyPlayerMovement(active, move.x, move.y, input.isSprinting(), dt, 1.03);
        if (Math.hypot(move.x, move.y) < 0.05 && input.mouseActive) {
          active.facing = Math.atan2(input.mouseWorld.y - active.y, input.mouseWorld.x - active.x);
        }
      }

      // 2nd-man teammate press while defending
      if (input.isSecondManPressing() && (!ballOwner || ballOwner.team !== 'home')) {
        const presser = findNearestInterceptor(this.players, 'home', this.ball, active.id);
        if (presser) this.secondPressId = presser.id;
      }

      const actions = input.consumeActions();
      for (const action of actions) {
        const aim = this.#getHumanAimVector(active, input);
        if (action.type === 'shotOrTackle') {
          if (this.ball.ownerId === active.id) {
            this.executeShot(active, aim.x, aim.y, action.power);
          } else {
            this.attemptTackle(active);
          }
        } else if (action.type === 'passOrSwitch') {
          if (this.ball.ownerId === active.id) {
            const teammates = this.players.filter((p) => p.team === 'home');
            const opponents = this.players.filter((p) => p.team === 'away');
            const isThrough = action.power > 0.36;
            const target = findBestPassTarget(active, teammates, opponents, aim.x, aim.y, isThrough);
            const triggerGiveAndGo = input.isSprinting();
            if (target) {
              this.executePass(active, target.targetX, target.targetY, action.power, target.player.id, isThrough, triggerGiveAndGo);
            } else {
              this.executePass(active, active.x + aim.x * 240, active.y + aim.y * 240, action.power, null, isThrough, triggerGiveAndGo);
            }
          } else {
            const nextPlayer = findNearestInterceptor(this.players, 'home', this.ball, active.id) ?? findNearestInterceptor(this.players, 'home', this.ball);
            if (nextPlayer) this.activePlayerId = nextPlayer.id;
          }
        } else if (action.type === 'loft' && this.ball.ownerId === active.id) {
          this.executeLoftCross(active, aim.x, aim.y);
        }
      }
    }

    // Update all AI players & goalkeepers
    for (const p of this.players) {
      if (p.stunTimer > 0 || p.tackleTimer > 0) continue;
      if (p.isGK) {
        updateGoalkeeperAI(p, this, dt);
      } else {
        const isHuman = !this.spectateAI && p.id === this.activePlayerId;
        const isSecondPress = p.id === this.secondPressId;
        updateOutfieldAI(p, this, dt, isHuman, isSecondPress);
      }
    }
  }

  #getHumanAimVector(player, input) {
    if (input.mouseActive) {
      const dx = input.mouseWorld.x - player.x;
      const dy = input.mouseWorld.y - player.y;
      const mag = Math.hypot(dx, dy);
      if (mag > 8) return { x: dx / mag, y: dy / mag };
    }
    const move = input.getMoveVector();
    if (Math.hypot(move.x, move.y) > 0.1) return move;
    return { x: Math.cos(player.facing), y: Math.sin(player.facing) };
  }

  #resolveBallOwnershipAndDribble(dt) {
    const owner = this.players.find((p) => p.id === this.ball.ownerId);
    if (owner) {
      const offset = PHYSICS.dribbleOffset;
      const desiredX = owner.x + Math.cos(owner.facing) * offset;
      const desiredY = owner.y + Math.sin(owner.facing) * offset;
      this.ball.x += (desiredX - this.ball.x) * Math.min(1, 22 * dt);
      this.ball.y += (desiredY - this.ball.y) * Math.min(1, 22 * dt);
      this.ball.vx = owner.vx;
      this.ball.vy = owner.vy;
      this.ball.z = 0;
      this.ball.vz = 0;
      return;
    }

    // Loose ball capture / crisp pass reception / goalkeeper save
    for (const p of this.players) {
      if (p.pickupLock > 0 || p.stunTimer > 0) continue;
      const isIntendedReceiver = this.ball.passTargetId === p.id && this.ball.lastTouchTeam === p.team;
      const reach = p.isGK ? (p.diveTimer > 0 ? 34 : 26) : (isIntendedReceiver ? 27 : 21);
      const maxHeight = p.isGK ? 46 : (isIntendedReceiver ? 28 : 24);
      const dist = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);

      if (dist <= reach && this.ball.z <= maxHeight) {
        const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
        // Goalkeeper parries blistering rising shots instead of magnetically catching
        if (p.isGK && ballSpeed > 520) {
          const deflectX = p.team === 'home' ? 1 : -1;
          const deflectY = this.ball.y > p.y ? 0.65 : -0.65;
          this.ball.vx = deflectX * 260;
          this.ball.vy = deflectY * 240;
          this.ball.vz = 110;
          this.ball.lastTouchTeam = p.team;
          this.ball.lastTouchPlayerId = p.id;
          p.pickupLock = 0.25;
          this.spawnTurfBurst(this.ball.x, this.ball.y, 8, '#ffffff');
          this.audio?.playKick(0.55, 0.3);
          this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.28);
          return;
        }

        // Complete pass stat if received by teammate
        if (this.ball.lastTouchTeam === p.team && this.ball.lastTouchPlayerId !== p.id) {
          this.stats[p.team].passesCompleted += 1;
        }

        for (const other of this.players) other.hasBall = false;
        this.ball.ownerId = p.id;
        this.ball.passTargetId = null;
        this.ball.lastTouchTeam = p.team;
        this.ball.lastTouchPlayerId = p.id;
        p.hasBall = true;
        if (p.isGK) p.aiDecisionTimer = 0.65;
        if (p.team === 'home' && !p.isGK && !this.spectateAI) {
          this.activePlayerId = p.id;
        }
        return;
      }
    }
  }

  #handlePhysicsEvents(events) {
    for (const ev of events) {
      if (ev.type === 'bounce') {
        this.audio?.playBounce(ev.intensity);
      } else if (ev.type === 'post') {
        this.audio?.playPostClang();
        this.cameraShake = Math.max(this.cameraShake, 8);
        this.crowdExcitement = Math.min(1, this.crowdExcitement + 0.35);
        this.spawnTurfBurst(ev.x, ev.y, 12, '#fef08a');
      } else if (ev.type === 'net') {
        this.audio?.playNetSwish();
      }
    }
  }

  #onGoalScored(scoringTeam) {
    this.score[scoringTeam] += 1;
    const club = scoringTeam === 'home' ? this.homeClub : this.awayClub;
    const scorer = this.players.find((p) => p.id === this.ball.lastTouchPlayerId && p.team === scoringTeam)
      ?? this.players.find((p) => p.team === scoringTeam && p.role === 'ST');
    if (scorer) {
      scorer.goals += 1;
      scorer.celebrateTimer = 2.6;
    }

    const minute = Math.max(1, Math.min(90, Math.ceil(this.matchClockSec / 60)));
    const speedKmh = this.ball.lastShotSpeedKmh || 96;
    const shotHeightTag = this.ball.z > 14 ? 'TOP CORNER' : 'LOW DRIVE';
    this.goals.push({
      team: scoringTeam,
      clubCode: club.code,
      minute,
      scorerName: scorer ? `#${scorer.num} ${scorer.name}` : club.name,
      detail: `${speedKmh} KM/H · ${shotHeightTag}`,
    });

    this.phase = 'goal';
    this.phaseTimer = 2.65;
    this.slowMoTimer = 0.45;
    this.crowdWave = 1.0;
    this.crowdExcitement = 1.0;
    this.cameraShake = 11;
    this.ledAlertText = `GOAL! ${club.name.toUpperCase()} · ${scorer ? scorer.name.toUpperCase() : ''}`;
    this.ledAlertTimer = 3.4;
    this.commentary = `GOAL! ${scorer ? `#${scorer.num} ${scorer.name}` : club.name} rifles a ${speedKmh} km/h ${shotHeightTag.toLowerCase()} into the net!`;

    this.banner = {
      kicker: `GOAL · ${club.name.toUpperCase()} · ${minute}'`,
      title: `${scorer ? `#${scorer.num} ${scorer.name.toUpperCase()}` : 'GOAL!'}`,
      sub: `${shotHeightTag} · ${speedKmh} KM/H · ${this.homeClub.code} ${this.score.home} - ${this.score.away} ${this.awayClub.code}`,
      accent: club.primary,
    };

    this.spawnGoalConfetti(scoringTeam);
    this.onGoalEruption?.(scoringTeam, club.primary, this.rng);
    this.audio?.playGoalRoar();
  }

  #stepGoalCelebration(dt) {
    // Keep ball settling inside the net mesh while rippling springs and celebrating scorer animate
    const prevX = this.ball.x;
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.z = Math.max(0, this.ball.z + this.ball.vz * dt);
    this.ball.vx *= 0.86;
    this.ball.vy *= 0.86;
    this.ball.vz -= PHYSICS.gravity * dt;
    if (this.ball.z === 0) this.ball.vz = 0;

    // Clamp inside goal net back wall so the ball never clips through the back of the net
    if (prevX > WORLD.right || this.ball.x > WORLD.right) {
      const backRight = WORLD.right + PITCH.goalDepth - PHYSICS.ballRadius;
      if (this.ball.x > backRight) {
        this.ball.x = backRight;
        this.ball.vx = -Math.abs(this.ball.vx) * 0.25;
        this.nets.right.bulgeVel = Math.max(this.nets.right.bulgeVel, 165);
      }
      this.ball.y = clamp(this.ball.y, WORLD.goalTop + PHYSICS.ballRadius, WORLD.goalBottom - PHYSICS.ballRadius);
    } else if (prevX < WORLD.left || this.ball.x < WORLD.left) {
      const backLeft = WORLD.left - PITCH.goalDepth + PHYSICS.ballRadius;
      if (this.ball.x < backLeft) {
        this.ball.x = backLeft;
        this.ball.vx = Math.abs(this.ball.vx) * 0.25;
        this.nets.left.bulgeVel = Math.max(this.nets.left.bulgeVel, 165);
      }
      this.ball.y = clamp(this.ball.y, WORLD.goalTop + PHYSICS.ballRadius, WORLD.goalBottom - PHYSICS.ballRadius);
    }

    for (const p of this.players) {
      if (p.diveTimer > 0) {
        p.x = clamp(p.x + p.vx * dt, WORLD.left - 18, WORLD.right + 18);
        p.y = clamp(p.y + p.vy * dt, WORLD.goalTop - 16, WORLD.goalBottom + 16);
        p.vx *= 0.9;
        p.vy *= 0.9;
      }
      if (p.celebrateTimer > 0) {
        p.celebrateTimer = Math.max(0, p.celebrateTimer - dt);
        p.x = clamp(p.x + Math.cos(p.facing) * 95 * dt, WORLD.left + 30, WORLD.right - 30);
        p.y = clamp(p.y + Math.sin(p.facing) * 95 * dt, WORLD.top + 30, WORLD.bottom - 30);
        p.stridePhase += dt * 11;
      }
    }
  }

  #beginRestart(outOfBounds) {
    const concedingTouch = this.ball.lastTouchTeam ?? 'home';
    const restartTeam = concedingTouch === 'home' ? 'away' : 'home';
    let x = outOfBounds.x ?? WORLD.centerX;
    let y = outOfBounds.y ?? WORLD.centerY;
    let label = 'THROW-IN';

    if (outOfBounds.kind === 'endline') {
      const defenderSide = outOfBounds.side === 'left' ? 'home' : 'away';
      if (concedingTouch === defenderSide) {
        // Corner kick for attacking side
        label = 'CORNER KICK';
        x = outOfBounds.side === 'left' ? WORLD.left + 12 : WORLD.right - 12;
        y = outOfBounds.y < WORLD.centerY ? WORLD.top + 12 : WORLD.bottom - 12;
      } else {
        // Goal kick for defending keeper
        label = 'GOAL KICK';
        x = outOfBounds.side === 'left' ? WORLD.left + 58 : WORLD.right - 58;
        y = WORLD.centerY;
      }
    }

    this.restartState = { team: restartTeam, x, y, label };
    this.ball.ownerId = null;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.z = 0;
    this.ball.x = x;
    this.ball.y = y;
    this.phase = 'restart';
    this.phaseTimer = 0.65;
    this.audio?.playWhistle('short');
  }

  #completeRestart() {
    if (!this.restartState) {
      this.phase = 'live';
      return;
    }
    const { team, x, y, label } = this.restartState;
    const taker = label === 'GOAL KICK'
      ? this.players.find((p) => p.team === team && p.isGK)
      : findNearestInterceptor(this.players, team, { x, y });

    if (taker) {
      taker.x = clamp(x + (team === 'home' ? -14 : 14), WORLD.left + 12, WORLD.right - 12);
      taker.y = clamp(y, WORLD.top + 12, WORLD.bottom - 12);
      taker.vx = 0;
      taker.vy = 0;
      taker.facing = Math.atan2(WORLD.centerY - taker.y, WORLD.centerX - taker.x);
      for (const p of this.players) p.hasBall = false;
      taker.hasBall = true;
      this.ball.ownerId = taker.id;
      this.ball.x = x;
      this.ball.y = y;
      this.ball.lastTouchTeam = team;
      this.ball.lastTouchPlayerId = taker.id;
      if (team === 'home' && !taker.isGK && !this.spectateAI) {
        this.activePlayerId = taker.id;
      }
    }
    this.restartState = null;
    this.phase = 'live';
  }

  #stepAttractMode(dt) {
    const prevSpectate = this.spectateAI;
    this.spectateAI = true;
    this.#updateHumanAndAI(dt, null);
    separatePlayers(this.players);
    this.#resolveBallOwnershipAndDribble(dt);
    const events = [];
    const phys = stepBallPhysics(this.ball, this.nets, dt, events);
    if (phys.goalScored || phys.outOfBounds) {
      this.arrangeKickoff(phys.goalScored === 'home' ? 'away' : 'home');
    }
    this.spectateAI = prevSpectate;
  }

  #updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.vz -= (pt.kind === 'confetti' ? 140 : 420) * dt;
      if (pt.kind === 'confetti') {
        pt.vx *= 0.985;
        pt.vy *= 0.985;
        pt.rot += pt.vrot * dt;
      }
    }
  }
}
