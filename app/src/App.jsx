import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";

/* The year the list is for: from November on, it's next year's list. */
function targetYear(now = new Date()) {
  return now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
}

const YEAR = targetYear();
const STORE_KEY = `resolutions:${YEAR}`;
const ROLLOVER_KEY = `resolutions:title-seen:${YEAR}`;

function loadGoals() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

/* Small seeded random so each goal's pen stroke wobbles the same way every time. */
function seeded(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return () => {
    h = (h * 1664525 + 1013904223) | 0;
    return ((h >>> 0) % 1000) / 1000;
  };
}

function strokePath(x, y, w, rand) {
  const j = (n) => (rand() - 0.5) * n;
  const x0 = x - 4 + j(3);
  const x1 = x + w + 4 + j(3);
  const y0 = y + j(3) + 1.5;
  const y1 = y + j(3) - 1.5;
  const c1x = x0 + (x1 - x0) * 0.33;
  const c2x = x0 + (x1 - x0) * 0.66;
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} C${c1x.toFixed(1)} ${(y0 + j(5)).toFixed(1)}, ${c2x.toFixed(1)} ${(y1 + j(5)).toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

/* ---------- pen strike over each wrapped line of a goal ---------- */

function Strike({ textRef, boxRef, id, text, animate }) {
  const [paths, setPaths] = useState([]);

  const measure = useCallback(() => {
    const el = textRef.current;
    const box = boxRef.current;
    if (!el || !box || !el.firstChild) return setPaths([]);
    const range = document.createRange();
    range.selectNodeContents(el);
    const origin = box.getBoundingClientRect();
    const lines = [];
    for (const r of range.getClientRects()) {
      if (r.width < 2) continue;
      const top = Math.round(r.top);
      const same = lines.find((l) => Math.abs(l.top - top) < 6);
      if (same) {
        same.left = Math.min(same.left, r.left);
        same.right = Math.max(same.right, r.right);
      } else {
        lines.push({ top, left: r.left, right: r.right, height: r.height });
      }
    }
    const rand = seeded(id);
    setPaths(
      lines.map((l) =>
        strokePath(l.left - origin.left, l.top - origin.top + l.height * 0.52, l.right - l.left, rand)
      )
    );
  }, [textRef, boxRef, id]);

  useLayoutEffect(() => {
    measure();
  }, [measure, text]);

  useEffect(() => {
    const ro = new ResizeObserver(measure);
    if (boxRef.current) ro.observe(boxRef.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure, boxRef]);

  return (
    <svg className={`strike${animate ? " draw" : ""}`} aria-hidden="true">
      {paths.map((d, i) => (
        <path key={i} d={d} pathLength="1" style={{ "--draw-delay": `${i * 260}ms`, "--draw-dur": "360ms" }} />
      ))}
    </svg>
  );
}

/* ---------- one goal on one ruled line ---------- */

function Goal({ goal, isNew, onToggle, onChange, onRemove, onEnter, onBackspaceEmpty, registerRef }) {
  const textRef = useRef(null);
  const boxRef = useRef(null);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    if (textRef.current && textRef.current.textContent !== goal.text) {
      textRef.current.textContent = goal.text;
    }
    // only set from state on mount; after that the person's typing owns the text
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => registerRef(goal.id, textRef.current), [goal.id, registerRef]);

  useEffect(() => {
    if (!animate) return;
    const t = setTimeout(() => setAnimate(false), 1600);
    return () => clearTimeout(t);
  }, [animate]);

  const toggle = () => {
    if (!goal.done) setAnimate(true);
    onToggle(goal.id);
  };

  const ringRand = seeded(goal.id + "ring");
  const r = () => (ringRand() - 0.5) * 2;

  return (
    <li className={`goal${goal.done ? " is-done" : ""}${isNew ? " is-new" : ""}`}>
      <button
        type="button"
        className="check"
        role="checkbox"
        aria-checked={goal.done}
        aria-label={goal.done ? `Mark "${goal.text}" not done` : `Mark "${goal.text}" done`}
        onClick={toggle}
      >
        <svg viewBox="0 0 26 26" aria-hidden="true">
          <path
            className="ring"
            d={`M${14 + r()} ${2.5 + r()} C ${23 + r()} ${3 + r()}, ${24.5 + r()} ${19 + r()}, ${13 + r()} ${23.5 + r()} C ${3 + r()} ${24 + r()}, ${1.5 + r()} ${9 + r()}, ${10 + r()} ${3.5 + r()} L ${16 + r()} ${2 + r()}`}
          />
          {goal.done && (
            <g className={animate ? "draw" : ""}>
              <path className="tick" d="M7 13.5 L11.5 18.5 L20 6.5" pathLength="1" style={{ "--draw-dur": "260ms" }} />
            </g>
          )}
        </svg>
      </button>

      <div className="goal-text" ref={boxRef}>
        <span
          ref={textRef}
          className="goal-text-inner"
          contentEditable="plaintext-only"
          suppressContentEditableWarning
          spellCheck="true"
          role="textbox"
          aria-label="Resolution"
          onInput={(e) => onChange(goal.id, e.currentTarget.textContent)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onEnter();
            } else if (e.key === "Backspace" && !e.currentTarget.textContent) {
              e.preventDefault();
              onBackspaceEmpty(goal.id);
            }
          }}
          onBlur={(e) => {
            if (!e.currentTarget.textContent.trim()) onRemove(goal.id, { silent: true });
          }}
        />
        {goal.done && <Strike textRef={textRef} boxRef={boxRef} id={goal.id} text={goal.text} animate={animate} />}
      </div>

      <button type="button" className="remove" aria-label={`Remove "${goal.text}"`} onClick={() => onRemove(goal.id)}>
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 2 L10 10 M10 2 L2 10" />
        </svg>
      </button>
    </li>
  );
}

