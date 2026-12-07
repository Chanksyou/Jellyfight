// Shared UI tactile juice: droplet tap ripples, subtle glass hover/press audio, desktop 3D card tilt,
// and WAAPI FLIP handoff from the landed Spin reels into the full selection cards.
// Animates strictly transform and opacity; Reduce effects (body.calm / prefers-reduced-motion) disables motion.
import { sfx } from './sfx.js';

const TIER_IDX = { common: 0, rare: 1, epic: 2, legendary: 3 };
const calm = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = () => matchMedia('(hover: hover)').matches;
const tokMs = (name, fallback) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || fallback;
const tokStr = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

let installed = false;
let tiltCard = null, tiltRaf = 0;
let curRx = 0, curRy = 0, curGx = 0, curGy = 0;
let tgtRx = 0, tgtRy = 0, tgtGx = 0, tgtGy = 0;

function stopTilt() {
  if (tiltRaf) { cancelAnimationFrame(tiltRaf); tiltRaf = 0; }
  if (tiltCard) {
    tiltCard.style.removeProperty('--card-rx');
    tiltCard.style.removeProperty('--card-ry');
    tiltCard.style.removeProperty('--glint-x');
    tiltCard.style.removeProperty('--glint-y');
    tiltCard = null;
  }
  curRx = curRy = curGx = curGy = tgtRx = tgtRy = tgtGx = tgtGy = 0;
}

function stepTilt() {
  tiltRaf = 0;
  if (!tiltCard || !tiltCard.isConnected || calm()) { stopTilt(); return; }
  curRx += (tgtRx - curRx) * 0.22;
  curRy += (tgtRy - curRy) * 0.22;
  curGx += (tgtGx - curGx) * 0.22;
  curGy += (tgtGy - curGy) * 0.22;
  tiltCard.style.setProperty('--card-rx', `${curRx.toFixed(2)}deg`);
  tiltCard.style.setProperty('--card-ry', `${curRy.toFixed(2)}deg`);
  tiltCard.style.setProperty('--glint-x', `${curGx.toFixed(1)}px`);
  tiltCard.style.setProperty('--glint-y', `${curGy.toFixed(1)}px`);
  if (Math.abs(tgtRx - curRx) > 0.04 || Math.abs(tgtRy - curRy) > 0.04) tiltRaf = requestAnimationFrame(stepTilt);
}

function spawnRipple(el, x, y) {
  if (calm()) return;
  const r = el.getBoundingClientRect();
  if (r.width < 10 || r.height < 10) return;
  const size = Math.max(r.width, r.height) * 0.72;
  const cx = x ? x - r.left : r.width * 0.5;
  const cy = y ? y - r.top : r.height * 0.5;
  const dot = document.createElement('span');
  dot.className = 'ui-ripple';
  dot.setAttribute('aria-hidden', 'true');
  dot.style.cssText = `width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;transform:translate3d(${cx}px,${cy}px,0) scale(0.18)`;
  el.appendChild(dot);
  const anim = dot.animate([
    { transform: `translate3d(${cx}px,${cy}px,0) scale(0.18)`, opacity: 0.7 },
    { transform: `translate3d(${cx}px,${cy}px,0) scale(2.2)`, opacity: 0 },
  ], { duration: tokMs('--ui-ripple', 320), easing: tokStr('--ui-ease-settle', 'cubic-bezier(.2,0,0,1)'), fill: 'forwards' });
  anim.onfinish = anim.oncancel = () => dot.remove();
}

