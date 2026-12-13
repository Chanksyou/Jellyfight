// The cursor a pick draws while the mouse stays captured (desktop). Every new capture makes the browser
// show its "… has control of your cursor" banner (Firefox and Chrome alike), so level-up, Treasure and
// Attack upgrade picks keep the capture and point with this instead of letting the mouse go.
// It moves with the captured mouse and hovers and clicks like the real one: pointer events go to whatever
// is under it (ui-juice.js's hover sound, card tilt and ripple play), and .ui-aim stands in for :hover.
const AIM = 'ui-aim';

export class MenuCursor {
  // canvas: what holds the capture; input: its camera turning stops while the cursor is up;
  // active(): a screen is up that wants a cursor (a pick, not its outro)
  constructor({ canvas, input, active }) {
    Object.assign(this, { canvas, input, active });
    this.on = false;
    this.x = this.y = 0;
    this.over = null;
    this.el = document.createElement('div');
    this.el.className = 'menu-cursor';
    this.el.hidden = true;
    document.body.appendChild(this.el);
    addEventListener('mousemove', (e) => { if (this.on) this.move(e.movementX, e.movementY); });
    // under a capture every press lands on the canvas: pass it on to what the cursor points at
    document.addEventListener('mousedown', (e) => { if (this.on && e.button === 0) this.send('pointerdown'); }, true);
    document.addEventListener('click', (e) => {
      const t = this.on && e.target === this.canvas && e.button === 0 && this.over;   // (the click sent on is never the canvas's)
      if (t && !t.closest('button')?.disabled) t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: this.x, clientY: this.y }));
    }, true);
  }

  // each frame: up while the game holds the mouse and a pick is open; it starts in the middle of the screen
  update() {
    const on = document.pointerLockElement === this.canvas && this.active();
    if (on === this.on) return;
    this.on = this.input.pointing = on;
    this.el.hidden = !on;
    if (on) { this.x = innerWidth / 2; this.y = innerHeight / 2; this.move(0, 0); }
    else this.hover(null);
  }

  move(dx, dy) {
    this.x = Math.min(innerWidth - 1, Math.max(0, this.x + dx));
    this.y = Math.min(innerHeight - 1, Math.max(0, this.y + dy));
    this.el.style.transform = `translate3d(${this.x}px, ${this.y}px, 0)`;
    const t = document.elementFromPoint(this.x, this.y);
    this.hover(t === this.canvas ? null : t);
    this.send('pointermove');
  }

  hover(t) {
    if (t === this.over) return;
    const was = this.over;
    this.over = t;
    this.send('pointerout', was, t);
    this.send('pointerover', t, was);
    const aim = t?.closest('.ui-card, .ui-btn');
    for (const el of document.querySelectorAll(`.${AIM}`)) if (el !== aim) el.classList.remove(AIM);
    aim?.classList.add(AIM);
  }

  send(type, t = this.over, relatedTarget = null) {
    t?.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, view: window, pointerType: 'mouse', isPrimary: true, pointerId: 1, clientX: this.x, clientY: this.y, relatedTarget }));
  }
}