/* ---------- the title, written in on the first visit ---------- */

const TITLE_KEY = `resolutions:title:${YEAR}`;
const DEFAULT_TITLE = `${YEAR} New Year’s Resolution`;

function loadTitle() {
  try {
    return localStorage.getItem(TITLE_KEY) || DEFAULT_TITLE;
  } catch {
    return DEFAULT_TITLE;
  }
}

function Title({ onEnter }) {
  const [play] = useState(() => {
    try {
      return !localStorage.getItem(ROLLOVER_KEY);
    } catch {
      return false;
    }
  });
  const textRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(ROLLOVER_KEY, "1");
    } catch {
      /* private mode: it just plays again next time */
    }
  }, []);

  // the text lives in the DOM while you type; it is saved when you leave the title
  useEffect(() => {
    if (textRef.current) textRef.current.textContent = loadTitle();
  }, []);

  const save = () => {
    const el = textRef.current;
    if (!el) return;
    const text = el.textContent.replace(/\s+/g, " ").trim().slice(0, 80);
    const next = text || DEFAULT_TITLE; // an empty title goes back to the default
    el.textContent = next;
    try {
      if (next === DEFAULT_TITLE) localStorage.removeItem(TITLE_KEY);
      else localStorage.setItem(TITLE_KEY, next);
      window.deskApp?.saved();
    } catch {
      /* storage full or private mode */
    }
  };

  return (
    <h1 className={`title${play ? " title-play" : ""}`}>
      <span
        ref={textRef}
        className="title-text"
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        spellCheck={false}
        role="textbox"
        aria-label="Page title"
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter?.();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.currentTarget.textContent = loadTitle();
            e.currentTarget.blur();
          }
        }}
      />
      <svg className={`title-swash${play ? " draw" : ""}`} viewBox="0 0 300 16" preserveAspectRatio="none" aria-hidden="true">
        <path d="M2 11 C 60 4, 140 3, 210 7 S 280 12, 298 5" pathLength="1" style={{ "--draw-delay": "900ms", "--draw-dur": "600ms" }} />
      </svg>
    </h1>
  );
}

/* ---------- props on the page: tape, a star sticker, a postage stamp ---------- */

function Tape({ side }) {
  return <span className={`tape tape-${side}`} aria-hidden="true" />;
}

