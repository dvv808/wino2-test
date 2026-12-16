/**
 * Quest easter egg: five seconds after the Quest look is switched on, two monsters walk in, "Winmakler" and "ELO"; round 3 is the last boss "OMDs & Fuhrpark" (intro, three cuts)
 * (the legacy systems). Drag the mouse across one (a sword cut) and it falls apart in two halves. Plain DOM, no React;
 * styles at the end of styles.css (`.quest-monster`, `.quest-slash`).
 */
const WINMAKLER = `<svg viewBox="0 0 120 130" xmlns="http://www.w3.org/2000/svg">
<path d="M22 22 L8 2 L34 16Z M98 22 L112 2 L86 16Z" fill="#d9d2b8" stroke="#1a1208" stroke-width="3" stroke-linejoin="round"/>
<rect x="12" y="16" width="96" height="78" rx="10" fill="#b9ad8a" stroke="#1a1208" stroke-width="4"/>
<rect x="22" y="26" width="76" height="54" rx="6" fill="#16241a" stroke="#1a1208" stroke-width="3"/>
<path d="M30 40 L50 48 L30 52Z M90 40 L70 48 L90 52Z" fill="#ff2a1a"/>
<circle cx="40" cy="48" r="3" fill="#fff"/><circle cx="80" cy="48" r="3" fill="#fff"/>
<path d="M32 64 H88 L84 74 L78 64 L72 74 L66 64 L60 74 L54 64 L48 74 L42 64 L36 74Z" fill="#fff" stroke="#1a1208" stroke-width="2" stroke-linejoin="round"/>
<rect x="40" y="94" width="40" height="10" fill="#8f845f" stroke="#1a1208" stroke-width="3"/>
<path d="M12 60 L-2 78 L8 84 L14 74Z M108 60 L122 78 L112 84 L106 74Z" fill="#b9ad8a" stroke="#1a1208" stroke-width="3" stroke-linejoin="round"/>
<path d="M44 104 L38 126 L54 126 L56 104Z M64 104 L66 126 L82 126 L76 104Z" fill="#6e6648" stroke="#1a1208" stroke-width="3" stroke-linejoin="round"/>
<rect x="84" y="84" width="14" height="4" fill="#3ad13a"/></svg>`;

const ELO = `<svg viewBox="0 0 120 130" xmlns="http://www.w3.org/2000/svg">
<path d="M14 40 Q14 8 60 8 Q106 8 106 40 V118 L92 106 L78 122 L60 106 L42 122 L28 106 L14 118Z" fill="#6a3fb8" stroke="#12071f" stroke-width="4" stroke-linejoin="round"/>
<path d="M24 30 L44 14 L40 34Z M96 30 L76 14 L80 34Z" fill="#3b1f73" stroke="#12071f" stroke-width="3" stroke-linejoin="round"/>
<ellipse cx="60" cy="52" rx="24" ry="20" fill="#fff" stroke="#12071f" stroke-width="3"/>
<circle cx="60" cy="54" r="11" fill="#e0a11a"/><ellipse cx="60" cy="54" rx="3.5" ry="10" fill="#12071f"/>
<path d="M32 36 L60 26 L88 36" fill="none" stroke="#12071f" stroke-width="6" stroke-linecap="round"/>
<path d="M38 84 Q60 98 82 84 L78 92 L72 86 L66 94 L60 87 L54 94 L48 86 L42 92Z" fill="#12071f"/>
<path d="M14 62 L0 54 L4 72 L14 76Z M106 62 L120 54 L116 72 L106 76Z" fill="#6a3fb8" stroke="#12071f" stroke-width="3" stroke-linejoin="round"/></svg>`;

