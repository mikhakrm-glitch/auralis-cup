// 2.5D Broadcast Perspective camera: trapezoid pitch projection, vertical Z-lift, and exact inverse screenToWorld.

import { WORLD } from './config.js';

export class BroadcastCamera {
  constructor() {
    this.x = WORLD.centerX;
    this.y = WORLD.centerY;
    this.zoom = 0.85;

    // Broadcast perspective tuning: subtle ~30deg elevated TV camera feel
    this.perspStrength = 0.145;
    this.yTilt = 0.79;
    this.zLift = 1.08;

    this.viewW = 1280;
    this.viewH = 720;
    this.centerScreenX = 640;
    this.centerScreenY = 392;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  update(match, viewW, viewH, dt) {
    this.viewW = viewW;
    this.viewH = viewH;

    // Fit full pitch width + both 3D goals + towering North grandstand inside 16:9 viewport
    const fitX = viewW / (WORLD.width * 0.96);
    const fitY = viewH / (WORLD.height * 0.94);
    const baseZoom = Math.min(fitX, fitY);

    let desiredZoom = baseZoom * 1.03;
    let desiredX = WORLD.centerX + (match.ball.x - WORLD.centerX) * 0.1;
    let desiredY = WORLD.centerY + (match.ball.y - WORLD.centerY) * 0.06;

    if (match.phase === 'goal') {
      desiredZoom = baseZoom * 1.11;
      desiredX = WORLD.centerX + (match.ball.x - WORLD.centerX) * 0.22;
      desiredY = WORLD.centerY + (match.ball.y - WORLD.centerY) * 0.14;
    } else if (match.phase === 'title' || match.phase === 'fulltime') {
      desiredZoom = baseZoom * 1.01;
      desiredX = WORLD.centerX;
      desiredY = WORLD.centerY;
    }

    const lerp = Math.min(1, dt * 5.2);
    this.zoom += (desiredZoom - this.zoom) * lerp;
    this.x += (desiredX - this.x) * lerp;
    this.y += (desiredY - this.y) * lerp;

    this.shakeX = match.cameraShake > 0 ? Math.sin(match.elapsedTime * 58) * match.cameraShake : 0;
    this.shakeY = match.cameraShake > 0 ? Math.cos(match.elapsedTime * 49) * match.cameraShake * 0.65 : 0;

    // Anchor pitch center slightly below vertical midpoint to showcase towering North grandstand & scorebug
    this.centerScreenX = viewW * 0.5 + this.shakeX;
    this.centerScreenY = viewH * 0.545 + this.shakeY;
  }

  depthScaleAt(wy) {
    const v = (wy - this.y) / (WORLD.height * 0.5);
    return 1 / Math.max(0.58, 1 - this.perspStrength * v);
  }

  project(wx, wy, wz = 0) {
    const pScale = this.depthScaleAt(wy);
    const scale = this.zoom * pScale;
    const dx = wx - this.x;
    const dy = wy - this.y;
    const sx = this.centerScreenX + dx * scale;
    const sy = this.centerScreenY + dy * this.yTilt * scale - wz * this.zLift * scale;
    return { x: sx, y: sy, scale, pScale };
  }

  screenToWorld(sx, sy) {
    // Exact algebraic inverse on ground plane (wz = 0):
    // sy - cy = (wy - y) * yTilt * zoom / (1 - k * (wy - y) / H2)
    const H2 = WORLD.height * 0.5;
    const k = this.perspStrength;
    const denomBase = this.yTilt * this.zoom;
    const dsy = sy - this.centerScreenY;
    const dy = dsy / (denomBase + (dsy * k) / H2);
    const wy = this.y + dy;
    const scale = this.zoom * this.depthScaleAt(wy);
    const wx = this.x + (sx - this.centerScreenX) / Math.max(0.05, scale);
    return { x: wx, y: wy };
  }
}
