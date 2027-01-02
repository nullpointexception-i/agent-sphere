import { type WebContents, type WebFrameMain } from 'electron';
import { logger } from '../logging/logger';

export interface BrowserCommand {
  commandId?: string;
  action?: string;
  sessionId?: number;
  runId?: number;
  callId?: string;
  tabId?: number;
  url?: string;
  selector?: string;
  text?: string;
  code?: string;
  mode?: string;
  append?: boolean;
  index?: number;
  occurrence?: number;
  ref?: number;
  waitMs?: number;
  ms?: number;
  timeout?: number;
  key?: string;
  codeKey?: string;
  direction?: string;
  amount?: number;
  value?: string;
  label?: string;
  max?: number;
  fileName?: string;
  fileBase64?: string;
  fileType?: string;
  frameId?: number | null;
  scope?: string;
  submit?: boolean;
  fields?: string[];
  selectors?: string[];
  textMax?: number;
  x?: number;
  y?: number;
  format?: string;
  quality?: number;
}

export interface BrowserResult {
  success: boolean;
  data?: unknown;
  error?: string;
  errorCategory?: string;
  method?: string;
  resultType?: string;
  warning?: string;
}

const ERROR_NOT_FOUND = 'not_found';
const ERROR_UNKNOWN = 'unknown';
const ERROR_TIMEOUT = 'timeout';
const ERROR_NOT_INTERACTABLE = 'not_interactable';
const ERROR_WRONG_SITE = 'wrong_site';
const ERROR_CSP = 'csp_blocked';
const ERROR_DETACHED = 'detached';
const ERROR_INVALID_REQUEST = 'invalid_request';
const ERROR_OCCLUDED = 'occluded';

const CDP_OP_TIMEOUT_MS = 15_000;
const CDP_ATTACH_VERSION = '1.3';

/**
 * DOM helper source. Main-frame actions evaluate it inside an isolated world; frame actions evaluate
 * a one-shot factory so no automation global is ever exposed to page scripts.
 */