/** The last boss: an armoured fleet van carrying a crown of old document folders. */
const BOSS = `<svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg">
<path d="M62 30 L70 6 L84 28Z M96 28 L104 0 L112 28Z M124 28 L138 6 L140 30Z" fill="#d9b23a" stroke="#1a0a05" stroke-width="3" stroke-linejoin="round"/>
<rect x="58" y="26" width="86" height="14" rx="2" fill="#e8dcb0" stroke="#1a0a05" stroke-width="3"/>
<path d="M66 33 H136" stroke="#1a0a05" stroke-width="2" stroke-dasharray="10 5"/>
<path d="M14 62 L2 40 L30 54Z M186 62 L198 40 L170 54Z" fill="#c9ced4" stroke="#1a0a05" stroke-width="3" stroke-linejoin="round"/>
<path d="M18 112 V70 Q18 40 52 40 H148 Q182 40 182 70 V112 Q182 120 174 120 H26 Q18 120 18 112Z" fill="#7a1410" stroke="#1a0a05" stroke-width="4" stroke-linejoin="round"/>
<path d="M36 78 V62 Q36 50 52 50 H148 Q164 50 164 62 V78Z" fill="#150808" stroke="#1a0a05" stroke-width="3"/>
<path d="M46 58 L84 70 L46 74Z M154 58 L116 70 L154 74Z" fill="#ffb300"/>
<circle cx="62" cy="68" r="4" fill="#fff"/><circle cx="138" cy="68" r="4" fill="#fff"/>
<rect x="48" y="86" width="104" height="24" rx="4" fill="#150808" stroke="#1a0a05" stroke-width="3"/>
<path d="M52 88 H148 L142 106 L134 88 L126 106 L118 88 L110 106 L102 88 L94 106 L86 88 L78 106 L70 88 L62 106Z" fill="#fff" stroke="#1a0a05" stroke-width="2" stroke-linejoin="round"/>
<circle cx="30" cy="96" r="7" fill="#ffd21f" stroke="#1a0a05" stroke-width="3"/><circle cx="170" cy="96" r="7" fill="#ffd21f" stroke="#1a0a05" stroke-width="3"/>
<g fill="#1c1c1e" stroke="#1a0a05" stroke-width="3"><circle cx="52" cy="126" r="18"/><circle cx="148" cy="126" r="18"/></g>
<g fill="#9aa0a6"><circle cx="52" cy="126" r="7"/><circle cx="148" cy="126" r="7"/></g>
<path d="M52 104 L48 96 L56 96Z M30 126 L22 122 L22 130Z M74 126 L82 122 L82 130Z M148 104 L144 96 L152 96Z M126 126 L118 122 L118 130Z M170 126 L178 122 L178 130Z" fill="#c9ced4" stroke="#1a0a05" stroke-width="2"/></svg>`;
const BOSS_NAME = "OMDs & Fuhrpark";
const BOSS_HP = 3;

const MONSTERS = [
  { name: "Winmakler", svg: WINMAKLER, side: "left" },
  { name: "ELO", svg: ELO, side: "right" },
];

let timer = 0;
let stop: (() => void) | null = null;
let intro: HTMLElement | null = null;

function toast(title: string, text: string) {
  const el = document.createElement("div");
  el.className = "quest-toast";
  el.setAttribute("role", "status");
  el.innerHTML = `<strong>${title}</strong><span>${text}</span>`;
  document.body.appendChild(el);
  window.setTimeout(() => el.classList.add("out"), 2600);
  window.setTimeout(() => el.remove(), 3200);
}

const WAVES = 3;
/** The prize for beating the boss: a video in a new browser tab. */
const REWARD = "https://www.youtube.com/watch?v=YuJ4xhQaTwc";

/**
 * Victory screen after the boss: an epic line, a 7 s countdown, then the prize opens in a new browser tab.
 * Seven seconds after the last mouse press a browser may block a tab the page opens by itself, so the screen also has
 * a button; if the tab is blocked the screen stays until the button is clicked.
 */
/**
 * Battle music while the monsters are on screen, made in the browser (no sound file): a driving loop in D minor
 * (bass ostinato, a square-wave tune, kick and hi-hat). Faster for the boss. Stops with the victory or when Quest is off.
 */
let music: { ctx: AudioContext; id: number; tempo: number } | null = null;
const hz = (semi: number) => 440 * 2 ** ((semi - 69) / 12);
// MIDI notes; 0 = rest. Bass per eighth note (2 bars), tune per sixteenth (2 bars).
const BASS = [38, 38, 41, 38, 45, 38, 43, 41, 36, 36, 40, 36, 43, 36, 41, 40];
const TUNE = [62, 0, 65, 69, 0, 69, 67, 65, 62, 0, 65, 69, 74, 0, 72, 69, 60, 0, 64, 67, 0, 67, 65, 64, 60, 0, 64, 67, 72, 0, 70, 69];

