// Unified Keyboard + Mouse input handler with charge meters, aim projection, and hotkeys.

export class InputController {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.keys = new Set();

    this.mouseScreen = { x: 640, y: 360 };
    this.mouseWorld = { x: 720, y: 470 };
    this.mouseActive = false;

    this.shotCharging = false;
    this.shotCharge = 0;
    this.passCharging = false;
    this.passCharge = 0;

    this.pendingActions = [];
    this.#bindEvents();
  }

  update(dt, screenToWorld) {
    if (this.shotCharging) {
      this.shotCharge = Math.min(1, this.shotCharge + dt * 1.45);
    }
    if (this.passCharging) {
      this.passCharge = Math.min(1, this.passCharge + dt * 1.75);
    }
    if (screenToWorld) {
      const world = screenToWorld(this.mouseScreen.x, this.mouseScreen.y);
      this.mouseWorld.x = world.x;
      this.mouseWorld.y = world.y;
    }
  }

  getMoveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    const mag = Math.hypot(x, y);
    if (mag > 0) {
      x /= mag;
      y /= mag;
    }
    return { x, y };
  }

  isSprinting() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  isSecondManPressing() {
    return this.keys.has('KeyF') || this.keys.has('KeyC');
  }

  consumeActions() {
    if (this.pendingActions.length === 0) return [];
    const actions = this.pendingActions;
    this.pendingActions = [];
    return actions;
  }

  resetCharges() {
    this.shotCharging = false;
    this.shotCharge = 0;
    this.passCharging = false;
    this.passCharge = 0;
  }

  #bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();

      if (!e.repeat) {
        if (e.code === 'Space') {
          this.shotCharging = true;
          this.shotCharge = 0.08;
        } else if (e.code === 'KeyE' || e.code === 'KeyJ') {
          this.passCharging = true;
          this.passCharge = 0.08;
        } else if (e.code === 'KeyQ' || e.code === 'KeyL') {
          this.pendingActions.push({ type: 'loft', power: 0.72 });
        } else if (e.code === 'Digit1') {
          this.callbacks.onMentality?.('compact');
        } else if (e.code === 'Digit2') {
          this.callbacks.onMentality?.('balanced');
        } else if (e.code === 'Digit3') {
          this.callbacks.onMentality?.('highPress');
        } else if (e.code === 'KeyP' || e.code === 'Escape') {
          this.callbacks.onPauseToggle?.();
        } else if (e.code === 'KeyM') {
          this.callbacks.onMuteToggle?.();
        }
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.shotCharging) {
        this.pendingActions.push({ type: 'shotOrTackle', power: this.shotCharge });
        this.shotCharging = false;
        this.shotCharge = 0;
      } else if ((e.code === 'KeyE' || e.code === 'KeyJ') && this.passCharging) {
        this.pendingActions.push({ type: 'passOrSwitch', power: this.passCharge });
        this.passCharging = false;
        this.passCharge = 0;
      }
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetCharges();
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreen.x = e.clientX - rect.left;
      this.mouseScreen.y = e.clientY - rect.top;
      this.mouseActive = true;
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.callbacks.onUserGesture) this.callbacks.onUserGesture();
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreen.x = e.clientX - rect.left;
      this.mouseScreen.y = e.clientY - rect.top;
      this.mouseActive = true;

      if (e.button === 0) {
        this.shotCharging = true;
        this.shotCharge = 0.08;
      } else if (e.button === 2) {
        this.passCharging = true;
        this.passCharge = 0.08;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.shotCharging) {
        this.pendingActions.push({ type: 'shotOrTackle', power: this.shotCharge });
        this.shotCharging = false;
        this.shotCharge = 0;
      } else if (e.button === 2 && this.passCharging) {
        this.pendingActions.push({ type: 'passOrSwitch', power: this.passCharge });
        this.passCharging = false;
        this.passCharge = 0;
      }
    });
  }
}