const PAGE_AGENT_FACTORY = String.raw`((__frameLabel) => {
  const INTERACTIVE_SELECTOR = 'a[href],button,input,textarea,select,[role],[onclick],[tabindex],summary';
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    const s = win ? win.getComputedStyle(el) : null;
    if (!s || s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const docsOf = (frameId) => {
    const topOnly = frameId === 0;
    const docs = [];
    const seen = new Set();
    const walkDoc = (doc) => {
      if (!doc || seen.has(doc)) return;
      seen.add(doc);
      docs.push(doc);
      if (topOnly) return;
      const stack = [doc];
      while (stack.length) {
        const root = stack.pop();
        let all = [];
        try { all = Array.from(root.querySelectorAll('*')); } catch (e) {}
        for (const el of all) {
          if (el.shadowRoot && !seen.has(el.shadowRoot)) stack.push(el.shadowRoot);
          if (el.tagName === 'IFRAME' || el.tagName === 'FRAME') {
            try { if (el.contentDocument) walkDoc(el.contentDocument); } catch (e) {}
          }
        }
      }
    };
    try { walkDoc(document); } catch (e) {}
    return docs;
  };
  const collectElements = (selector, frameId, includeHidden, scope) => {
    const out = [];
    const seen = new Set();
    const useSelector = selector || INTERACTIVE_SELECTOR;
    const pushMatches = (root) => {
      if (!root) return;
      let nodes = [];
      try { nodes = Array.from(root.querySelectorAll(useSelector)); } catch (e) { return; }
      for (const node of nodes) {
        if (seen.has(node)) continue;
        if (!includeHidden && !visible(node)) continue;
        seen.add(node);
        out.push(node);
      }
      let all = [];
      try { all = Array.from(root.querySelectorAll('*')); } catch (e) { return; }
      for (const el of all) {
        if (el.shadowRoot) pushMatches(el.shadowRoot);
      }
    };
    for (const doc of docsOf(frameId)) {
      let roots = [doc];
      if (scope) {
        roots = [];
        try {
          for (const s of Array.from(doc.querySelectorAll(scope))) {
            if (includeHidden || visible(s)) roots.push(s);
          }
        } catch (e) {}
      }
      for (const root of roots) pushMatches(root);
    }
    return out;
  };
  const textOf = (el) => {
    if (!el) return '';
    const raw = el.innerText || el.textContent || '';
    return String(raw).replace(/\s+/g, ' ').trim().slice(0, 240);
  };
  const labelOf = (el) => {
    if (!el) return '';
    const attr = el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('title'));
    if (attr) return String(attr).trim();
    if (el.value != null && typeof el.value === 'string') return el.value.trim();
    return textOf(el);
  };
  const tagOf = (el) => (el && el.tagName ? String(el.tagName).toLowerCase() : '');
  const describeEl = (el) => {
    if (!el || !el.tagName) return '';
    const tag = tagOf(el);
    const id = el.id ? '#' + el.id : '';
    let cls = '';
    if (el.className && typeof el.className === 'string') {
      cls = el.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).map((c) => '.' + c).join('');
    } else if (el.classList) {
      cls = Array.from(el.classList).slice(0, 3).map((c) => '.' + c).join('');
    }
    return '<' + tag + id + cls + '>';
  };
  const selectorOf = (el) => {
    if (!el || !el.tagName) return '';
    const tag = tagOf(el);
    if (el.id) {
      try { return tag + '#' + CSS.escape(el.id); } catch (e) { return tag + '#' + el.id; }
    }
    let cls = '';
    if (el.className && typeof el.className === 'string') {
      cls = el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => {
        try { return '.' + CSS.escape(c); } catch (e) { return '.' + c; }
      }).join('');
    }
    return tag + cls;
  };
  const frameIndex = (el) => {
    try {
      const win = el.ownerDocument && el.ownerDocument.defaultView;
      if (!win || win === window) return 0;
      let cur = win;
      let index = 0;
      while (cur && cur !== window) {
        const frame = cur.frameElement;
        if (!frame) break;
        const parent = frame.ownerDocument && frame.ownerDocument.defaultView;
        if (!parent) break;
        const frames = Array.from(parent.document.querySelectorAll('iframe,frame'));
        index = frames.indexOf(frame);
        cur = parent;
      }
      return Math.max(1, index + 1);
    } catch (e) { return 0; }
  };
  const reportedFrame = (el) => {
    if (typeof __frameLabel === 'number') return __frameLabel;
    return frameIndex(el);
  };
  const mainPoint = (el) => {
    const r = el.getBoundingClientRect();
    let x = r.left + r.width / 2;
    let y = r.top + r.height / 2;
    let win = el.ownerDocument && el.ownerDocument.defaultView;
    while (win && win !== window) {
      try {
        const frame = win.frameElement;
        if (!frame) break;
        const fr = frame.getBoundingClientRect();
        const parentWin = frame.ownerDocument && frame.ownerDocument.defaultView;
        const cs = parentWin ? parentWin.getComputedStyle(frame) : null;
        const bl = cs ? (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.paddingLeft) || 0) : 0;
        const bt = cs ? (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.paddingTop) || 0) : 0;
        x += fr.left + bl;
        y += fr.top + bt;
        win = parentWin;
      } catch (e) { break; }
    }
    return { x, y, w: r.width, h: r.height };
  };
  const findElement = (p) => {
    p = p || {};
    const frameId = p.frameId === undefined ? null : p.frameId;
    const includeHidden = p.includeHidden === true;
    if (p.ref != null) {
      const list = collectElements(null, frameId, false, null);
      const el = list[Number(p.ref)] || null;
      return { el, count: list.length, ambiguous: null };
    }
    if (p.selector) {
      const list = collectElements(p.selector, frameId, includeHidden, p.scope || null);
      if (!list.length) return { el: null, count: 0, ambiguous: null };
      const index = p.index != null && Number(p.index) > 0 ? Number(p.index) - 1 : 0;
      const el = list[Math.min(index, list.length - 1)] || null;
      return { el, count: list.length, ambiguous: p.index == null && list.length > 1 ? { matches: list.length } : null };
    }
    if (p.text) {
      const needle = String(p.text).toLowerCase();
      const list = collectElements(null, frameId, includeHidden, p.scope || null);
      const want = p.occurrence != null && Number(p.occurrence) > 0 ? Number(p.occurrence) : 1;
      let matched = 0;
      let first = null;
      for (const el of list) {
        const hay = (textOf(el) + ' ' + labelOf(el)).toLowerCase();
        if (!hay.includes(needle)) continue;
        matched++;
        if (!first) first = el;
        if (matched === want) {
          return { el, count: matched, ambiguous: p.occurrence == null && matched > 1 ? { matches: matched } : null };
        }
      }
      if (p.occurrence != null && matched < want) return { el: null, count: matched, ambiguous: null };
      return { el: first, count: matched, ambiguous: p.occurrence == null && matched > 1 ? { matches: matched } : null };
    }
    return { el: null, count: 0, ambiguous: null };
  };
  const assertActionable = (el) => {
    if (!el || !el.isConnected) {
      return { ok: false, error: 'Element is detached from the document', errorCategory: 'detached' };
    }
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    const s = win ? win.getComputedStyle(el) : null;
    if (!s || s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) {
      return { ok: false, error: 'Element is not visible', errorCategory: 'not_interactable' };
    }
    if (el.disabled === true || (el.getAttribute && el.getAttribute('aria-disabled') === 'true')) {
      return { ok: false, error: 'Element is disabled', errorCategory: 'not_interactable' };
    }
    if (s.pointerEvents === 'none') {
      return { ok: false, error: 'Element does not receive pointer events', errorCategory: 'not_interactable' };
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      return { ok: false, error: 'Element has no render box', errorCategory: 'not_interactable' };
    }
    return { ok: true, clickable: true };
  };
  const hitTest = (el) => {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    let hit = null;
    try { hit = el.ownerDocument.elementFromPoint(x, y); } catch (e) {}
    if (!hit) return { hitOk: true, hitDesc: '' };
    let probe = hit;
    if (hit.shadowRoot) {
      try {
        const inner = hit.shadowRoot.elementFromPoint(x, y);
        if (inner) probe = inner;
      } catch (e) {}
    }
    const label = probe.closest ? probe.closest('label') : null;
    const ownLabel = el.closest ? el.closest('label') : null;
    const related = probe === el || el.contains(probe) || probe.contains(el)
      || (label && label.control === el)
      || (ownLabel && ownLabel === probe);
    return { hitOk: Boolean(related), hitDesc: related ? '' : describeEl(probe) };
  };
  const waitStable = async (el, budgetMs) => {
    if (budgetMs <= 0) return true;
    const start = Date.now();
    let last = '';
    while (Date.now() - start <= budgetMs) {
      if (!el.isConnected) return false;
      const r = el.getBoundingClientRect();
      const key = r.left + ',' + r.top + ',' + r.width + ',' + r.height;
      if (key === last) return true;
      last = key;
      await sleep(60);
    }
    return true;
  };
  const frameInfo = () => {
    const frames = [{ frameId: 0, index: 0, url: location.href, title: document.title, accessible: true }];
    try {
      const framesEls = Array.from(document.querySelectorAll('iframe,frame'));
      framesEls.forEach((frame, i) => {
        let url = frame.src || frame.getAttribute('src') || '';
        let accessible = false;
        let interactables = 0;
        let title = '';
        try {
          const doc = frame.contentDocument;
          if (doc) {
            accessible = true;
            url = (doc.location && doc.location.href) || url;
            title = doc.title || '';
            interactables = doc.querySelectorAll(INTERACTIVE_SELECTOR).length;
          }
        } catch (e) {}
        frames.push({ frameId: i + 1, index: i + 1, src: frame.src || frame.getAttribute('src') || '', url, title, accessible, interactables });
      });
    } catch (e) {}
    return frames;
  };
  const pageHints = () => {
    let dialogs = 0;
    try { dialogs = collectElements('[role=dialog],[role=alertdialog],dialog[open]', null, false, null).length; } catch (e) {}
    const active = document.activeElement && document.activeElement !== document.body ? describeEl(document.activeElement) : '';
    return {
      dialogs,
      active,
      viewport: { w: window.innerWidth, h: window.innerHeight, scrollY: Math.round(window.scrollY || 0) },
    };
  };
  const AS = {};
  let cursorOverlay = null;
  let cursorHidden = false;
  const CURSOR_SIZE_PX = 22;
  const CURSOR_LOOP_MIN_TURNS = 1;
  const CURSOR_LOOP_MAX_TURNS = 3;
  const CURSOR_LOOP_RADIUS_MIN = 18;
  const CURSOR_LOOP_RADIUS_MAX = 30;
  const CURSOR_MOVE_BASE_MS = 150;
  const CURSOR_LOOP_MS = 180;
  const CURSOR_SAMPLES_PER_TURN = 24;
  const CURSOR_ANIMATION_TIMEOUT_MARGIN_MS = 150;
  const ensureCursorOverlay = () => {
    if (cursorOverlay && cursorOverlay.host && cursorOverlay.host.isConnected) return cursorOverlay;
    if (!document.documentElement) return null;
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'all: initial; position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 2147483647; pointer-events: none;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = [
      ':host { all: initial; }',
      '.as-cursor { position: fixed; left: 0; top: 0; width: 22px; height: 22px; pointer-events: none; opacity: 0; transform: translate3d(-100px, -100px, 0); transition: opacity 0.16s ease; filter: drop-shadow(0 2px 4px rgba(20, 30, 80, 0.35)); will-change: transform, opacity; }',
      '.as-cursor.is-visible { opacity: 1; }',
      '.as-cursor svg { display: block; width: 22px; height: 22px; }',
      '.as-ripple { position: fixed; left: 0; top: 0; width: 28px; height: 28px; margin: -14px 0 0 -14px; border-radius: 999px; border: 2px solid rgba(69, 83, 238, 0.72); box-shadow: 0 0 12px rgba(69, 83, 238, 0.45); pointer-events: none; opacity: 0; }',
      '.as-ripple.is-wheel { border-color: rgba(101, 117, 255, 0.55); }',
    ].join('\n');
    const cursor = document.createElement('div');
    cursor.className = 'as-cursor';
    cursor.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 2.8 19 12.1l-6.1.7 3.3 6.1-2.6 1.4-3.4-6.2-4.2 4.2z" fill="#ffffff" stroke="#3f4ce0" stroke-width="1.7" stroke-linejoin="round"/></svg>';
    const ripple = document.createElement('div');
    ripple.className = 'as-ripple';
    const centerX = Math.round((window.innerWidth || 0) / 2);
    const centerY = Math.round((window.innerHeight || 0) / 2);
    cursor.style.transform = 'translate3d(' + centerX + 'px, ' + centerY + 'px, 0)';
    shadow.appendChild(style);
    shadow.appendChild(ripple);
    shadow.appendChild(cursor);
    document.documentElement.appendChild(host);
    cursorOverlay = {
      host,
      cursor,
      ripple,
      x: centerX,
      y: centerY,
      anim: null,
      animTimer: 0,
      animDone: null,
      animSeq: 0,
    };
    return cursorOverlay;
  };
  const pulseCursor = (x, y, kind) => {
    const overlay = ensureCursorOverlay();
    if (!overlay || !overlay.ripple) return;
    const ripple = overlay.ripple;
    ripple.className = kind === 'wheel' ? 'as-ripple is-wheel' : 'as-ripple';
    ripple.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
    if (typeof ripple.animate === 'function') {
      try {
        ripple.getAnimations().forEach((animation) => animation.cancel());
      } catch (e) {}
      ripple.animate([
        { opacity: 0.9, transform: 'translate3d(' + x + 'px, ' + y + 'px, 0) scale(0.55)' },
        { opacity: 0, transform: 'translate3d(' + x + 'px, ' + y + 'px, 0) scale(1.45)' },
      ], { duration: 420, easing: 'ease-out' });
    }
  };
  const stopCursorAnimation = (overlay) => {
    if (!overlay) return;
    overlay.animSeq += 1;
    if (overlay.anim) {
      const anim = overlay.anim;
      overlay.anim = null;
      try { anim.cancel(); } catch (e) {}
    }
    if (overlay.animTimer) {
      clearTimeout(overlay.animTimer);
      overlay.animTimer = 0;
    }
    if (overlay.animDone) {
      const done = overlay.animDone;
      overlay.animDone = null;
      done();
    }
  };
  const buildCursorLoopKeyframes = (fromX, fromY, toX, toY) => {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.hypot(dx, dy);
    const ux = dist > 0.001 ? dx / dist : 1;
    const uy = dist > 0.001 ? dy / dist : 0;
    const side = Math.random() < 0.5 ? 1 : -1;
    const nx = -uy * side;
    const ny = ux * side;
    const turns = CURSOR_LOOP_MIN_TURNS + Math.floor(Math.random() * (CURSOR_LOOP_MAX_TURNS - CURSOR_LOOP_MIN_TURNS + 1));
    const radius = CURSOR_LOOP_RADIUS_MIN + Math.random() * (CURSOR_LOOP_RADIUS_MAX - CURSOR_LOOP_RADIUS_MIN);
    const direction = Math.random() < 0.5 ? 1 : -1;
    const steps = turns * CURSOR_SAMPLES_PER_TURN;
    const duration = CURSOR_MOVE_BASE_MS + turns * CURSOR_LOOP_MS;
    const maxX = Math.max(0, (window.innerWidth || 0) - CURSOR_SIZE_PX);
    const maxY = Math.max(0, (window.innerHeight || 0) - CURSOR_SIZE_PX);
    const keyframes = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const theta = direction * turns * Math.PI * 2 * t;
      const baseX = fromX + dx * t;
      const baseY = fromY + dy * t;
      const offsetX = nx * radius * (1 - Math.cos(theta)) + ux * radius * Math.sin(theta);
      const offsetY = ny * radius * (1 - Math.cos(theta)) + uy * radius * Math.sin(theta);
      const px = Math.min(maxX, Math.max(0, baseX + offsetX));
      const py = Math.min(maxY, Math.max(0, baseY + offsetY));
      keyframes.push({ transform: 'translate3d(' + px + 'px, ' + py + 'px, 0)', offset: t });
    }
    keyframes[keyframes.length - 1] = {
      transform: 'translate3d(' + toX + 'px, ' + toY + 'px, 0)',
      offset: 1,
    };
    return { keyframes, duration };
  };
  const animateCursor = (overlay, x, y) => new Promise((resolve) => {
    stopCursorAnimation(overlay);
    const seq = overlay.animSeq;
    const cursor = overlay.cursor;
    const finalTransform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
    const snapToTarget = () => {
      cursor.style.transform = finalTransform;
      overlay.x = x;
      overlay.y = y;
    };
    if (typeof cursor.animate !== 'function') {
      snapToTarget();
      resolve();
      return;
    }
    const path = buildCursorLoopKeyframes(overlay.x, overlay.y, x, y);
    const complete = () => {
      if (overlay.animSeq !== seq) return;
      overlay.animSeq += 1;
      const anim = overlay.anim;
      const timer = overlay.animTimer;
      overlay.anim = null;
      overlay.animTimer = 0;
      overlay.animDone = null;
      if (timer) clearTimeout(timer);
      if (anim) {
        try { anim.cancel(); } catch (e) {}
      }
      snapToTarget();
      resolve();
    };
    let anim = null;
    try {
      anim = cursor.animate(path.keyframes, { duration: path.duration, easing: 'linear', fill: 'forwards' });
    } catch (e) {
      snapToTarget();
      resolve();
      return;
    }
    overlay.anim = anim;
    overlay.animDone = () => resolve();
    overlay.animTimer = setTimeout(complete, path.duration + CURSOR_ANIMATION_TIMEOUT_MARGIN_MS);
    anim.finished.then(complete, () => undefined);
  });
  const showCursor = async (p) => {
    p = p || {};
    const overlay = ensureCursorOverlay();
    if (!overlay) return { ok: false };
    const x = Number.isFinite(Number(p.x)) ? Number(p.x) : 0;
    const y = Number.isFinite(Number(p.y)) ? Number(p.y) : 0;
    overlay.host.style.visibility = cursorHidden ? 'hidden' : 'visible';
    overlay.cursor.classList.add('is-visible');
    if (p.animate === false) {
      stopCursorAnimation(overlay);
      overlay.cursor.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
      overlay.x = x;
      overlay.y = y;
    } else {
      await animateCursor(overlay, x, y);
    }
    if (p.pulse) pulseCursor(x, y, p.kind);
    return { ok: true, x, y };
  };
  AS.cursorShow = async (p) => ({ success: true, data: await showCursor(p) });
  AS.cursorPulse = (p) => {
    p = p || {};
    pulseCursor(Number(p.x) || 0, Number(p.y) || 0, p.kind || 'click');
    return { success: true, data: { ok: true } };
  };
  AS.cursorSuppress = (p) => {
    p = p || {};
    cursorHidden = Boolean(p.suppress);
    if (cursorOverlay && cursorOverlay.host) {
      cursorOverlay.host.style.visibility = cursorHidden ? 'hidden' : 'visible';
    }
    return { success: true, data: { hidden: cursorHidden } };
  };
  AS.locate = async (p) => {
    p = p || {};
    const waitMs = Math.max(0, Math.min(Number(p.waitMs) || 0, 15000));
    const deadline = Date.now() + waitMs;
    let lastError = { ok: false, error: 'element not found', errorCategory: 'not_found' };
    for (;;) {
      const found = findElement(p);
      const el = found.el;
      if (el) {
        const actionable = assertActionable(el);
        if (actionable.ok) {
          try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); } catch (e) {}
          await waitStable(el, Math.min(250, Math.max(0, deadline - Date.now())));
          const pt = mainPoint(el);
          const hit = hitTest(el);
          if (hit.hitOk) {
            return {
              ok: true,
              point: { x: pt.x, y: pt.y },
              tag: tagOf(el),
              text: labelOf(el),
              count: found.count || 1,
              clickable: true,
              hitOk: true,
              hitDesc: '',
              ambiguous: found.ambiguous,
            };
          }
          lastError = {
            ok: false,
            error: 'Element is covered by ' + hit.hitDesc + ' at the action point',
            errorCategory: 'occluded',
            blockedBy: hit.hitDesc,
            hitDesc: hit.hitDesc,
          };
        } else {
          lastError = actionable;
          if (actionable.errorCategory === 'detached') {
            lastError = { ok: false, error: 'element not found', errorCategory: 'not_found' };
          }
        }
      } else {
        lastError = { ok: false, error: 'element not found', errorCategory: 'not_found' };
      }
      if (Date.now() >= deadline) return lastError;
      await sleep(150);
    }
  };
  AS.locatePoint = (x, y) => {
    let hit = null;
    try { hit = document.elementFromPoint(x, y); } catch (e) {}
    const interactive = Boolean(hit && hit !== document.documentElement && hit !== document.body);
    return { ok: true, x, y, interactive, desc: describeEl(hit) };
  };
  AS.getContent = (p) => {
    p = p || {};
    const mode = p.mode || 'snapshot';
    const url = location.href;
    const frameId = p.frameId === undefined ? null : p.frameId;
    if (mode === 'query') {
      const list = collectElements(p.selector, frameId, false, p.scope || null);
      const max = Math.max(1, Math.min(Number(p.max) || 100, 500));
      const data = {
        _url: url,
        count: list.length,
        items: list.slice(0, max).map((el) => ({
          tag: tagOf(el),
          selector: selectorOf(el),
          name: labelOf(el),
          text: textOf(el),
          frame: reportedFrame(el),
        })),
      };
      if (list.length > max) data._hint = 'tooBroad';
      return { success: true, data };
    }
    if (mode === 'extract') {
      if (!p.selector) return { success: false, error: 'selector required for extract mode', errorCategory: 'invalid_request' };
      const all = collectElements(p.selector, frameId, false, p.scope || null);
      const max = Math.max(1, Math.min(Number(p.max) || 100, 500));
      const fields = Array.isArray(p.fields) && p.fields.length ? p.fields : ['text'];
      const cap = Math.max(20, Math.min(Number(p.textMax) || 200, 5000));
      const matches = all.slice(0, max).map((el) => {
        const rec = {};
        for (const field of fields) {
          const f = String(field);
          if (f === 'text') rec.text = textOf(el).slice(0, cap);
          else if (f === 'value') rec.value = el.value != null ? String(el.value).slice(0, cap) : '';
          else if (f === 'href') rec.href = el.href || (el.getAttribute && el.getAttribute('href')) || '';
          else if (f.startsWith('@')) {
            const name = f.slice(1);
            rec[name] = (el.getAttribute && el.getAttribute(name)) || '';
          } else if (f.startsWith('.')) {
            let node = null;
            try { node = el.querySelector(f); } catch (e) {}
            rec[f] = node ? textOf(node).slice(0, cap) : '';
          } else {
            rec[f] = textOf(el).slice(0, cap);
          }
        }
        return rec;
      });
      return { success: true, data: { _url: url, total: all.length, matches } };
    }
    if (mode === 'containers' || mode === 'container') {
      const selectors = Array.isArray(p.selectors) ? p.selectors : [];
      const containers = selectors.map((sel) => {
        const list = collectElements(sel, frameId, false, p.scope || null);
        return {
          selector: sel,
          present: list.length > 0,
          count: list.length,
          sample: list.length ? textOf(list[0]).slice(0, 120) : '',
          frame: list.length ? reportedFrame(list[0]) : 0,
        };
      });
      return { success: true, data: { _url: url, containers, _frames: frameInfo() } };
    }
    if (mode === 'ready') {
      const selectors = Array.isArray(p.selectors) ? p.selectors : [];
      const containers = selectors.map((sel) => {
        const list = collectElements(sel, frameId, false, p.scope || null);
        return {
          selector: sel,
          present: list.length > 0,
          count: list.length,
          sample: list.length ? textOf(list[0]).slice(0, 120) : '',
          frame: list.length ? reportedFrame(list[0]) : 0,
        };
      });
      const missing = containers.filter((c) => !c.present).map((c) => c.selector);
      return {
        success: true,
        data: {
          _url: url,
          _title: document.title,
          ready: missing.length === 0,
          containers,
          missing,
          _frames: frameInfo(),
          _hints: pageHints(),
        },
      };
    }
    if (mode === 'readInput') {
      const found = findElement({ ...p, includeHidden: true });
      const el = found.el;
      if (!el) return { success: false, error: 'input not found', errorCategory: 'not_found' };
      const value = el.value != null ? String(el.value) : (el.textContent || '');
      return { success: true, data: { _url: url, value, _executed: false } };
    }
    if (mode === 'summary') {
      const inputs = collectElements('input,textarea,select', frameId, false, p.scope || null).slice(0, 80).map((el) => ({
        tag: tagOf(el),
        name: labelOf(el),
        type: el.type || '',
        selector: selectorOf(el),
        value: el.type === 'password' ? '' : (el.value || ''),
      }));
      const buttons = collectElements('button,[role=button],input[type=submit],input[type=button]', frameId, false, p.scope || null).slice(0, 80).map((el) => ({
        text: labelOf(el),
        selector: selectorOf(el),
      }));
      const links = collectElements('a[href]', frameId, false, p.scope || null).slice(0, 80).map((el) => ({
        text: textOf(el),
        href: el.href || '',
      }));
      const forms = collectElements('form', frameId, false, p.scope || null).slice(0, 20).map((el) => ({ selector: selectorOf(el), action: el.action || '', method: (el.method || 'get').toLowerCase() }));
      const sections = collectElements('h1,h2,h3,[role=region],section', frameId, false, p.scope || null).slice(0, 50).map((el) => ({ tag: tagOf(el), text: textOf(el).slice(0, 120), selector: selectorOf(el) }));
      const dialogs = collectElements('[role=dialog],[role=alertdialog],dialog[open]', frameId, false, p.scope || null).map((el) => ({ text: textOf(el).slice(0, 200), selector: selectorOf(el) }));
      return {
        success: true,
        data: { _url: url, _title: document.title, inputs, buttons, navLinks: links, forms, sections, dialogs, _frames: frameInfo(), _hints: pageHints() },
      };
    }
    const max = Math.max(1, Math.min(Number(p.max) || 200, 500));
    const all = collectElements(null, frameId, false, null);
    const items = all.slice(0, max).map((el, i) => ({
      ref: i,
      tag: tagOf(el),
      role: (el.getAttribute && el.getAttribute('role')) || '',
      name: labelOf(el),
      text: textOf(el),
      selector: selectorOf(el),
      disabled: Boolean(el.disabled || (el.getAttribute && el.getAttribute('aria-disabled') === 'true')),
      frame: reportedFrame(el),
    }));
    return {
      success: true,
      data: {
        _url: url,
        _title: document.title,
        count: items.length,
        total: all.length,
        items,
        _frames: frameInfo(),
        _hints: pageHints(),
      },
    };
  };
  AS.verify = (p) => {
    const parts = [location.href, document.title, String(Math.round(window.scrollY || 0))];
    const fields = collectElements('input,textarea,select', null, true, null).slice(0, 60);
    for (const el of fields) {
      parts.push((el.type || el.tagName) + '=' + String(el.value || '').slice(0, 80));
    }
    parts.push('n=' + collectElements(null, null, false, null).length);
    let selfHash;
    if (p && (p.selector || p.text || p.ref != null)) {
      const found = findElement(p);
      if (found.el) {
        const el = found.el;
        let value = '';
        try { value = el.value != null ? String(el.value) : ''; } catch (e) {}
        const attr = (name) => {
          try { return el.getAttribute ? String(el.getAttribute(name) || '') : ''; } catch (e) { return ''; }
        };
        const cls = el.className && typeof el.className === 'string' ? el.className : '';
        selfHash = [
          tagOf(el),
          value.slice(0, 120),
          el.checked ? '1' : '0',
          attr('aria-expanded'),
          attr('aria-selected'),
          attr('aria-pressed'),
          cls.slice(0, 120),
          textOf(el).slice(0, 120),
        ].join('|');
      }
    }
    return {
      _url: location.href,
      _title: document.title,
      _hash: parts.join('|'),
      _selfHash: selfHash,
      _hints: pageHints(),
    };
  };
  AS.select = (p) => {
    const found = findElement(p || {});
    const el = found.el;
    if (!el) return { success: false, error: 'select element not found', errorCategory: 'not_found' };
    const val = p && p.value != null ? String(p.value) : null;
    const lab = p && p.label != null ? String(p.label) : null;
    const options = Array.from(el.options || []);
    let chosen = null;
    for (const option of options) {
      const text = String(option.textContent || '').trim();
      if ((val != null && option.value === val)
        || (lab != null && (text === lab || option.label === lab))) {
        chosen = option;
        break;
      }
    }
    if (!chosen && val == null && lab == null && options.length) chosen = options[0];
    if (!chosen) return { success: false, error: 'option not found', errorCategory: 'not_found' };
    el.value = chosen.value;
    try {
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) {}
    return { success: true, data: { value: el.value, label: String(chosen.textContent || '').trim(), _executed: true } };
  };
  AS.upload = (p) => {
    const found = findElement({ ...(p || {}), includeHidden: true });
    const el = found.el;
    if (!el) return { success: false, error: 'file input not found', errorCategory: 'not_found' };
    try {
      const binary = atob((p && p.fileBase64) || '');
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const file = new File([bytes], (p && p.fileName) || 'file', { type: (p && p.fileType) || 'application/octet-stream' });
      const dt = new DataTransfer();
      dt.items.add(file);
      el.files = dt.files;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { success: true, data: { fileName: file.name, size: file.size, _executed: true } };
    } catch (e) {
      return { success: false, error: String((e && e.message) || e), errorCategory: 'unknown' };
    }
  };
  AS.closeDialogs = () => {
    let closed = 0;
    const dialogs = collectElements('[role=dialog],[role=alertdialog],dialog[open]', null, false, null);
    for (const el of dialogs) {
      try {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true }));
        closed++;
      } catch (e) {}
      try {
        const closeBtn = el.querySelector('[aria-label*="close" i],[aria-label*="关闭"],[data-testid*="close" i]');
        if (closeBtn && visible(closeBtn)) closeBtn.click();
      } catch (e) {}
    }
    return { success: true, data: { closed, _executed: true } };
  };
  AS.scrollTo = (p) => {
    const found = findElement(p || {});
    const el = found.el;
    if (!el) return { success: false, error: 'element not found', errorCategory: 'not_found' };
    try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); } catch (e) {}
    return { success: true, data: { scrolled: true, selector: (p && p.selector) || '', _executed: true } };
  };
  AS.exec = async (action, params) => {
    params = params || {};
    try {
      if (action === 'getContent') return AS.getContent(params);
      if (action === 'readInput') return AS.getContent({ ...params, mode: 'readInput' });
      if (action === 'locate') return { success: true, data: await AS.locate(params) };
      if (action === 'locatePoint') return { success: true, data: AS.locatePoint(params.x, params.y) };
      if (action === 'select') return AS.select(params);
      if (action === 'upload') return AS.upload(params);
      if (action === 'closeDialogs') return AS.closeDialogs();
      if (action === 'scroll') return AS.scrollTo(params);
      if (action === 'cursorShow') return AS.cursorShow(params);
      if (action === 'cursorPulse') return AS.cursorPulse(params);
      if (action === 'cursorSuppress') return AS.cursorSuppress(params);
      if (action === 'verify') return { success: true, data: AS.verify(params) };
      return { success: false, error: 'unsupported page action: ' + action, errorCategory: 'unknown' };
    } catch (e) {
      return { success: false, error: String((e && e.message) || e), errorCategory: 'unknown' };
    }
  };
  AS.frameLabel = __frameLabel;
  return { version: 5, AS };
})`;