function startMusic() {
  if (music) return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const out = ctx.createGain();
    out.gain.value = 0.11;
    out.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const tone = (type: OscillatorType, freq: number, t: number, len: number, vol: number, drop = 0) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (drop) osc.frequency.exponentialRampToValueAtTime(drop, t + len);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + len);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + len + 0.02);
    };
    const hat = (t: number, vol: number) => {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      const high = ctx.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 6000;
      src.buffer = noise;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      src.connect(high).connect(gain).connect(out);
      src.start(t);
    };
    let step = 0;
    let next = ctx.currentTime + 0.08;
    const id = window.setInterval(() => {
      if (!music) return;
      while (next < ctx.currentTime + 0.25) {
        const s = step % 32;
        const len = 60 / music.tempo / 4;
        if (s % 2 === 0) tone("sawtooth", hz(BASS[s / 2]), next, len * 1.8, 0.5);
        if (TUNE[s]) tone("square", hz(TUNE[s]), next, len * 1.6, 0.22);
        if (s % 4 === 0) tone("sine", 130, next, 0.16, 1, 40);
        hat(next, s % 4 === 2 ? 0.5 : 0.16);
        next += len;
        step += 1;
      }
    }, 50);
    music = { ctx, id, tempo: 148 };
  } catch {
    // No sound available: the fight works without it.
  }
}
function stopMusic() {
  if (!music) return;
  window.clearInterval(music.id);
  void music.ctx.close();
  music = null;
}

/** A short victory fanfare, made in the browser (no sound file): a rising brass call that ends on a held chord. */
function fanfare() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const out = ctx.createGain();
    out.gain.value = 0.16;
    out.connect(ctx.destination);
    const note = (freq: number, at: number, len: number) => {
      for (const [type, detune, vol] of [["sawtooth", -6, 0.5], ["square", 5, 0.22], ["triangle", 0, 0.6]] as const) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const t = ctx.currentTime + at;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.03);
        gain.gain.setValueAtTime(vol, t + len * 0.7);
        gain.gain.exponentialRampToValueAtTime(0.001, t + len);
        osc.connect(gain).connect(out);
        osc.start(t);
        osc.stop(t + len + 0.05);
      }
    };
    // G4 C5 E5 | G5 . E5 | G5 (held) with the C major chord under it.
    const G4 = 392, C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, C4 = 261.63;
    note(G4, 0, 0.16); note(C5, 0.16, 0.16); note(E5, 0.32, 0.16);
    note(G5, 0.48, 0.42); note(E5, 0.9, 0.16);
    note(G5, 1.06, 1.9); note(C6, 1.06, 1.9); note(E5, 1.06, 1.9); note(C5, 1.06, 1.9); note(C4, 1.06, 1.9);
    window.setTimeout(() => void ctx.close(), 3600);
  } catch {
    // No sound available: the screen alone is fine.
  }
}

function victory() {
  stopMusic();
  fanfare();
  const el = document.createElement("div");
  intro = el;
  el.className = "quest-intro quest-victory";
  el.setAttribute("role", "status");
  el.innerHTML = `<small>Sieg</small><strong>Die Monster sind bezwungen</strong><span>Winmakler, ELO und OMDs &amp; Fuhrpark liegen im Staub.<br>Das Reich ist befreit, das Leben ist wieder gut – es lebe Wino 2!</span><em class="quest-count"></em><a class="quest-prize" href="${REWARD}" target="_blank" rel="noreferrer">Belohnung jetzt öffnen</a>`;
  document.body.appendChild(el);
  const count = el.querySelector(".quest-count")!;
  const close = () => {
    window.clearTimeout(timer);
    el.remove();
    if (intro === el) intro = null;
  };
  el.querySelector(".quest-prize")!.addEventListener("click", () => window.setTimeout(close, 50));
  let left = 7;
  const tick = () => {
    if (left > 0) {
      count.textContent = `Deine Belohnung öffnet sich in ${left} …`;
      left -= 1;
      timer = window.setTimeout(tick, 1000);
    } else if (window.open(REWARD, "_blank", "noopener")) close();
    else {
      count.textContent = "Dein Browser hält die Belohnung zurück – ein Klick auf den Knopf öffnet sie.";
      el.classList.add("blocked");
    }
  };
  tick();
}