function StarSticker() {
  return (
    <svg className="sticker" viewBox="0 0 60 60" aria-hidden="true">
      <defs>
        <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className="foil-a" />
          <stop offset="0.5" className="foil-b" />
          <stop offset="1" className="foil-c" />
        </linearGradient>
      </defs>
      <path
        d="M30 4 C 32 4, 36 19, 38 21 C 40 23, 56 22, 56 24 C 56 26, 44 34, 43 37 C 42 40, 48 54, 46 55 C 44 56, 33 47, 30 47 C 27 47, 16 56, 14 55 C 12 54, 18 40, 17 37 C 16 34, 4 26, 4 24 C 4 22, 20 23, 22 21 C 24 19, 28 4, 30 4 Z"
        fill="url(#foil)"
      />
      <path className="sticker-shine" d="M22 21 C 26 17, 28 12, 30 8" />
    </svg>
  );
}

function PostageStamp() {
  return (
    <div className="postage" aria-hidden="true">
      <div className="postage-inner">
        <svg viewBox="0 0 48 40" className="postage-art">
          <path className="glass" d="M14 6 L22 6 L21 17 C 20 20, 16 20, 15 17 Z M18 20 L18 32 M13 33 L23 33" />
          <path className="glass" d="M30 8 L38 7 L38.5 18 C 38 21, 33 21.5, 32 18.5 Z M35 21 L36 32 M31 33 L41 32" />
          <path className="spark" d="M26 3 L26 1 M29 5 L31 3 M23 5 L21 3" />
        </svg>
        <span className="postage-year">{YEAR}</span>
      </div>
    </div>
  );
}

/* inside the desktop app the page is only the paper: no desk, no lamp, no tilt */
const IS_DESKTOP = typeof window !== "undefined" && Boolean(window.deskApp);

/* ---------- the paper leans toward the cursor, like it's lying on a desk ---------- */

function useDeskTilt(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || IS_DESKTOP) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || calm.matches) return;

    const MAX_X = 2.2; // degrees, tipping toward the top or bottom
    const MAX_Y = 3.2; // degrees, turning left or right
    let target = { x: 0, y: 0 };
    let current = { x: 0, y: 0 };
    let frame = 0;

    const tick = () => {
      // ease toward the target; small factor = soft, a bit lazy, like paper
      current.x += (target.x - current.x) * 0.08;
      current.y += (target.y - current.y) * 0.08;
      el.style.transform = `rotateX(${current.x.toFixed(3)}deg) rotateY(${current.y.toFixed(3)}deg)`;
      if (Math.abs(target.x - current.x) > 0.005 || Math.abs(target.y - current.y) > 0.005) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
      }
    };
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)));
      const ny = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)));
      target = { x: -ny * MAX_X, y: nx * MAX_Y };
      kick();
    };
    const onLeave = () => {
      target = { x: 0, y: 0 };
      kick();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      el.style.transform = "";
    };
  }, [ref]);
}

/* ---------- night light: a soft, shapeless glow that drifts after the cursor ---------- */

// The glow is a few soft blobs. Each follows the cursor on its own spring, so the light
// stretches and trails a little when you move and gathers back together when you stop.
// Each blob also sways slowly, so the shape keeps changing instead of being a circle.
const GLOWS = [
  { r: 360, stiff: 30, color: "--color-glow-lamp", alpha: 0.2, sway: 70, f: 0.31, ph: 0.0 },
  { r: 480, stiff: 16, color: "--color-glow-gold", alpha: 0.13, sway: 120, f: 0.23, ph: 1.9 },
  { r: 300, stiff: 9, color: "--color-glow-lamp", alpha: 0.12, sway: 150, f: 0.37, ph: 3.3 },
  { r: 560, stiff: 6, color: "--color-glow-blue", alpha: 0.12, sway: 180, f: 0.17, ph: 4.8 },
];
const GLOW_SCALE = 0.3; // drawn small, scaled up and blurred by CSS: no visible edge, very cheap

// a long, smooth falloff (close to a bell curve) so the light melts into the dark
const FALLOFF = [
  [0, 1],
  [0.15, 0.82],
  [0.32, 0.52],
  [0.5, 0.26],
  [0.68, 0.1],
  [0.85, 0.03],
  [1, 0],
];

