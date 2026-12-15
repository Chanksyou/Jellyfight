// Keyboard + mouse state. Mouse movement is accumulated and consumed each frame.
export class Input {
  constructor(element) {
    this.keys = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.looked = false;
    this.wheel = 0;
    this.jumpQueued = false;
    this.resetQueued = false;
    this.locked = false;
    this.pointing = false;   // a pick's cursor is up (menu-cursor.js): the captured mouse moves it, not the camera

    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      this.keys.add(e.code);
      if (e.repeat) return; // recover held keys after blur without repeating button actions
      if (e.code === 'Space') this.jumpQueued = true;
      if (e.code === 'KeyR') this.resetQueued = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.dragging = false; });

    this.enabled = true; // main.js turns pointer lock off while menus are open
    // Drag to look (main.js, where the browser won't capture the mouse): the camera turns while a button is held on the game
    this.drag = false;
    this.dragging = false;
    element.addEventListener('click', () => { if (this.enabled && !this.touchOnly && !this.drag && document.pointerLockElement !== element) element.requestPointerLock?.()?.catch?.(() => {}); });   // (never again while held: a new capture shows the browser's banner)
    element.addEventListener('mousedown', () => { if (this.drag && this.enabled) this.dragging = true; });
    element.addEventListener('contextmenu', (e) => { if (this.drag) e.preventDefault(); });   // a right-button drag turns the camera too
    addEventListener('mouseup', () => { this.dragging = false; });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === element;
    });
    addEventListener('mousemove', (e) => {
      if (this.pointing || (!this.locked && !(this.dragging && this.enabled))) return;
      this.mouseDX += e.movementX;
      this.looked = true;   // the player's own turn (thumbs.js): the first-run hint's demo moves the camera without it
      this.mouseDY += e.movementY;
    });
    addEventListener('wheel', (e) => { if (!e.target?.closest?.('[role="dialog"]')) this.wheel += Math.sign(e.deltaY); }, { passive: true });   // a wheel over a screen (the pick screen's roster) scrolls it, never the camera behind
  }

  // -1..1 on each axis
  moveAxes() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (this.touchMove) { x += this.touchMove.x; y += this.touchMove.y; }   // on-screen joystick (touch.js)
    return { x, y };
  }

  get jumpHeld() { return this.keys.has('Space') || !!this.touchJump; }

  consumeMouse() {
    const d = { x: this.mouseDX, y: this.mouseDY, wheel: this.wheel };
    this.mouseDX = this.mouseDY = this.wheel = 0;
    return d;
  }

  consumeJump() { const j = this.jumpQueued; this.jumpQueued = false; return j; }
  consumeReset() { const r = this.resetQueued; this.resetQueued = false; return r; }
}