const BREAKABLE = ".module-pill, .area-tab, .pd-card, .pd-tile, .kal-entry, .pl-entry, .stat-card, .person-tab.inactive, .pp-card, .hn-st-row";

/** The monsters wreck the interface while they are alive: one more piece hangs loose every 0.7 s. */
function breakOne() {
  const all = [...document.querySelectorAll<HTMLElement>(BREAKABLE)].filter((el) => !el.classList.contains("quest-broken") && el.offsetParent);
  const el = all[Math.floor(Math.random() * all.length)];
  if (!el) return;
  el.style.setProperty("--q-tilt", `${(Math.random() * 16 - 8).toFixed(1)}deg`);
  el.style.setProperty("--q-drop", `${Math.round(Math.random() * 14 + 4)}px`);
  el.classList.add("quest-broken");
}
function repairAll() {
  document.querySelectorAll(".quest-broken").forEach((el) => el.classList.remove("quest-broken"));
}

/** Round 3 is the last boss: a short intro first (the screen darkens, the name slams in), then the fight. */
function spawn(wave = 1) {
  if (wave < WAVES) return fight(wave);
  intro = document.createElement("div");
  intro.className = "quest-intro";
  intro.setAttribute("role", "status");
  intro.innerHTML = `<small>Runde ${WAVES} · Endgegner</small><strong>${BOSS_NAME.replace("&", "&amp;")}</strong><span>Drei Hiebe braucht es, um ihn zu fällen.</span>`;
  document.body.appendChild(intro);
  timer = window.setTimeout(() => {
    intro?.remove();
    intro = null;
    fight(wave);
  }, 3200);
}

const hearts = (hp: number) => "◆".repeat(hp) + "◇".repeat(BOSS_HP - hp);