const PAGE_AGENT_WORLD_ID = 1001;

interface KeySpec {
  key: string;
  code: string;
  keyCode: number;
}

const KEY_MAP: Record<string, KeySpec> = {
  enter: { key: 'Enter', code: 'Enter', keyCode: 13 },
  return: { key: 'Enter', code: 'Enter', keyCode: 13 },
  escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  esc: { key: 'Escape', code: 'Escape', keyCode: 27 },
  tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  arrowdown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  arrowup: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  arrowleft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  arrowright: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 },
  delete: { key: 'Delete', code: 'Delete', keyCode: 46 },
  home: { key: 'Home', code: 'Home', keyCode: 36 },
  end: { key: 'End', code: 'End', keyCode: 35 },
  pageup: { key: 'PageUp', code: 'PageUp', keyCode: 33 },
  pagedown: { key: 'PageDown', code: 'PageDown', keyCode: 34 },
  ' ': { key: ' ', code: 'Space', keyCode: 32 },
  space: { key: ' ', code: 'Space', keyCode: 32 },
  f1: { key: 'F1', code: 'F1', keyCode: 112 },
  f2: { key: 'F2', code: 'F2', keyCode: 113 },
  f3: { key: 'F3', code: 'F3', keyCode: 114 },
  f4: { key: 'F4', code: 'F4', keyCode: 115 },
  f5: { key: 'F5', code: 'F5', keyCode: 116 },
  f6: { key: 'F6', code: 'F6', keyCode: 117 },
  f7: { key: 'F7', code: 'F7', keyCode: 118 },
  f8: { key: 'F8', code: 'F8', keyCode: 119 },
  f9: { key: 'F9', code: 'F9', keyCode: 120 },
  f10: { key: 'F10', code: 'F10', keyCode: 121 },
  f11: { key: 'F11', code: 'F11', keyCode: 122 },
  f12: { key: 'F12', code: 'F12', keyCode: 123 },
};

