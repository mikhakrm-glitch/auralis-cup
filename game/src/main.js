// Application bootstrap: wires MatchEngine, MatchRenderer (2.5D Broadcast), MatchHud, InputController, and AudioEngine.

import { PHYSICS } from './config.js';
import { AudioEngine } from './audio.js';
import { InputController } from './input.js';
import { MatchEngine } from './match.js';
import { MatchRenderer } from './renderer.js';
import { MatchHud } from './hud.js';
import { applyShowcaseScene } from './scenes.js';

function bootstrapGame() {
  const canvas = document.getElementById('pitch-canvas');
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') ?? '7') || 7;
  const shot = params.get('shot');

  const audio = new AudioEngine();
  const renderer = new MatchRenderer(canvas);
  const match = new MatchEngine(audio, {
    seed,
    onGoalEruption: (team, color, rng) => renderer.triggerGoalEruption(team, color, rng),
  });

  const input = new InputController(canvas, {
    onUserGesture: () => audio.unlock(),
    onMentality: (mentalityId) => match.setMentality(mentalityId),
    onMuteToggle: () => {
      audio.unlock();
      audio.toggleMute();
    },
    onPauseToggle: () => {
      if (match.phase === 'live' || match.phase === 'kickoff' || match.phase === 'restart') {
        match.paused = !match.paused;
        input.resetCharges();
      }
    },
  });

  const hud = new MatchHud(match, {
    onStartMatch: (options) => {
      audio.unlock();
      input.resetCharges();
      match.startMatch(options);
    },
    onGoldenGoal: () => {
      audio.unlock();
      input.resetCharges();
      match.startGoldenGoal();
    },
    onMuteToggle: () => {
      audio.unlock();
      audio.toggleMute();
    },
    onPauseToggle: () => {
      if (match.phase === 'live' || match.phase === 'kickoff' || match.phase === 'restart') {
        match.paused = !match.paused;
        input.resetCharges();
      }
    },
  });

  window.__AURALIS__ = { match, renderer, input, audio };

  if (shot) {
    applyShowcaseScene(match, input, shot, seed);
    renderer.stepEffects(0.18, match);
    renderer.render(match, input, 1);
    hud.sync(input, audio.muted);
    return;
  }

  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now) {
    const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += rawDt;

    while (accumulator >= PHYSICS.fixedDt) {
      input.update(PHYSICS.fixedDt, (sx, sy) => renderer.screenToWorld(sx, sy));
      match.step(PHYSICS.fixedDt, input);
      renderer.stepEffects(PHYSICS.fixedDt, match);
      accumulator -= PHYSICS.fixedDt;
    }

    renderer.render(match, input, rawDt || PHYSICS.fixedDt);
    hud.sync(input, audio.muted);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrapGame();