function fight(wave: number) {
  const boss = wave === WAVES;
  startMusic();
  if (music) music.tempo = boss ? 184 : 148 + (wave - 1) * 10;
  const alive = new Set<HTMLElement>();
  const wreck = window.setInterval(breakOne, 700);
  breakOne();
  breakOne();
  const cast = boss ? [{ name: BOSS_NAME, svg: BOSS, side: "left" }] : MONSTERS;
  for (const m of cast) {
    const el = document.createElement("div");
    el.className = `quest-monster ${m.side}${boss ? " boss" : ""}`;
    el.innerHTML = `<span class="quest-monster-name"></span>${boss ? `<span class="quest-monster-hp">${hearts(BOSS_HP)}</span>` : ""}<div class="quest-monster-walk"><div class="quest-monster-body"><div class="half top">${m.svg}</div><div class="half bottom">${m.svg}</div></div></div>`;
    el.querySelector(".quest-monster-name")!.textContent = m.name;
    el.dataset.name = m.name;
    el.dataset.hp = String(boss ? BOSS_HP : 1);
    // Every wave they get faster.
    el.style.animationDuration = boss ? "3.4s" : `${(m.side === "left" ? 4.2 : 5) - wave * 0.8}s`;
    document.body.appendChild(el);
    alive.add(el);
  }
  // The boss fights dirty: it darts around the whole screen instead of walking, and it blinds you – every few seconds
  // (and after every hit) the screen goes black except a small circle of light around the mouse.
  let onBossHit = () => {};
  const bossTimers: number[] = [];
  let blind: HTMLElement | null = null;
  if (boss) {
    const el = [...alive][0];
    el.style.animation = "none";
    const move = () => {
      const hp = Number(el.dataset.hp);
      el.style.transitionDuration = `${0.16 + hp * 0.1}s`;
      el.style.left = `${Math.round(Math.random() * Math.max(0, window.innerWidth - 320))}px`;
      el.style.bottom = `${Math.round(Math.random() * Math.max(0, window.innerHeight - 330))}px`;
    };
    blind = document.createElement("div");
    blind.className = "quest-blind";
    document.body.appendChild(blind);
    const light = (e: MouseEvent) => {
      blind?.style.setProperty("--mx", `${e.clientX}px`);
      blind?.style.setProperty("--my", `${e.clientY}px`);
    };
    document.addEventListener("mousemove", light, true);
    let blindOff = 0;
    const blindFor = (ms: number) => {
      blind?.classList.add("on");
      window.clearTimeout(blindOff);
      blindOff = window.setTimeout(() => blind?.classList.remove("on"), ms);
      bossTimers.push(blindOff);
    };
    bossTimers.push(window.setTimeout(move, 60), window.setInterval(move, 620), window.setInterval(() => blindFor(1700), 3400));
    bossTimers.push(window.setTimeout(() => (blindFor(1700), toast("Geblendet!", "Du siehst nur noch, was dein Schwert beleuchtet.")), 1500));
    onBossHit = () => {
      move();
      blindFor(2400);
    };
    const off = () => document.removeEventListener("mousemove", light, true);
    (blind as HTMLElement & { off?: () => void }).off = off;
  }
  if (!boss)
    toast(
      wave === 1 ? "Monster!" : `Runde ${wave} von ${WAVES}`,
      wave === 1 ? "Winmakler und ELO zerlegen Wino. Zieh die Maus mit gedrückter Taste durch sie hindurch." : "Sie sind zurück – und schneller.",
    );
  document.documentElement.classList.add("quest-fight");

  // The sword trail: a short fading line behind the dragged mouse.
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "quest-slash");
  const line = document.createElementNS(NS, "polyline");
  svg.appendChild(line);
  document.body.appendChild(svg);
  let points: [number, number][] = [];
  let down = false;
  const draw = () => line.setAttribute("points", points.map((p) => p.join(",")).join(" "));

  const cut = (el: HTMLElement) => {
    const hp = Number(el.dataset.hp) - 1;
    if (hp > 0) {
      // The boss takes the hit, flashes, speeds up, and needs a fresh stroke for the next one.
      el.dataset.hp = String(hp);
      el.querySelector(".quest-monster-hp")!.textContent = hearts(hp);
      el.classList.add("hit");
      el.style.animationDuration = `${1.4 + hp * 0.6}s`;
      window.setTimeout(() => el.classList.remove("hit"), 900);
      onBossHit();
      down = false;
      points = [];
      draw();
      return toast(`Treffer ${BOSS_HP - hp} von ${BOSS_HP}`, "Er wird wütend, schneller – und blendet dich.");
    }
    alive.delete(el);
    el.classList.add("cut");
    window.setTimeout(() => el.remove(), 900);
    if (alive.size) return toast(`${el.dataset.name} besiegt!`, "Noch ein Monster übrig.");
    end();
    if (wave < WAVES) {
      toast(`Runde ${wave} von ${WAVES} geschafft`, wave === WAVES - 1 ? "Etwas Großes kommt …" : "Sie kommen gleich wieder …");
      timer = window.setTimeout(() => spawn(wave + 1), 900);
    } else {
      repairAll();
      timer = window.setTimeout(victory, 900);
    }
  };
  const onDown = (e: MouseEvent) => {
    down = true;
    points = [[e.clientX, e.clientY]];
  };
  const onMove = (e: MouseEvent) => {
    if (!down) return;
    points = [...points.slice(-9), [e.clientX, e.clientY]];
    draw();
    for (const el of [...alive]) {
      const r = el.querySelector(".quest-monster-body")!.getBoundingClientRect();
      if (el.classList.contains("hit")) continue;
      if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom && points.length > 2) cut(el);
    }
  };
  const onUp = () => {
    down = false;
    points = [];
    draw();
  };
  document.addEventListener("mousedown", onDown, true);
  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("mouseup", onUp, true);
  const end = () => {
    window.clearInterval(wreck);
    bossTimers.forEach((t) => (window.clearTimeout(t), window.clearInterval(t)));
    (blind as (HTMLElement & { off?: () => void }) | null)?.off?.();
    blind?.remove();
    document.removeEventListener("mousedown", onDown, true);
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("mouseup", onUp, true);
    document.documentElement.classList.remove("quest-fight");
    window.setTimeout(() => svg.remove(), 400);
    stop = null;
  };
  stop = () => {
    alive.forEach((el) => el.remove());
    alive.clear();
    end();
    repairAll();
  };
}

/** Quest on → the monsters come after 5 s; Quest off → they leave at once. */
export function questMonsters(on: boolean) {
  window.clearTimeout(timer);
  stop?.();
  stopMusic();
  intro?.remove();
  intro = null;
  if (!on) repairAll();
  if (on) timer = window.setTimeout(() => spawn(1), 5000);
}