export function initUiJuice() {
  if (installed) return;
  installed = true;
  const SEL = '.ui-btn:not(:disabled):not([aria-disabled="true"]), .ui-tile, .jf-pick .ui-card, .tp-tile';
  let lastHover = null;

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || !canHover()) return;
    const el = e.target.closest?.(SEL);
    if (!el || el === lastHover) return;
    lastHover = el;
    const r = el.dataset?.rarity;
    sfx.uiHover(r ? (TIER_IDX[r] ?? 0) : (el.classList.contains('ui-btn--primary') ? 2 : 0));
  }, { passive: true });

  document.addEventListener('pointerout', (e) => {
    if (!lastHover) return;
    const to = e.relatedTarget?.closest?.(SEL);
    if (to !== lastHover) lastHover = null;
    if (tiltCard && (!e.relatedTarget || !tiltCard.contains(e.relatedTarget))) stopTilt();
  }, { passive: true });

  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !canHover() || calm()) return;
    const card = e.target.closest?.('.jf-pick .ui-card');
    if (!card || card.classList.contains('jf-won') || card.classList.contains('jf-burn')) { if (tiltCard) stopTilt(); return; }
    if (card !== tiltCard) { stopTilt(); tiltCard = card; }
    const rect = card.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
    tgtRx = -ny * 6.5;
    tgtRy = nx * 8.5;
    tgtGx = nx * rect.width * 0.24;
    tgtGy = ny * rect.height * 0.16;
    if (!tiltRaf) tiltRaf = requestAnimationFrame(stepTilt);
  }, { passive: true });

  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.(SEL);
    if (!el) return;
    if (tiltCard) stopTilt();
    spawnRipple(el, e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener('click', (e) => {
    const el = e.target.closest?.(SEL);
    if (!el) return;
    // cards already play sfx.pick() via onPick; buttons & tiles play the tactile blown-glass press
    if (!el.classList.contains('ui-card')) sfx.uiPress(el.classList.contains('ui-btn--primary'));
    if (e.isTrusted && e.detail === 0) spawnRipple(el, 0, 0);   // keyboard activation
  }, { passive: true });
}

// WAAPI FLIP handoff: launches each selection card out of its matching landed Spin reel cell
// along a subtle upward arc and fan tilt into its final layout slot (transform + opacity only).
export function flipFromRects(cards, fromRects, delays = []) {
  if (!cards?.length || !fromRects?.length || calm()) return false;
  const dur = tokMs('--spin-handoff', 360);
  const ease = tokStr('--ui-ease-arrive', 'cubic-bezier(.34, 1.5, .64, 1)');
  const mid = (cards.length - 1) / 2;
  let ran = false;
  // Measure all destination rects first in a single layout pass
  const toRects = cards.map((c) => c.getBoundingClientRect());
  cards.forEach((card, i) => {
    const from = fromRects[i], to = toRects[i];
    if (!from || !to || to.width < 10 || to.height < 10) return;
    ran = true;
    card.classList.remove('ui-enter');
    const dx = (from.left + from.width / 2) - (to.left + to.width / 2);
    const dy = (from.top + from.height / 2) - (to.top + to.height / 2);
    const sx = Math.max(0.35, Math.min(1.15, from.width / to.width));
    const sy = Math.max(0.35, Math.min(1.15, from.height / to.height));
    const fan = (i - mid) * 3.2;
    const delay = delays[i] || 0;
    card.animate([
      { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy}) rotate(${-fan * 0.6}deg)`, opacity: 0.92, offset: 0 },
      { transform: `translate3d(${dx * 0.32}px, ${dy * 0.32 - 18}px, 0) scale(${(sx + 1.04) * 0.5}, ${(sy + 1.04) * 0.5}) rotate(${fan}deg)`, opacity: 1, offset: 0.48 },
      { transform: 'translate3d(0, 0, 0) scale(1, 1) rotate(0deg)', opacity: 1, offset: 1 },
    ], { duration: dur, delay, easing: ease, fill: 'backwards' });
    // Secondary follow-through: icon medallion pops as the card settles
    const ic = card.querySelector('.ui-card-icon');
    ic?.animate([
      { transform: 'scale(0.76)', opacity: 0.7 },
      { transform: 'scale(1.12)', opacity: 1, offset: 0.65 },
      { transform: 'scale(1)', opacity: 1 },
    ], { duration: 240, delay: delay + Math.round(dur * 0.55), easing: ease, fill: 'backwards' });
  });
  return ran;
}
