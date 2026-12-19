import { gsap } from 'gsap';

// One place for every animation. Instead of wiring each component, we watch the DOM: whatever appears
// (a new page, loaded data, a modal, a toast) is animated by the first matching rule below.
// Users who ask their OS for reduced motion get none of it.

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'power3.out';
const MAX_STAGGERED = 40; // beyond this, long lists fade in together instead of waiting for a long stagger

// selector -> how it enters. Order matters: the first rule that matches an element wins.
const ENTER = [
  { sel: '.modal, .palette', from: { opacity: 0, y: 24, scale: 0.96 }, to: { duration: 0.32, ease: 'back.out(1.5)' } },
  { sel: '.backdrop', from: { opacity: 0 }, to: { duration: 0.2 } },
  { sel: '.toast', from: { opacity: 0, x: 40 }, to: { duration: 0.35, ease: 'back.out(1.4)' } },
  { sel: '.slideover', from: { x: 440 }, to: { duration: 0.4, ease: 'power4.out' } },
  { sel: '.lb-body', from: { opacity: 0, scale: 0.94 }, to: { duration: 0.35, ease: EASE } },
  { sel: '.page-head', from: { opacity: 0, y: -14 }, to: { duration: 0.4, ease: EASE } },
  { sel: '.stat, .card, .item, .empty, .msg, .drop, .banner, .banner-dark, .tile, .section, .login-hero', from: { opacity: 0, y: 18 }, to: { duration: 0.45, ease: EASE, stagger: 0.05 } },
  { sel: '.photo', from: { opacity: 0, scale: 0.85 }, to: { duration: 0.35, ease: EASE, stagger: 0.03 } },
  { sel: 'main tbody tr', from: { opacity: 0, x: -12 }, to: { duration: 0.3, ease: EASE, stagger: 0.025 } },
  { sel: '.palette li, .tabs button', from: { opacity: 0, y: 6 }, to: { duration: 0.25, ease: EASE, stagger: 0.03 } },
];
const ENTER_SELECTOR = ENTER.map((r) => r.sel).join(',');
const ruleFor = (el) => ENTER.find((r) => el.matches(r.sel));

function animateEntering(elements) {
  const groups = new Map();
  for (const el of elements) {
    if (el.dataset.motion) continue; // each element enters once
    el.dataset.motion = '1';
    const rule = ruleFor(el);
    if (!rule) continue;
    // Elements already inside an animating container (e.g. a card inside a modal) just ride along.
    if (el.parentElement?.closest('.modal, .palette, .slideover, .lb-body')) continue;
    groups.set(rule, [...(groups.get(rule) || []), el]);
  }
  for (const [rule, els] of groups) {
    const to = { ...rule.to, clearProps: 'transform,opacity' };
    if (els.length > MAX_STAGGERED) { to.stagger = 0; }
    const tween = gsap.fromTo(els, rule.from, { ...to, overwrite: 'auto' });
    // Failsafe: if the browser throttles animation frames (background tab, battery saver), still land on the final state.
    setTimeout(() => tween.progress(1), (tween.totalDuration() + 1) * 1000);
  }
}

// Numbers on stat cards count up from 0 to their value.
function countUp(el) {
  if (el.dataset.counted) return;
  el.dataset.counted = '1';
  const node = [...el.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.textContent));
  const match = node && /^(\D*)([\d,]+(?:\.\d+)?)(.*)$/.exec(node.textContent.trim());
  if (!match) return;
  const [, prefix, digits, suffix] = match;
  const target = Number(digits.replace(/,/g, ''));
  const decimals = digits.includes('.') ? digits.split('.')[1].length : 0;
  const counter = { v: 0 };
  gsap.to(counter, {
    v: target, duration: 0.9, ease: 'power2.out',
    onUpdate: () => { node.textContent = `${prefix}${counter.v.toLocaleString('en', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix} `; },
    onComplete: () => { node.textContent = `${prefix}${digits}${suffix} `; },
  });
}

// Press feedback and hover lift, delegated so every present and future control gets them.
const PRESSABLE = 'button, a, .item, .photo, summary, [role=tab], .palette li';
const LIFTABLE = '.stat, .item, .photo, .rail .card';

function wireInteractions() {
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.(PRESSABLE);
    if (el && !el.disabled) gsap.fromTo(el, { scale: 0.95 }, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.5)', overwrite: 'auto', clearProps: 'transform' });
  });
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.(LIFTABLE);
    if (el && !el.contains(e.relatedTarget)) gsap.to(el, { y: -3, duration: 0.25, ease: EASE, overwrite: 'auto' });
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest?.(LIFTABLE);
    if (el && !el.contains(e.relatedTarget)) gsap.to(el, { y: 0, duration: 0.3, ease: EASE, overwrite: 'auto', clearProps: 'transform' });
  });
}

export function startMotion() {
  if (reduced()) return;
  wireInteractions();
  const scanBatch = (roots) => {
    const found = new Set();
    const counters = new Set();
    for (const root of roots) {
      if (root.matches?.(ENTER_SELECTOR)) found.add(root);
      root.querySelectorAll?.(ENTER_SELECTOR).forEach((el) => found.add(el));
      if (root.matches?.('.stat .v')) counters.add(root);
      root.querySelectorAll?.('.stat .v').forEach((el) => counters.add(el));
    }
    if (found.size) animateEntering([...found]);
    counters.forEach(countUp);
  };
  let queue = [];
  let raf = 0;
  const flush = () => {
    raf = 0;
    const batch = queue;
    queue = [];
    if (batch.length) scanBatch(batch);
  };
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) queue.push(n);
    if (queue.length && !raf) raf = requestAnimationFrame(flush); // batch once per frame after React finishes painting
  }).observe(document.body, { childList: true, subtree: true });
  scanBatch([document.body]);
}