function keyInfo(key?: string, codeKey?: string): KeySpec {
  const raw = String(key ?? 'Enter');
  const lower = raw.toLowerCase();
  const base = KEY_MAP[lower] ?? { key: raw || 'Enter', code: raw || 'Enter', keyCode: 0 };
  if (!codeKey) return base;
  const mappedCode = keyInfo(codeKey);
  return { key: base.key, code: mappedCode.code, keyCode: mappedCode.keyCode || base.keyCode };
}

function ok(data: unknown, method = 'cdp', extra?: Partial<BrowserResult>): BrowserResult {
  return { success: true, data, method, ...extra };
}

function fail(message: string, errorCategory = ERROR_UNKNOWN, extra?: Partial<BrowserResult>): BrowserResult {
  return { success: false, error: message, errorCategory, ...extra };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function categorizeError(message: string): string {
  if (/timed out|timeout/i.test(message)) return ERROR_TIMEOUT;
  if (/not attached|detached|destroyed|target closed|session closed/i.test(message)) return ERROR_DETACHED;
  if (/content security policy|csp|unsafe-eval|script/i.test(message)) return ERROR_CSP;
  if (/not found/i.test(message)) return ERROR_NOT_FOUND;
  return ERROR_UNKNOWN;
}

export interface BrowserAutomationDeps {
  uploadScreenshot: (base64: string, contentType: string) => Promise<{ fileKey: string }>;
  cursorEnabled?: () => boolean;
}

interface FrameBoundary {
  frame: WebFrameMain;
  frameLabel: number;
  path: WebFrameMain[];
  origin: string;
}

interface CrossFrameTarget {
  frame: WebFrameMain;
  frameLabel: number;
  path: WebFrameMain[];
  localRef?: number;
}

interface CrossContentEntry {
  boundary: FrameBoundary;
  data: Record<string, unknown>;
}

export class BrowserAutomation {
  private readonly queues = new WeakMap<WebContents, Promise<unknown>>();
  private readonly crossRefs = new WeakMap<WebContents, Map<number, CrossFrameTarget>>();
  private readonly pointerPositions = new WeakMap<WebContents, { x: number; y: number }>();

  constructor(private readonly deps: BrowserAutomationDeps) {}

  private attach(wc: WebContents): void {
    if (wc.isDestroyed()) throw new Error('Target tab is detached');
    if (!wc.debugger.isAttached()) {
      wc.debugger.attach(CDP_ATTACH_VERSION);
    }
  }

  private async sendOnce(
    wc: WebContents,
    method: string,
    params: Record<string, unknown>,
    sessionId: string | undefined,
    timeoutMs: number,
  ): Promise<unknown> {
    this.attach(wc);
    let timer: NodeJS.Timeout | undefined;
    try {
      const command = sessionId
        ? wc.debugger.sendCommand(method, params, sessionId)
        : wc.debugger.sendCommand(method, params);
      return await Promise.race([
        command,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`CDP command timed out: ${method}`)), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** Serializes CDP commands per tab so attach/evaluate/input never interleave. */
  private send(
    wc: WebContents,
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
    timeoutMs = CDP_OP_TIMEOUT_MS,
  ): Promise<unknown> {
    const run = async (): Promise<unknown> => {
      try {
        return await this.sendOnce(wc, method, params, sessionId, timeoutMs);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/not attached|detached/i.test(message) && !wc.isDestroyed()) {
          // Self-heal a detach race once.
          await Promise.resolve();
          return await this.sendOnce(wc, method, params, sessionId, timeoutMs);
        }
        throw error;
      }
    };
    const previous = this.queues.get(wc) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(run);
    this.queues.set(wc, next.catch(() => undefined));
    return next;
  }

  private evalPage<T>(wc: WebContents, expression: string, timeoutMs = CDP_OP_TIMEOUT_MS): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    return Promise.race([
      wc.executeJavaScriptInIsolatedWorld(
        PAGE_AGENT_WORLD_ID,
        [{ code: expression }],
        true,
      ) as Promise<T>,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Page evaluation timed out')), timeoutMs);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }

  /**
   * Runs page-provided executeJS code in the MAIN world. DOM helpers stay isolated in evalPage;
   * executeJS must see the same page globals and JS state as the Chrome extension path.
   */
  private evalMainWorld<T>(wc: WebContents, expression: string, timeoutMs = CDP_OP_TIMEOUT_MS): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    return Promise.race([
      wc.executeJavaScript(expression, true) as Promise<T>,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`executeJS (MAIN world) timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }

  private async ensurePageAgent(wc: WebContents): Promise<void> {
    const installed = await this.evalPage<boolean>(
      wc,
      'Boolean(window.__asDesktopAgent && window.__asDesktopAgent.version === 5)',
      5_000,
    ).catch(() => false);
    if (!installed) {
      await this.evalPage(
        wc,
        `window.__asDesktopAgent = (${PAGE_AGENT_FACTORY})(undefined); true`,
        5_000,
      );
    }
  }

  private async pageAction(
    wc: WebContents,
    action: string,
    params: BrowserCommand | Record<string, unknown>,
    timeoutMs = CDP_OP_TIMEOUT_MS,
  ): Promise<Record<string, unknown> | null> {
    await this.ensurePageAgent(wc);
    const expression = `window.__asDesktopAgent.AS.exec(${JSON.stringify(action)}, ${JSON.stringify(params)})`;
    const result = await this.evalPage<Record<string, unknown> | null>(wc, expression, timeoutMs);
    return result && typeof result === 'object' ? result : null;
  }

  private async evalFrame<T>(
    frame: WebFrameMain,
    expression: string,
    timeoutMs = CDP_OP_TIMEOUT_MS,
  ): Promise<T> {
    if (frame.isDestroyed()) throw new Error('Frame is detached');
    let timer: NodeJS.Timeout | undefined;
    return Promise.race([
      frame.executeJavaScript(expression, true) as Promise<T>,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Frame evaluation timed out')), timeoutMs);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }

  private async frameAction(
    frame: WebFrameMain,
    frameLabel: number,
    action: string,
    params: BrowserCommand | Record<string, unknown>,
    timeoutMs = CDP_OP_TIMEOUT_MS,
  ): Promise<Record<string, unknown> | null> {
    // Frames use a one-shot factory so no persistent automation global is left on window.
    const expression = `(() => { const __asAgent = (${PAGE_AGENT_FACTORY})(${JSON.stringify(frameLabel)}); return __asAgent.AS.exec(${JSON.stringify(action)}, ${JSON.stringify(params)}); })()`;
    const result = await this.evalFrame<Record<string, unknown> | null>(frame, expression, timeoutMs);
    return result && typeof result === 'object' ? result : null;
  }

  private safeChildFrames(frame: WebFrameMain): WebFrameMain[] {
    try {
      if (frame.isDestroyed()) return [];
      return frame.frames ?? [];
    } catch {
      return [];
    }
  }

  private safeOrigin(frame: WebFrameMain): string {
    try {
      return frame.origin || '';
    } catch {
      return '';
    }
  }

  /**
   * Same-origin subtrees are handled inside the injected page agent; frames whose origin differs
   * from the nearest agent frame are cross-origin boundaries that need their own frame agent.
   */
  private crossOriginBoundaries(wc: WebContents): FrameBoundary[] {
    const root = (() => {
      try {
        return wc.isDestroyed() ? null : wc.mainFrame;
      } catch {
        return null;
      }
    })();
    if (!root) return [];
    const out: FrameBoundary[] = [];
    const walk = (frame: WebFrameMain, agentOrigin: string, path: WebFrameMain[], topLabel: number): void => {
      this.safeChildFrames(frame).forEach((child, index) => {
        if (child.isDestroyed()) return;
        const origin = this.safeOrigin(child);
        const childPath = [...path, child];
        const childLabel = path.length === 0 ? index + 1 : topLabel;
        if (origin === agentOrigin) {
          walk(child, agentOrigin, childPath, childLabel);
        } else {
          out.push({ frame: child, frameLabel: childLabel, path: childPath, origin });
          walk(child, origin, childPath, childLabel);
        }
      });
    };
    walk(root, this.safeOrigin(root), [], 0);
    return out;
  }

  private selectBoundaries(wc: WebContents, frameId: number | null | undefined): FrameBoundary[] {
    if (frameId === 0) return [];
    const boundaries = this.crossOriginBoundaries(wc);
    if (frameId == null) return boundaries;
    return boundaries.filter((boundary) => boundary.frameLabel === frameId);
  }

  private async frameOffsetToRoot(
    wc: WebContents,
    path: WebFrameMain[],
  ): Promise<{ x: number; y: number }> {
    let offsetX = 0;
    let offsetY = 0;
    let scale = 1;
    const root = (() => {
      try {
        return wc.isDestroyed() ? null : wc.mainFrame;
      } catch {
        return null;
      }
    })();
    if (!root) return { x: 0, y: 0 };
    for (let i = 0; i < path.length; i++) {
      if (path[i].isDestroyed()) break;
      const parent = i === 0 ? root : path[i - 1];
      if (parent.isDestroyed()) break;
      const children = this.safeChildFrames(parent);
      const childIndex = children.findIndex(
        (child) => !child.isDestroyed() && child.frameTreeNodeId === path[i].frameTreeNodeId,
      );
      if (childIndex < 0) break;
      const rect = await this.evalFrame<{
        x?: number;
        y?: number;
        scaleX?: number;
        scaleY?: number;
      } | null>(
        parent,
        `(() => {
          const frame = document.querySelectorAll('iframe,frame')[${childIndex}];
          if (!frame) return null;
          const rect = frame.getBoundingClientRect();
          const style = getComputedStyle(frame);
          const borderLeft = parseFloat(style.borderLeftWidth) || 0;
          const borderTop = parseFloat(style.borderTopWidth) || 0;
          const paddingLeft = parseFloat(style.paddingLeft) || 0;
          const paddingTop = parseFloat(style.paddingTop) || 0;
          const offsetWidth = frame.offsetWidth || rect.width || 1;
          const offsetHeight = frame.offsetHeight || rect.height || 1;
          return {
            x: rect.left + borderLeft + paddingLeft,
            y: rect.top + borderTop + paddingTop,
            scaleX: frame.clientWidth ? frame.clientWidth / offsetWidth : 1,
            scaleY: frame.clientHeight ? frame.clientHeight / offsetHeight : 1,
          };
        })()`,
        3_000,
      ).catch(() => null);
      if (!rect || typeof rect.x !== 'number' || typeof rect.y !== 'number') break;
      offsetX += rect.x * scale;
      offsetY += rect.y * scale;
      if (typeof rect.scaleX === 'number' && rect.scaleX > 0) scale *= rect.scaleX;
      if (typeof rect.scaleY === 'number' && rect.scaleY > 0) scale *= rect.scaleY;
    }
    return { x: offsetX, y: offsetY };
  }

  private async locateInFrame(
    wc: WebContents,
    target: CrossFrameTarget,
    params: Record<string, unknown>,
    timeoutMs = CDP_OP_TIMEOUT_MS,
  ): Promise<Record<string, unknown> | null> {
    const response = await this.frameAction(target.frame, target.frameLabel, 'locate', params, timeoutMs)
      .catch(() => null);
    if (!response?.success) {
      return {
        ok: false,
        error: response?.error || 'locate failed',
        errorCategory: response?.errorCategory || ERROR_NOT_FOUND,
      };
    }
    if (!isRecord(response.data)) {
      return { ok: false, error: 'locate failed', errorCategory: ERROR_NOT_FOUND };
    }
    const data = { ...response.data } as Record<string, unknown>;
    if (data.ok === true && isRecord(data.point)) {
      const point = data.point as { x?: unknown; y?: unknown };
      if (typeof point.x === 'number' && typeof point.y === 'number') {
        const offset = await this.frameOffsetToRoot(wc, target.path);
        data.point = { x: point.x + offset.x, y: point.y + offset.y };
      }
      data._targetFrame = target;
    }
    return data;
  }

  private mergeContainers(
    command: BrowserCommand,
    topData: Record<string, unknown>,
    entries: CrossContentEntry[],
  ): Array<Record<string, unknown>> {
    const merged = new Map<string, Record<string, unknown>>();
    const add = (container: unknown): void => {
      if (!isRecord(container) || typeof container.selector !== 'string') return;
      const selector = container.selector;
      const count = typeof container.count === 'number' ? container.count : 0;
      const existing = merged.get(selector);
      if (!existing) {
        merged.set(selector, { ...container, present: count > 0, count });
        return;
      }
      existing.count = (typeof existing.count === 'number' ? existing.count : 0) + count;
      existing.present = (existing.count as number) > 0;
      if (!existing.sample && container.sample) existing.sample = container.sample;
      if (!existing.frame && container.frame) existing.frame = container.frame;
    };
    if (Array.isArray(topData.containers)) topData.containers.forEach(add);
    for (const entry of entries) {
      if (Array.isArray(entry.data.containers)) entry.data.containers.forEach(add);
    }
    if (Array.isArray(command.selectors) && command.selectors.length) {
      return command.selectors.map((selector) => merged.get(selector) ?? {
        selector,
        present: false,
        count: 0,
        sample: '',
        frame: 0,
      });
    }
    return [...merged.values()];
  }

  private mergeFrames(
    topData: Record<string, unknown>,
    entries: CrossContentEntry[],
  ): unknown[] {
    const frames = Array.isArray(topData._frames)
      ? (topData._frames as Array<Record<string, unknown>>).map((frame) => ({ ...frame }))
      : [];
    for (const entry of entries) {
      if (entry.boundary.path.length !== 1) continue;
      const childFrames = Array.isArray(entry.data._frames) ? entry.data._frames : [];
      const rootFrame = childFrames.find((frame) => isRecord(frame) && frame.frameId === 0);
      const target = frames.find((frame) => frame.frameId === entry.boundary.frameLabel);
      if (target && isRecord(rootFrame)) {
        target.accessible = true;
        if (typeof rootFrame.url === 'string' && rootFrame.url) target.url = rootFrame.url;
        if (typeof rootFrame.title === 'string' && rootFrame.title) target.title = rootFrame.title;
      }
    }
    return frames;
  }

  private mergeCrossContent(
    wc: WebContents,
    command: BrowserCommand,
    topData: Record<string, unknown>,
    entries: CrossContentEntry[],
  ): Record<string, unknown> {
    const mode = command.mode || 'snapshot';
    if (mode === 'containers' || mode === 'container') {
      return {
        ...topData,
        containers: this.mergeContainers(command, topData, entries),
        _frames: this.mergeFrames(topData, entries),
      };
    }
    if (mode === 'ready') {
      const containers = this.mergeContainers(command, topData, entries);
      const missing = containers
        .filter((container) => container.present !== true)
        .map((container) => String(container.selector || ''));
      return {
        ...topData,
        containers,
        ready: missing.length === 0,
        missing,
        _frames: this.mergeFrames(topData, entries),
      };
    }
    if (mode === 'query') {
      const items = Array.isArray(topData.items) ? [...topData.items] : [];
      let count = typeof topData.count === 'number' ? topData.count : items.length;
      let tooBroad = topData._hint === 'tooBroad';
      for (const entry of entries) {
        if (Array.isArray(entry.data.items)) items.push(...entry.data.items);
        if (typeof entry.data.count === 'number') count += entry.data.count;
        if (entry.data._hint === 'tooBroad') tooBroad = true;
      }
      return {
        ...topData,
        count,
        items,
        ...(tooBroad ? { _hint: 'tooBroad' } : {}),
      };
    }
    if (mode === 'extract') {
      const matches = Array.isArray(topData.matches) ? [...topData.matches] : [];
      let total = typeof topData.total === 'number' ? topData.total : matches.length;
      for (const entry of entries) {
        if (Array.isArray(entry.data.matches)) matches.push(...entry.data.matches);
        if (typeof entry.data.total === 'number') total += entry.data.total;
      }
      return { ...topData, total, matches };
    }
    if (mode === 'summary') {
      const keys = ['inputs', 'buttons', 'navLinks', 'forms', 'sections', 'dialogs'];
      const merged: Record<string, unknown> = { ...topData };
      for (const key of keys) {
        const list = Array.isArray(topData[key]) ? [...(topData[key] as unknown[])] : [];
        for (const entry of entries) {
          if (Array.isArray(entry.data[key])) list.push(...(entry.data[key] as unknown[]));
        }
        merged[key] = list;
      }
      merged._frames = this.mergeFrames(topData, entries);
      return merged;
    }
    // snapshot (default): merge items with global refs and remember ref -> cross frame mapping.
    const max = Math.max(1, Math.min(Number(command.max) || 200, 500));
    const items = Array.isArray(topData.items)
      ? (topData.items as Array<Record<string, unknown>>).map((item) => ({ ...item }))
      : [];
    let total = typeof topData.total === 'number' ? topData.total : (typeof topData.count === 'number' ? topData.count : items.length);
    const refs = new Map<number, CrossFrameTarget>();
    for (const entry of entries) {
      const crossItems = Array.isArray(entry.data.items) ? entry.data.items : [];
      total += typeof entry.data.total === 'number'
        ? entry.data.total
        : (typeof entry.data.count === 'number' ? entry.data.count : crossItems.length);
      for (const rawItem of crossItems) {
        if (items.length >= max) break;
        if (!isRecord(rawItem)) continue;
        const localRef = typeof rawItem.ref === 'number' ? rawItem.ref : null;
        const globalRef = items.length;
        const item = { ...rawItem, ref: globalRef, frame: entry.boundary.frameLabel };
        items.push(item);
        if (localRef != null) {
          refs.set(globalRef, {
            frame: entry.boundary.frame,
            frameLabel: entry.boundary.frameLabel,
            path: entry.boundary.path,
            localRef,
          });
        }
      }
    }
    this.crossRefs.set(wc, refs);
    return {
      ...topData,
      count: items.length,
      total,
      items,
      _frames: this.mergeFrames(topData, entries),
    };
  }

  private async collectCrossContent(
    wc: WebContents,
    command: BrowserCommand,
    timeoutMs = CDP_OP_TIMEOUT_MS,
  ): Promise<Array<{ boundary: FrameBoundary; result: Record<string, unknown> | null }>> {
    const boundaries = this.selectBoundaries(wc, command.frameId);
    if (!boundaries.length) return [];
    return Promise.all(boundaries.map(async (boundary) => {
      const result = await this.frameAction(boundary.frame, boundary.frameLabel, 'getContent', command, timeoutMs)
        .catch(() => null);
      return { boundary, result };
    }));
  }

  private async runGetContent(
    wc: WebContents,
    command: BrowserCommand,
    timeoutMs = CDP_OP_TIMEOUT_MS,
  ): Promise<Record<string, unknown> | null> {
    const mode = command.mode || 'snapshot';
    if (mode === 'snapshot') this.crossRefs.set(wc, new Map());
    const boundaries = this.selectBoundaries(wc, command.frameId);
    if (!boundaries.length) {
      const result = await this.pageAction(wc, 'getContent', command, timeoutMs);
      if (!result) return null;
      return result;
    }
    const [topResult, crossResults] = await Promise.all([
      this.pageAction(wc, 'getContent', command, timeoutMs),
      this.collectCrossContent(wc, command, timeoutMs),
    ]);
    const entries: CrossContentEntry[] = crossResults
      .filter((item) => item.result?.success && isRecord(item.result.data))
      .map((item) => ({
        boundary: item.boundary,
        data: item.result?.data as Record<string, unknown>,
      }));
    if (mode === 'readInput') {
      if (topResult?.success) return topResult;
      for (const item of crossResults) {
        if (item.result?.success) return item.result;
      }
      return topResult;
    }
    if (!topResult?.success || !isRecord(topResult.data)) {
      return topResult;
    }
    if (!entries.length) {
      return topResult;
    }
    return {
      ...topResult,
      data: this.mergeCrossContent(wc, command, topResult.data, entries),
    };
  }

  async currentUrl(wc: WebContents): Promise<string> {
    try {
      return await this.evalPage<string>(wc, 'location.href', 3_000);
    } catch {
      return wc.getURL();
    }
  }

  private async assertAllowedUrl(wc: WebContents, expectedOrigin?: string): Promise<string | null> {
    if (!expectedOrigin) return null;
    const url = await this.currentUrl(wc);
    try {
      if (new URL(url).host !== new URL(expectedOrigin).host) {
        return `Controlled tab left the target site (actual ${url}, target ${expectedOrigin}). Navigate back to the main site before continuing; do not operate on the wrong page.`;
      }
    } catch {
      // Ignore malformed URL.
    }
    return null;
  }

  async navigate(
    wc: WebContents,
    command: BrowserCommand,
    context: { onOrigin?: (origin: string) => void },
  ): Promise<BrowserResult> {
    const url = normalizeUrl(command.url || '');
    if (!url) return fail('valid http/https url is required for navigate', ERROR_INVALID_REQUEST);
    const timeoutMs = command.timeout && command.timeout > 0
      ? Math.max(2_000, Math.min(30_000, command.timeout * 1_000))
      : 30_000;
    try {
      await Promise.race([
        wc.loadURL(url),
        new Promise<never>((_, reject) => setTimeout(
          () => reject(new Error('Navigation timed out')),
          timeoutMs,
        )),
      ]);
      await this.waitIdle(wc, Math.min(10_000, timeoutMs));
      await this.restoreCursor(wc);
      const actual = (await this.currentUrl(wc)) || url;
      try {
        context.onOrigin?.(new URL(actual).origin);
      } catch {
        try { context.onOrigin?.(new URL(url).origin); } catch { /* ignore */ }
      }
      const redirected = actual !== url;
      return ok({ url: actual, redirected }, 'navigate');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/ERR_ABORTED/i.test(message)) {
        await this.restoreCursor(wc);
        const actual = (await this.currentUrl(wc)) || url;
        try { context.onOrigin?.(new URL(actual).origin); } catch { /* ignore */ }
        return ok({ url: actual, redirected: actual !== url }, 'navigate');
      }
      return fail(message, categorizeError(message));
    }
  }

  private async waitIdle(wc: WebContents, budgetMs = 10_000): Promise<void> {
    const start = Date.now();
    while (!wc.isDestroyed() && wc.isLoading() && Date.now() - start < budgetMs) {
      await sleep(100);
    }
    await sleep(120);
  }

  async execute(
    wc: WebContents,
    command: BrowserCommand,
    context: { targetOrigin?: string; onOrigin?: (origin: string) => void },
  ): Promise<BrowserResult> {
    const action = command.action || '';
    try {
      if (action === 'navigate') return await this.navigate(wc, command, context);
      const hostError = await this.assertAllowedUrl(wc, context.targetOrigin);
      if (hostError) return fail(hostError, ERROR_WRONG_SITE);

      if (action === 'executeJS') return await this.executeJs(wc, command);
      if (action === 'getContent' && command.mode === 'axtree') return await this.axTree(wc);
      if (action === 'screenshot') return await this.screenshot(wc, command);
      if (action === 'clickAt') return await this.clickAt(wc, command);
      if (action === 'click' || action === 'hover') {
        return await this.pointerAction(wc, action, command);
      }
      if (action === 'type') return await this.typeAction(wc, command);
      if (action === 'key') return await this.keyAction(wc, command);
      if (action === 'scroll' && !(command.selector || command.text || command.ref != null)) {
        return await this.scrollPage(wc, command);
      }
      if (action === 'getContent') {
        return await this.getContent(wc, command);
      }
      if (action === 'closeDialogs') {
        const top = await this.pageAction(wc, 'closeDialogs', command);
        let closed = top?.success && isRecord(top.data) && typeof top.data.closed === 'number'
          ? top.data.closed
          : 0;
        let anySuccess = Boolean(top?.success);
        for (const boundary of this.selectBoundaries(wc, command.frameId)) {
          const result = await this.frameAction(boundary.frame, boundary.frameLabel, 'closeDialogs', command)
            .catch(() => null);
          if (result?.success) {
            anySuccess = true;
            if (isRecord(result.data) && typeof result.data.closed === 'number') {
              closed += result.data.closed;
            }
          }
        }
        if (anySuccess) return ok({ closed, _executed: true }, 'dom');
        return fail(String(top?.error || 'closeDialogs failed'), String(top?.errorCategory || ERROR_UNKNOWN));
      }
      if (action === 'select' || action === 'upload' || action === 'scroll') {
        const before = await this.safeVerify(wc, command);
        const result = await this.pageActionAcrossFrames(wc, action, command);
        if (result?.success) {
          const after = await this.safeVerify(wc, command);
          const data = isRecord(result.data) ? { ...result.data } : result.data;
          if (isRecord(data)) {
            data.changed = before._hash !== after._hash;
            data.selfChanged = this.targetChanged(before, after);
          }
          return ok(data, 'dom');
        }
        return fail(String(result?.error || `${action} failed`), String(result?.errorCategory || ERROR_NOT_FOUND));
      }
      const result = await this.pageActionAcrossFrames(wc, action, command);
      if (result?.success) return ok(result.data, 'dom');
      return fail(String(result?.error || `unsupported action: ${action}`), String(result?.errorCategory || ERROR_UNKNOWN));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`browser command failed action=${action} error=${message}`);
      return fail(message, categorizeError(message));
    }
  }

  private async pageActionAcrossFrames(
    wc: WebContents,
    action: string,
    command: BrowserCommand,
  ): Promise<Record<string, unknown> | null> {
    const top = await this.pageAction(wc, action, command);
    if (top?.success) return top;
    for (const boundary of this.selectBoundaries(wc, command.frameId)) {
      const result = await this.frameAction(boundary.frame, boundary.frameLabel, action, command)
        .catch(() => null);
      if (result?.success) return result;
    }
    return top;
  }

  private async getContent(wc: WebContents, command: BrowserCommand): Promise<BrowserResult> {
    if (command.mode === 'ready' && command.waitMs != null && command.waitMs > 0) {
      const budget = Math.max(0, Math.min(command.waitMs, 25_000));
      const deadline = Date.now() + budget;
      let last: Record<string, unknown> | null = null;
      for (;;) {
        last = await this.runGetContent(
          wc,
          command,
          Math.min(10_000, Math.max(2_000, deadline - Date.now())),
        );
        if (last?.success && isRecord(last.data) && last.data.ready === true) {
          return ok(last.data, 'dom');
        }
        if (Date.now() >= deadline) break;
        await sleep(250);
      }
      if (last?.success) return ok(last.data, 'dom');
      return fail(String(last?.error || 'ready check failed'), String(last?.errorCategory || ERROR_UNKNOWN));
    }
    const result = await this.runGetContent(wc, command);
    if (result?.success) return ok(result.data, 'dom');
    return fail(String(result?.error || 'getContent failed'), String(result?.errorCategory || ERROR_UNKNOWN));
  }

  private async executeJs(wc: WebContents, command: BrowserCommand): Promise<BrowserResult> {
    const code = command.code || '';
    if (!code.trim()) {
      return fail('code is required for executeJS action', ERROR_INVALID_REQUEST, { method: 'scripting' });
    }
    const timeoutMs = command.timeout && command.timeout > 0
      ? Math.max(2_000, Math.min(27_000, command.timeout * 1_000))
      : 27_000;
    const wrapped = `(async () => { const __asR = await (async () => { ${code}\n })(); return { __asV: __asR === void 0 ? "__AS_VOID__" : __asR, __asT: (typeof document !== "undefined" ? document.title : "") }; })()`;
    const startedAt = Date.now();
    try {
      const result = await this.evalMainWorld<{ __asV?: unknown; __asT?: string } | unknown>(wc, wrapped, timeoutMs);
      const value = isRecord(result) && Object.prototype.hasOwnProperty.call(result, '__asV')
        ? (result as { __asV?: unknown }).__asV
        : result;
      if (value === '__AS_VOID__' || value === undefined) {
        return ok('__NO_RETURN__', 'scripting', {
          resultType: 'void',
          warning: 'evaluation succeeded but returned no value (__NO_RETURN__ is expected)',
        });
      }
      return ok(value, 'scripting', { resultType: typeof value });
    } catch (firstError) {
      const firstMessage = firstError instanceof Error ? firstError.message : String(firstError);
      const remainingMs = timeoutMs - (Date.now() - startedAt);
      if (remainingMs <= 500 || /timed out|timeout/i.test(firstMessage)) {
        return fail(firstMessage, ERROR_TIMEOUT, { method: 'scripting' });
      }
      try {
        const response = await this.send(wc, 'Runtime.evaluate', {
          expression: wrapped,
          returnByValue: true,
          awaitPromise: true,
          userGesture: true,
        }, undefined, remainingMs) as {
          result?: { type?: string; value?: unknown; unserializableValue?: string };
          exceptionDetails?: { text?: string; exception?: { description?: string; value?: unknown } };
        };
        if (response?.exceptionDetails) {
          const ex = response.exceptionDetails;
          return fail(ex.exception?.description || ex.text || 'executeJS runtime error', ERROR_UNKNOWN, { method: 'debugger' });
        }
        const remote = response?.result;
        if (remote?.unserializableValue) {
          return ok(`<unserializable:${remote.type || 'object'}>`, 'debugger', {
            resultType: remote.type || 'object',
            warning: 'evaluation succeeded but the value is not serializable',
          });
        }
        const rawValue = remote?.value;
        if (isRecord(rawValue) && Object.prototype.hasOwnProperty.call(rawValue, '__asV')) {
          const inner = rawValue as { __asV?: unknown; __asT?: string };
          if (inner.__asV === '__AS_VOID__' || inner.__asV === undefined) {
            return ok('__NO_RETURN__', 'debugger', {
              resultType: 'void',
              warning: 'evaluation succeeded but did not return a value (__NO_RETURN__ is expected)',
            });
          }
          return ok(inner.__asV, 'debugger', { resultType: typeof inner.__asV });
        }
        if (rawValue === undefined || rawValue === '__AS_VOID__') {
          return ok('__NO_RETURN__', 'debugger', {
            resultType: 'void',
            warning: 'evaluation succeeded but did not return a value (__NO_RETURN__ is expected)',
          });
        }
        return ok(rawValue, 'debugger', { resultType: typeof rawValue });
      } catch (secondError) {
        const message = secondError instanceof Error ? secondError.message : String(secondError);
        if (/timed out|timeout/i.test(message)) {
          return fail(message, ERROR_TIMEOUT, { method: 'debugger' });
        }
        if (/not attached|detached|destroyed|target closed|session closed/i.test(message)) {
          return fail(message, ERROR_DETACHED, { method: 'debugger' });
        }
        return fail(message, ERROR_CSP, { method: 'debugger' });
      }
    }
  }

  private async axTree(wc: WebContents): Promise<BrowserResult> {
    const response = await this.send(wc, 'Accessibility.getFullAXTree') as { nodes?: Array<Record<string, unknown>> };
    const nodes = Array.isArray(response?.nodes) ? response.nodes : [];
    const allow = new Set(['button', 'link', 'textbox', 'searchbox', 'combobox', 'checkbox', 'radio', 'switch', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'option', 'listbox', 'slider', 'spinbutton', 'treeitem', 'gridcell', 'heading', 'image', 'img', 'paragraph', 'listitem', 'cell', 'columnheader', 'rowheader', 'row', 'rowgroup', 'grid', 'separator', 'toolbar', 'menu', 'menubar', 'dialog', 'alertdialog', 'alert', 'status', 'tooltip', 'group', 'region', 'form', 'search', 'article', 'banner', 'navigation', 'complementary', 'contentinfo', 'main', 'definition', 'term', 'progressbar', 'meter', 'tabpanel', 'tablist', 'tree', 'toolbarbutton']);
    const compact: Array<Record<string, unknown>> = [];
    let nameless = 0;
    for (const node of nodes) {
      const role = (node.role as { value?: string } | undefined)?.value;
      if (!role || !allow.has(role)) continue;
      const name = String((node.name as { value?: string } | undefined)?.value || '');
      if (!name) nameless++;
      const properties = Array.isArray(node.properties) ? node.properties as Array<Record<string, unknown>> : [];
      const state = properties
        .filter((prop) => ['checked', 'disabled', 'expanded', 'selected', 'focused', 'required'].includes(String(prop.name)))
        .map((prop) => {
          const val = prop.value as { value?: unknown; type?: unknown } | undefined;
          return `${String(prop.name)}:${String(val?.value ?? val?.type ?? true)}`;
        })
        .join(' ');
      compact.push({
        role,
        name,
        backendDOMNodeId: (node.backendDOMNodeId as { value?: unknown } | undefined)?.value ?? null,
        state,
      });
      if (compact.length >= 200) break;
    }
    return ok({
      _url: await this.currentUrl(wc),
      count: compact.length,
      nameless,
      _hint: nameless > 0 ? `${nameless} node(s) have no accessible name (icon-only controls) — disambiguate by role + bounds, not name.` : '',
      nodes: compact,
    }, 'axtree');
  }

  private async screenshot(wc: WebContents, command: BrowserCommand): Promise<BrowserResult> {
    const format = command.format === 'png' ? 'png' : 'jpeg';
    const quality = Number.isFinite(Number(command.quality))
      ? Math.max(1, Math.min(100, Math.round(Number(command.quality))))
      : 60;
    const fullPage = command.scope === 'full';
    const params: Record<string, unknown> = { format };
    if (format === 'jpeg') params.quality = quality;
    let clipWidth = 0;
    let clipHeight = 0;
    if (fullPage) {
      const metrics = await this.send(wc, 'Page.getLayoutMetrics') as {
        cssContentSize?: { width?: number; height?: number };
        contentSize?: { width?: number; height?: number };
      };
      const content = metrics?.cssContentSize ?? metrics?.contentSize;
      clipWidth = Math.max(1, Math.ceil(Number(content?.width) || 0));
      clipHeight = Math.max(1, Math.ceil(Number(content?.height) || 0));
      params.captureBeyondViewport = true;
      params.clip = { x: 0, y: 0, width: clipWidth, height: clipHeight, scale: 1 };
    }
    let shot: { data?: string };
    let cursorSuppressed = false;
    try {
      const suppressed = await this.pageAction(wc, 'cursorSuppress', { suppress: true }, 3_000)
        .catch(() => null);
      cursorSuppressed = Boolean(suppressed?.success);
      shot = await this.send(wc, 'Page.captureScreenshot', params, undefined, 20_000) as { data?: string };
    } finally {
      if (cursorSuppressed) {
        await this.pageAction(wc, 'cursorSuppress', { suppress: false }, 3_000)
          .catch(() => undefined);
      }
    }
    if (!shot?.data) return fail('No screenshot data returned', ERROR_UNKNOWN);
    const metrics = await this.evalPage<{ w: number; h: number; dpr: number }>(
      wc,
      '({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 })',
    ).catch(() => ({ w: 0, h: 0, dpr: 1 }));
    const contentType = format === 'png' ? 'image/png' : 'image/jpeg';
    const uploaded = await this.deps.uploadScreenshot(shot.data, contentType);
    const dpr = Number(metrics?.dpr) || 1;
    const viewportWidth = Number(metrics?.w) || 0;
    const viewportHeight = Number(metrics?.h) || 0;
    const logicalWidth = fullPage && clipWidth > 0 ? clipWidth : viewportWidth;
    const logicalHeight = fullPage && clipHeight > 0 ? clipHeight : viewportHeight;
    return ok({
      screenshot: {
        fileKey: uploaded.fileKey,
        contentType,
        width: Math.round(logicalWidth * dpr),
        height: Math.round(logicalHeight * dpr),
        dpr,
        viewportWidth,
        viewportHeight,
      },
    }, 'screenshot');
  }

  private async locate(
    wc: WebContents,
    command: BrowserCommand,
    defaultWaitMs = 1_500,
  ): Promise<Record<string, unknown>> {
    const waitMs = command.waitMs != null && command.waitMs >= 0 ? command.waitMs : defaultWaitMs;
    const params = {
      selector: command.selector,
      text: command.text,
      ref: command.ref,
      index: command.index,
      occurrence: command.occurrence,
      frameId: command.frameId,
      scope: command.scope,
    };
    const normalize = (response: Record<string, unknown> | null): Record<string, unknown> => {
      if (!response?.success) {
        return {
          ok: false,
          error: response?.error || 'locate failed',
          errorCategory: response?.errorCategory || ERROR_NOT_FOUND,
        };
      }
      if (isRecord(response.data)) return response.data;
      return { ok: false, error: 'locate failed', errorCategory: ERROR_NOT_FOUND };
    };
    const refMap = this.crossRefs.get(wc);
    if (command.ref != null && refMap?.has(command.ref)) {
      const target = refMap.get(command.ref) as CrossFrameTarget;
      const refResult = await this.locateInFrame(
        wc,
        target,
        { ...params, ref: target.localRef, waitMs },
        waitMs + 2_000,
      );
      if (refResult) return refResult;
    }
    const boundaries = this.selectBoundaries(wc, command.frameId);
    const startedAt = Date.now();
    const topWaitMs = boundaries.length ? Math.min(waitMs, 350) : waitMs;
    const top = normalize(
      await this.pageAction(wc, 'locate', { ...params, waitMs: topWaitMs }),
    );
    if (top.ok === true) return top;
    if (boundaries.length && (!top.errorCategory || top.errorCategory === ERROR_NOT_FOUND)) {
      const perFrameWait = Math.max(100, Math.floor(waitMs / (boundaries.length + 1)));
      for (const boundary of boundaries) {
        const target: CrossFrameTarget = {
          frame: boundary.frame,
          frameLabel: boundary.frameLabel,
          path: boundary.path,
        };
        const found = await this.locateInFrame(
          wc,
          target,
          { ...params, waitMs: perFrameWait },
          perFrameWait + 2_000,
        );
        if (found?.ok === true) return found;
        if (found && typeof found.errorCategory === 'string' && found.errorCategory !== ERROR_NOT_FOUND) {
          return found;
        }
      }
      const remaining = waitMs - (Date.now() - startedAt);
      if (remaining > 150) {
        const retry = normalize(
          await this.pageAction(wc, 'locate', { ...params, waitMs: remaining }),
        );
        return retry;
      }
    }
    return top;
  }

  private randomInt(min: number, max: number): number {
    const low = Math.ceil(Math.min(min, max));
    const high = Math.floor(Math.max(min, max));
    return low + Math.floor(Math.random() * Math.max(1, high - low + 1));
  }

  private humanPause(minMs: number, maxMs: number): Promise<void> {
    return sleep(this.randomInt(minMs, maxMs));
  }

  private cursorEnabled(): boolean {
    return this.deps.cursorEnabled ? this.deps.cursorEnabled() : true;
  }

  private async showCursor(
    wc: WebContents,
    x: number,
    y: number,
    pulse?: string,
    animate = true,
  ): Promise<void> {
    if (wc.isDestroyed()) return;
    if (!this.cursorEnabled()) {
      try {
        await this.pageAction(wc, 'cursorSuppress', { suppress: true }, 3_000);
      } catch {
        // Cursor cleanup is best-effort.
      }
      return;
    }
    try {
      await this.pageAction(wc, 'cursorShow', {
        x: Math.max(0, Math.round(x)),
        y: Math.max(0, Math.round(y)),
        pulse: pulse || undefined,
        kind: pulse,
        animate,
      }, 3_000);
    } catch {
      // The virtual cursor is visual feedback only; never block page automation.
    }
  }

  private async pulseCursor(wc: WebContents, x: number, y: number, kind: string): Promise<void> {
    if (wc.isDestroyed() || !this.cursorEnabled()) return;
    try {
      await this.pageAction(wc, 'cursorPulse', {
        x: Math.max(0, Math.round(x)),
        y: Math.max(0, Math.round(y)),
        kind,
      }, 3_000);
    } catch {
      // Visual feedback only.
    }
  }

  /** Re-shows the overlay cursor after navigation or when an agent tab becomes visible again. */
  async restoreCursor(wc: WebContents): Promise<void> {
    if (wc.isDestroyed()) return;
    if (!this.cursorEnabled()) {
      try {
        await this.pageAction(wc, 'cursorSuppress', { suppress: true }, 3_000);
      } catch {
        // Cursor cleanup is best-effort.
      }
      return;
    }
    const last = this.pointerPositions.get(wc);
    if (last) {
      await this.showCursor(wc, last.x, last.y, undefined, false);
      return;
    }
    const size = await this.evalPage<{ w: number; h: number }>(
      wc,
      '({ w: window.innerWidth, h: window.innerHeight })',
      3_000,
    ).catch(() => ({ w: 800, h: 600 }));
    await this.showCursor(
      wc,
      Math.round((size.w || 800) / 2),
      Math.round((size.h || 600) / 2),
      undefined,
      false,
    );
  }

  private async movePointer(wc: WebContents, x: number, y: number): Promise<void> {
    const targetX = Math.max(0, Math.round(x));
    const targetY = Math.max(0, Math.round(y));
    const previous = this.pointerPositions.get(wc) ?? {
      x: Math.max(0, targetX + this.randomInt(-140, 140)),
      y: Math.max(0, targetY + this.randomInt(-90, 90)),
    };
    const cursorMove = this.showCursor(wc, targetX, targetY);
    const steps = this.randomInt(4, 8);
    for (let step = 1; step <= steps; step++) {
      const progress = step / steps;
      const eased = 1 - Math.pow(1 - progress, 2);
      const jitterX = step === steps ? 0 : this.randomInt(-2, 2);
      const jitterY = step === steps ? 0 : this.randomInt(-2, 2);
      await this.send(wc, 'Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: Math.max(0, Math.round(previous.x + (targetX - previous.x) * eased) + jitterX),
        y: Math.max(0, Math.round(previous.y + (targetY - previous.y) * eased) + jitterY),
        button: 'none',
        clickCount: 0,
      });
      await this.humanPause(12, 34);
    }
    await this.send(wc, 'Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: targetX,
      y: targetY,
      button: 'none',
      clickCount: 0,
    });
    this.pointerPositions.set(wc, { x: targetX, y: targetY });
    await cursorMove;
  }

  private async mouseClick(wc: WebContents, x: number, y: number): Promise<void> {
    const tx = Math.max(0, Math.round(x));
    const ty = Math.max(0, Math.round(y));
    await this.movePointer(wc, tx, ty);
    await this.humanPause(45, 120);
    await this.pulseCursor(wc, tx, ty, 'click');
    await this.send(wc, 'Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: tx,
      y: ty,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    });
    await this.humanPause(35, 95);
    await this.send(wc, 'Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: tx,
      y: ty,
      button: 'left',
      buttons: 0,
      clickCount: 1,
    });
  }

  private async typeTextHumanized(wc: WebContents, text: string): Promise<void> {
    const chars = Array.from(text);
    const chunkSize = chars.length > 200 ? 8 : chars.length > 80 ? 4 : 1;
    for (let index = 0; index < chars.length; index += chunkSize) {
      await this.send(wc, 'Input.insertText', { text: chars.slice(index, index + chunkSize).join('') });
      await this.humanPause(24, 78);
    }
  }

  private async pressKey(wc: WebContents, key?: string, codeKey?: string): Promise<void> {
    const info = keyInfo(key, codeKey);
    const params: Record<string, unknown> = {
      key: info.key,
      code: info.code,
      windowsVirtualKeyCode: info.keyCode,
      nativeVirtualKeyCode: info.keyCode,
    };
    await this.send(wc, 'Input.dispatchKeyEvent', { ...params, type: 'rawKeyDown' });
    await this.humanPause(25, 75);
    await this.send(wc, 'Input.dispatchKeyEvent', { ...params, type: 'keyUp' });
  }

  private targetChanged(
    before: Record<string, unknown>,
    after: Record<string, unknown>,
  ): boolean | undefined {
    if (typeof before._selfHash !== 'string' || typeof after._selfHash !== 'string') {
      return undefined;
    }
    return before._selfHash !== after._selfHash;
  }

  private async safeVerify(
    wc: WebContents,
    command?: BrowserCommand,
  ): Promise<Record<string, unknown>> {
    try {
      const params: Record<string, unknown> = command
        ? {
            selector: command.selector,
            text: command.text,
            ref: command.ref,
            index: command.index,
            occurrence: command.occurrence,
            frameId: command.frameId,
            scope: command.scope,
          }
        : {};
      const result = await this.pageAction(wc, 'verify', params);
      if (result?.success && isRecord(result.data)) return result.data;
    } catch {
      // Navigation can destroy the execution context; fall back to the browser state.
    }
    return {
      _url: (await this.currentUrl(wc)) || '',
      _title: wc.isDestroyed() ? '' : wc.getTitle(),
    };
  }

  private async pointerAction(
    wc: WebContents,
    action: 'click' | 'hover',
    command: BrowserCommand,
  ): Promise<BrowserResult> {
    if (!command.selector && !command.text && command.ref == null) {
      return fail(`${action} requires selector/text/ref`, ERROR_NOT_FOUND);
    }
    const location = await this.locate(wc, command);
    if (location.ok !== true || !isRecord(location.point)) {
      return fail(String(location.error || 'element not found'), String(location.errorCategory || ERROR_NOT_FOUND));
    }
    const point = location.point as { x?: number; y?: number };
    if (typeof point.x !== 'number' || typeof point.y !== 'number') {
      return fail('element location has no point', ERROR_NOT_FOUND);
    }
    const before = await this.safeVerify(wc, command);
    if (action === 'click') {
      await this.mouseClick(wc, point.x, point.y);
    } else {
      await this.movePointer(wc, point.x, point.y);
    }
    await this.humanPause(160, 280);
    const after = await this.safeVerify(wc, command);
    const data: Record<string, unknown> = {
      action,
      _executed: true,
      tag: location.tag,
      text: location.text,
      changed: before._hash !== after._hash,
      selfChanged: this.targetChanged(before, after),
      _url: after._url,
      _title: after._title,
    };
    if (after._hints) data._hints = after._hints;
    if (location.ambiguous) data._ambiguous = location.ambiguous;
    return ok(data, 'cdp');
  }

  private async typeAction(wc: WebContents, command: BrowserCommand): Promise<BrowserResult> {
    const location = await this.locate(wc, command);
    if (location.ok !== true || !isRecord(location.point)) {
      return fail(String(location.error || 'input not found'), String(location.errorCategory || ERROR_NOT_FOUND));
    }
    const point = location.point as { x?: number; y?: number };
    if (typeof point.x !== 'number' || typeof point.y !== 'number') {
      return fail('input location has no point', ERROR_NOT_FOUND);
    }
    const before = await this.safeVerify(wc, command);
    await this.mouseClick(wc, point.x, point.y);
    await this.humanPause(70, 160);
    const text = String(command.text ?? '');
    if (command.append !== true) {
      await this.send(wc, 'Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'a',
        code: 'KeyA',
        modifiers: 2,
        windowsVirtualKeyCode: 65,
        nativeVirtualKeyCode: 65,
        commands: ['selectAll'],
      });
      await this.send(wc, 'Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'a',
        code: 'KeyA',
        modifiers: 2,
        windowsVirtualKeyCode: 65,
        nativeVirtualKeyCode: 65,
      });
      await this.send(wc, 'Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Backspace',
        code: 'Backspace',
        windowsVirtualKeyCode: 8,
        nativeVirtualKeyCode: 8,
        commands: ['delete'],
      });
      await this.send(wc, 'Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Backspace',
        code: 'Backspace',
        windowsVirtualKeyCode: 8,
        nativeVirtualKeyCode: 8,
      });
    }
    if (text) {
      await this.typeTextHumanized(wc, text);
    }
    if (command.submit) {
      await this.humanPause(60, 160);
      await this.pressKey(wc, 'Enter');
    }
    await this.humanPause(140, 260);
    const after = await this.safeVerify(wc, command);
    const data: Record<string, unknown> = {
      action: 'type',
      _executed: true,
      tag: location.tag,
      text: location.text,
      changed: before._hash !== after._hash,
      selfChanged: this.targetChanged(before, after),
      _url: after._url,
      _title: after._title,
    };
    try {
      const echoParams = {
        selector: command.selector,
        text: command.text,
        ref: command.ref,
        scope: command.scope,
        occurrence: command.occurrence,
        frameId: command.frameId,
        index: command.index,
      };
      const targetFrame = isRecord(location._targetFrame)
        ? (location._targetFrame as unknown as CrossFrameTarget)
        : null;
      const echo = targetFrame
        ? await this.frameAction(targetFrame.frame, targetFrame.frameLabel, 'readInput', {
            ...echoParams,
            ref: targetFrame.localRef ?? echoParams.ref,
          })
        : await this.pageAction(wc, 'readInput', echoParams);
      if (echo?.success && isRecord(echo.data)) {
        const actualValue = String(echo.data.value ?? '');
        data._echo = actualValue;
        data._echo_ok = actualValue.trim() === text.trim();
      }
    } catch {
      // Echo check is best-effort.
    }
    if (after._hints) data._hints = after._hints;
    return ok(data, 'cdp');
  }

  private async keyAction(wc: WebContents, command: BrowserCommand): Promise<BrowserResult> {
    await this.restoreCursor(wc);
    const before = await this.safeVerify(wc, command);
    if (command.selector || command.text || command.ref != null) {
      const location = await this.locate(wc, command);
      if (location.ok === true && isRecord(location.point)) {
        const point = location.point as { x?: number; y?: number };
        if (typeof point.x === 'number' && typeof point.y === 'number') {
          await this.mouseClick(wc, point.x, point.y);
        }
      } else if (location.errorCategory === 'not_interactable') {
        return fail(String(location.error || 'element is not interactable'), ERROR_NOT_INTERACTABLE);
      }
    }
    await this.pressKey(wc, command.key, command.codeKey);
    await this.humanPause(110, 220);
    const after = await this.safeVerify(wc, command);
    const data: Record<string, unknown> = {
      action: 'key',
      key: command.key || 'Enter',
      _executed: true,
      changed: before._hash !== after._hash,
      selfChanged: this.targetChanged(before, after),
      _url: after._url,
      _title: after._title,
    };
    if (after._hints) data._hints = after._hints;
    return ok(data, 'cdp');
  }

  private async scrollPage(wc: WebContents, command: BrowserCommand): Promise<BrowserResult> {
    const dir = command.direction || 'down';
    const vertical = dir !== 'left' && dir !== 'right';
    const sign = dir === 'up' || dir === 'left' ? -1 : 1;
    const size = await this.evalPage<{ w: number; h: number }>(
      wc,
      '({ w: window.innerWidth, h: window.innerHeight })',
    ).catch(() => ({ w: 800, h: 600 }));
    const cx = Math.round((size.w || 800) / 2);
    const cy = Math.round((size.h || 600) / 2);
    const total = command.amount && command.amount > 0
      ? command.amount
      : Math.max(Math.round((size.h || 600) * 0.8), 200);
    const segments = Math.max(2, Math.min(6, Math.round(total / 220)));
    const per = Math.round(total / segments);
    await this.showCursor(wc, cx, cy, 'wheel');
    for (let i = 0; i < segments; i++) {
      await this.send(wc, 'Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: cx,
        y: cy,
        deltaX: vertical ? 0 : sign * per,
        deltaY: vertical ? sign * per : 0,
      });
      await this.humanPause(45, 120);
    }
    return ok({ scrolled: dir, method: 'cdp-wheel' }, 'cdp');
  }

  private async clickAt(wc: WebContents, command: BrowserCommand): Promise<BrowserResult> {
    const x = Number(command.x);
    const y = Number(command.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return fail('clickAt requires numeric x/y', ERROR_NOT_FOUND);
    }
    const dpr = await this.evalPage<number>(wc, 'window.devicePixelRatio || 1').catch(() => 1);
    const cssX = x / (dpr || 1);
    const cssY = y / (dpr || 1);
    let warning: string | undefined;
    try {
      const mapped = await this.pageAction(wc, 'locatePoint', { x: cssX, y: cssY });
      if (mapped?.success && isRecord(mapped.data) && mapped.data.interactive === false) {
        warning = 'Coordinate point hit no interactive element; clicked the raw coordinates directly';
      }
    } catch {
      // Probe failure does not block the raw click.
    }
    const before = await this.safeVerify(wc);
    await this.mouseClick(wc, cssX, cssY);
    await this.humanPause(120, 240);
    const after = await this.safeVerify(wc);
    const data: Record<string, unknown> = {
      action: 'clickAt',
      x: cssX,
      y: cssY,
      _executed: true,
      changed: before._hash !== after._hash,
      _url: after._url,
      _title: after._title,
    };
    if (after._hints) data._hints = after._hints;
    return ok(data, 'cdp', warning ? { warning } : undefined);
  }
}