function withAlpha(color, a) {
  return color.replace(/\)\s*$/, ` / ${a.toFixed(3)})`);
}

function useNightLight(canvasRef, shadeRef) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || IS_DESKTOP) return;
    const ctx = canvas.getContext("2d");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const css = getComputedStyle(document.documentElement);
    const colors = Object.fromEntries(GLOWS.map((g) => [g.color, css.getPropertyValue(g.color).trim()]));

    let w = 0;
    let h = 0;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.ceil(w * GLOW_SCALE);
      canvas.height = Math.ceil(h * GLOW_SCALE);
    };
    resize();

    const sheetCenter = () => {
      const sheet = shadeRef.current?.parentElement;
      if (!sheet) return { x: w / 2, y: h * 0.35 };
      const r = sheet.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + Math.min(r.height * 0.3, 260) };
    };

    const start = sheetCenter();
    const blobs = GLOWS.map(() => ({ x: start.x, y: start.y, vx: 0, vy: 0 }));
    let target = { ...start };
    let lastMove = -Infinity;
    let glow = calm ? 0.8 : 0.6; // overall brightness: brighter while the mouse moves, dimmer when idle
    let frame = 0;
    let last = performance.now();

    const draw = (t) => {
      const visible = canvas.offsetWidth > 0;
      ctx.setTransform(GLOW_SCALE, 0, 0, GLOW_SCALE, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      if (visible) GLOWS.forEach((g, i) => {
        const b = blobs[i];
        const x = b.x + Math.sin(t * g.f + g.ph) * g.sway;
        const y = b.y + Math.cos(t * g.f * 1.3 + g.ph) * g.sway * 0.6;
        // stretch each blob along its own motion, so fast moves leave a soft smear
        const speed = Math.hypot(b.vx, b.vy);
        const stretch = 1 + Math.min(speed / 1400, 0.6);
        const angle = Math.atan2(b.vy, b.vx);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, g.r);
        for (const [stop, k] of FALLOFF) grad.addColorStop(stop, withAlpha(colors[g.color], g.alpha * glow * k));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(stretch, 1 / Math.sqrt(stretch));
        ctx.fillStyle = grad;
        ctx.fillRect(-g.r, -g.r, g.r * 2, g.r * 2);
        ctx.restore();
      });
      ctx.globalCompositeOperation = "source-over";

      const shade = shadeRef.current;
      if (shade) {
        const lead = blobs[0];
        const rect = shade.parentElement.getBoundingClientRect();
        shade.style.transform = `translate3d(${(lead.x - rect.left).toFixed(1)}px, ${(lead.y - rect.top).toFixed(1)}px, 0)`;
      }
    };

    if (calm) {
      draw(0);
      const onResize = () => {
        resize();
        const c = sheetCenter();
        blobs.forEach((b) => Object.assign(b, c));
        draw(0);
      };
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const idle = now - lastMove > 3500;
      if (idle) {
        // no mouse for a while: the light wanders slowly over the page on its own
        const c = sheetCenter();
        const s = now / 1000;
        target = { x: c.x + Math.cos(s * 0.21) * 170, y: c.y + Math.sin(s * 0.29) * 100 };
      }
      glow += ((idle ? 0.6 : 1) - glow) * Math.min(dt * 1.5, 1);
      GLOWS.forEach((g, i) => {
        const b = blobs[i];
        const damping = 2 * Math.sqrt(g.stiff) * 0.95; // springs in real time: same feel at 60 or 120 Hz
        b.vx += ((target.x - b.x) * g.stiff - b.vx * damping) * dt;
        b.vy += ((target.y - b.y) * g.stiff - b.vy * damping) * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      });
      draw(now / 1000);
      frame = requestAnimationFrame(tick);
    };

    const onMove = (e) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      target = { x: e.clientX, y: e.clientY };
      lastMove = performance.now();
    };

    frame = requestAnimationFrame(tick);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", resize);
    };
  }, [canvasRef, shadeRef]);
}

/* ---------- flip clock: counts down to midnight, then counts the days ---------- */

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function FlipDigit({ value }) {
  return (
    <span className="flip">
      <span className="flip-face" key={value}>
        {value}
      </span>
    </span>
  );
}

