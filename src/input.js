// Keyboard + mouse state. Mouse movement is accumulated and consumed each frame.
const JUMP = 600, JUMP_RATE = 30, LONE = 8;   // a false mouse jump (falseJump): px, px per ms since the last frame began, times the move before it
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
    this.onPoint = null;     // ...by this
    this.last = { x: 0, y: 0 };   // the mouse's last move, false or not (falseJump)
    this.frameAt = 0;             // when the last screen frame began, drawn or not: the frame loop sets it. What the mouse did since comes in one piece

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
      if (this.falseJump(e.movementX, e.movementY)) return;
      if (this.pointing) { this.onPoint?.(e.movementX, e.movementY); return; }
      if (!this.locked && !(this.dragging && this.enabled)) return;
      this.mouseDX += e.movementX;
      this.looked = true;   // the player's own turn (thumbs.js): the first-run hint's demo moves the camera without it
      this.mouseDY += e.movementY;
    });
    addEventListener('wheel', (e) => { if (!e.target?.closest?.('[role="dialog"]')) this.wheel += Math.sign(e.deltaY); }, { passive: true });   // a wheel over a screen (the pick screen's roster) scrolls it, never the camera behind
  }

  // A move nobody's hand made: browsers now and then report one of about half the window's width while they hold the
  // mouse, enough to turn the camera right round in a frame. It comes out of nowhere, where a real flick builds up over
  // a few moves; and a slow frame's moves arrive as one, so the longer the frame the more a real one can be.
  // shortcut: one of size / 30 px a ms still gets by (960 px under about 31 fps, 683 px under 44), and below 60 fps a half turn in 60 ms can
  // lose a piece; time each raw move (getCoalescedEvents) if players report either
  falseJump(x, y) {
    const { last } = this, size = Math.hypot(x, y);
    this.last = { x, y };
    return size > Math.max(JUMP, JUMP_RATE * (performance.now() - this.frameAt)) && (x * last.x + y * last.y) * LONE < size * size;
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