function FlipGroup({ value, label }) {
  const text = String(value).padStart(2, "0");
  return (
    <span className="flip-group">
      <span className="flip-pair">
        {text.split("").map((d, i) => (
          <FlipDigit key={i} value={d} />
        ))}
      </span>
      <span className="flip-label">{label}</span>
    </span>
  );
}

function FlipClock() {
  const now = useNow();
  const midnight = new Date(YEAR, 0, 1).getTime();
  const left = midnight - now;

  if (left <= 0) {
    const day = Math.floor((now - midnight) / 86400000) + 1;
    const total = (YEAR % 4 === 0 && YEAR % 100 !== 0) || YEAR % 400 === 0 ? 366 : 365;
    return (
      <div className="clock" role="timer" aria-label={`Day ${day} of ${total}`}>
        <FlipGroup value={day} label={`day, of ${total}`} />
      </div>
    );
  }

  const s = Math.floor(left / 1000);
  const days = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const min = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return (
    <div className="clock" role="timer" aria-label={`${days} days, ${hrs} hours and ${min} minutes until ${YEAR}`}>
      <FlipGroup value={days} label="days" />
      <span className="flip-sep" aria-hidden="true">:</span>
      <FlipGroup value={hrs} label="hours" />
      <span className="flip-sep" aria-hidden="true">:</span>
      <FlipGroup value={min} label="min" />
      <span className="flip-sep" aria-hidden="true">:</span>
      <FlipGroup value={sec} label="sec" />
    </div>
  );
}

/* ---------- desktop app: a close button on the page's top-left corner ---------- */

// Rendered last inside the page wrapper on purpose: the window decides which spots
// drag the window by document order, so the button must come after the draggable
// title and tape or it can't be clicked.
function DeskClose() {
  return (
    <button
      type="button"
      className="desk-close"
      aria-label="Close"
      title="Close"
      onClick={() => window.deskApp.close()}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M4.5 4.7 C 6.8 6.9, 9.1 9.2, 11.6 11.5 M11.4 4.6 C 9.2 6.9, 6.9 9.2, 4.6 11.6" />
      </svg>
    </button>
  );
}

/* ---------- desktop app: install from Chrome, and size the window on first launch ---------- */

const APP_QUERY = "(display-mode: standalone), (display-mode: window-controls-overlay)";
const SIZED_KEY = "resolutions:app-window-sized";

function useDesktopApp() {
  const [prompt, setPrompt] = useState(null);
  const [isApp, setIsApp] = useState(() => window.matchMedia(APP_QUERY).matches);

  useEffect(() => {
    const mq = window.matchMedia(APP_QUERY);
    const onMode = () => setIsApp(mq.matches);
    const onPrompt = (e) => {
      e.preventDefault(); // keep Chrome's own banner quiet; the caption link offers it instead
      setPrompt(e);
    };
    const onInstalled = () => setPrompt(null);
    mq.addEventListener("change", onMode);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      mq.removeEventListener("change", onMode);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // the first time the app opens, shrink the window to a note-sized page; after that Chrome remembers
  useEffect(() => {
    if (!isApp) return;
    try {
      if (localStorage.getItem(SIZED_KEY)) return;
      localStorage.setItem(SIZED_KEY, "1");
      window.resizeTo(480, 820);
    } catch {
      /* resizing is best effort */
    }
  }, [isApp]);

  const install = async () => {
    if (!prompt) return false;
    prompt.prompt();
    await prompt.userChoice.catch(() => null);
    setPrompt(null);
    return true;
  };

  return { isApp, canInstall: Boolean(prompt) && !isApp, install };
}

/* the button under the page that puts the note on your desktop */

// where the Mac app is downloaded from; set VITE_MAC_DOWNLOAD_URL when it's hosted elsewhere
const MAC_DOWNLOAD = import.meta.env.VITE_MAC_DOWNLOAD_URL || "/download/My-New-Years-Resolution.dmg";

function isMac() {
  const ua = navigator.userAgent;
  const mac = navigator.userAgentData?.platform === "macOS" || /Macintosh|Mac OS X/.test(ua);
  return mac && navigator.maxTouchPoints < 2; // iPads also say "Macintosh"
}

const DownloadIcon = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <path d="M10 3.5 V 12.2 M6.4 8.8 L 10 12.4 L 13.6 8.8 M4 13.8 V 15.6 C 4 16.2, 4.4 16.5, 5 16.5 H 15 C 15.6 16.5, 16 16.2, 16 15.6 V 13.8" />
  </svg>
);

function DesktopOffer({ desktop }) {
  const [mac] = useState(isMac);
  const [note, setNote] = useState("");

  // Mac: download the floating desktop note
  if (mac) {
    return (
      <div className="offer">
        <a className="offer-btn" href={MAC_DOWNLOAD} download onClick={() => setNote("open")}>
          <DownloadIcon />
          Download for Mac
        </a>
        <p className="offer-note" aria-live="polite">
          {note
            ? "Open the download and drag the note into Applications. If your Mac won't open it, go to System Settings, then Privacy & Security, and click Open Anyway."
            : "a little note that floats on your desktop all year. For Macs with Apple chips (M1 or newer)."}
        </p>
      </div>
    );
  }

  // everywhere else: install the page from the browser
  const onClick = async () => {
    if (await desktop.install()) return;
    setNote("Open this page in Chrome or Edge and click the install icon at the right of the address bar.");
  };

  return (
    <div className="offer">
      <button type="button" className="offer-btn" onClick={onClick}>
        <DownloadIcon />
        Get it for your desktop
      </button>
      <p className="offer-note" aria-live="polite">
        {note || "a little note that stays on your screen all year"}
      </p>
    </div>
  );
}

/* ---------- the page ---------- */

export default function App() {
  const [goals, setGoals] = useState(loadGoals);
  const [draft, setDraft] = useState("");
  const [newId, setNewId] = useState(null);
  const [removed, setRemoved] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState("");
  const sheetRef = useRef(null);
  const addRef = useRef(null);
  const tiltRef = useRef(null);
  const glowRef = useRef(null);
  const shadeRef = useRef(null);
  useDeskTilt(tiltRef);
  useNightLight(glowRef, shadeRef);
  const desktop = useDesktopApp();
  const goalEls = useRef(new Map());

  const allDone = goals.length > 0 && goals.every((g) => g.done);
  const doneCount = goals.filter((g) => g.done).length;
  const wasAllDone = useRef(allDone);
  const [stampLanding, setStampLanding] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(goals));
      window.deskApp?.saved();
    } catch {
      /* storage full or blocked: the list still works for this visit */
    }
  }, [goals]);

  useEffect(() => {
    if (allDone && !wasAllDone.current) setStampLanding(true);
    if (!allDone) setStampLanding(false);
    wasAllDone.current = allDone;
  }, [allDone]);

  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 6000);
    return () => clearTimeout(t);
  }, [removed]);

  const registerRef = useCallback((id, el) => {
    goalEls.current.set(id, el);
    return () => goalEls.current.delete(id);
  }, []);

  const addGoal = () => {
    const text = draft.trim();
    if (!text) return;
    const id = makeId();
    setGoals((g) => [...g, { id, text, done: false, createdAt: Date.now() }]);
    setNewId(id);
    setDraft("");
  };

  const toggle = (id) => setGoals((g) => g.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));

  const change = (id, text) => setGoals((g) => g.map((x) => (x.id === id ? { ...x, text } : x)));

  const remove = (id, { silent = false } = {}) => {
    setGoals((g) => {
      const index = g.findIndex((x) => x.id === id);
      if (index === -1) return g;
      if (!silent) setRemoved({ goal: g[index], index });
      return g.filter((x) => x.id !== id);
    });
  };

  const undo = () => {
    if (!removed) return;
    setGoals((g) => {
      const next = [...g];
      next.splice(Math.min(removed.index, next.length), 0, removed.goal);
      return next;
    });
    setRemoved(null);
  };

  const backspaceEmpty = (id) => {
    const index = goals.findIndex((x) => x.id === id);
    const prev = goals[index - 1];
    remove(id, { silent: true });
    const el = prev ? goalEls.current.get(prev.id) : addRef.current;
    if (el) {
      el.focus();
      if (prev) {
        const sel = window.getSelection();
        sel.selectAllChildren(el);
        sel.collapseToEnd();
      }
    }
  };

  // the add line grows with what's typed, so a long resolution wraps onto the next ruled line
  useLayoutEffect(() => {
    const el = addRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  useEffect(() => {
    const fit = () => {
      const el = addRef.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const downloadRef = useRef(null);
  useEffect(() => {
    if (!IS_DESKTOP) return;
    return window.deskApp.onSavePicture(() => downloadRef.current?.());
  }, []);

  const download = async () => {
    if (!sheetRef.current) return;
    setCaptureError("");
    setCapturing(true);
    try {
      await document.fonts?.ready;
      const dataUrl = await toPng(sheetRef.current, {
        pixelRatio: 2,
        style: { transform: "none" },
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        filter: (node) => !(node.classList && ["remove", "add", "sheet-shade", "desk-close"].some((c) => node.classList.contains(c))),
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `my-new-years-resolution-${YEAR}.png`;
      a.click();
    } catch {
      setCaptureError("Couldn't make the image. Try again.");
    } finally {
      setCapturing(false);
    }
  };

  downloadRef.current = download;

  return (
    <main className="desk">
      <div className="drag-bar" aria-hidden="true" />
      <canvas className="night-light" ref={glowRef} aria-hidden="true" />
      <FlipClock />
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <div className="tilt-stage">
      <div className="tilt" ref={tiltRef}>
      <div className={`sheet-wrap${capturing ? " is-capturing" : ""}`} ref={sheetRef}>
      <Tape side="left" />
      <Tape side="right" />
      <StarSticker />
      <article className="sheet">
        <div className="sheet-shade" ref={shadeRef} aria-hidden="true" />
        <header className="sheet-head">
          <Title onEnter={() => addRef.current?.focus()} />
        </header>

        {allDone && (
          <div className={`stamp${stampLanding ? " is-landing" : ""}`} role="status">
            Done.
          </div>
        )}

        <ul className="lines">
          {goals.map((goal) => (
            <Goal
              key={goal.id}
              goal={goal}
              isNew={goal.id === newId}
              onToggle={toggle}
              onChange={change}
              onRemove={remove}
              onEnter={() => addRef.current?.focus()}
              onBackspaceEmpty={backspaceEmpty}
              registerRef={registerRef}
            />
          ))}
          <li className="add">
            <span aria-hidden="true" />
            <textarea
              ref={addRef}
              className="add-input"
              rows={1}
              value={draft}
              autoFocus
              maxLength={200}
              aria-label="Add a resolution"
              placeholder={goals.length ? "And another…" : `What will ${YEAR} be about?`}
              onChange={(e) => setDraft(e.target.value.replace(/\s*\n+\s*/g, " "))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addGoal();
                } else if (e.key === "Backspace" && !draft && goals.length) {
                  e.preventDefault();
                  const last = goals[goals.length - 1];
                  const el = goalEls.current.get(last.id);
                  if (el) {
                    el.focus();
                    const sel = window.getSelection();
                    sel.selectAllChildren(el);
                    sel.collapseToEnd();
                  }
                }
              }}
            />
          </li>
        </ul>
      </article>
      <PostageStamp />
      {IS_DESKTOP && <DeskClose />}
      </div>
      </div>
      </div>

      <footer className="caption">
        <p className="caption-line" aria-live="polite">
          {goals.length === 0
            ? "write down what this year is for, and it stays right here"
            : allDone
              ? `all ${goals.length} kept. what a year`
              : `${doneCount} of ${goals.length} kept so far`}
        </p>
        {!desktop.isApp && !IS_DESKTOP && <DesktopOffer desktop={desktop} />}
        {captureError && (
          <p className="caption-error" role="alert">
            {captureError}
          </p>
        )}
      </footer>

      {removed && (
        <div className="toast" role="status">
          <div className="toast-slip">
            <span className="toast-what">
              erased <s>{removed.goal.text.length > 22 ? removed.goal.text.slice(0, 22) + "…" : removed.goal.text}</s>
            </span>
            <button type="button" className="toast-undo" onClick={undo}>
              undo
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
