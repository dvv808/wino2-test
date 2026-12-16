/**
 * Quest easter egg: five seconds after the Quest look is switched on, two monsters walk in, "Winmakler" and "ELO"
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

const MONSTERS = [
  { name: "Winmakler", svg: WINMAKLER, side: "left" },
  { name: "ELO", svg: ELO, side: "right" },
];

let timer = 0;
let stop: (() => void) | null = null;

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

function spawn(wave = 1) {
  const alive = new Set<HTMLElement>();
  const wreck = window.setInterval(breakOne, 700);
  breakOne();
  breakOne();
  for (const m of MONSTERS) {
    const el = document.createElement("div");
    el.className = `quest-monster ${m.side}`;
    el.innerHTML = `<span class="quest-monster-name">${m.name}</span><div class="quest-monster-walk"><div class="quest-monster-body"><div class="half top">${m.svg}</div><div class="half bottom">${m.svg}</div></div></div>`;
    el.dataset.name = m.name;
    // Every wave they get faster.
    el.style.animationDuration = `${(m.side === "left" ? 4.2 : 5) - wave * 0.8}s`;
    document.body.appendChild(el);
    alive.add(el);
  }
  toast(
    wave === 1 ? "Monster!" : `Welle ${wave} von ${WAVES}`,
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
    alive.delete(el);
    el.classList.add("cut");
    window.setTimeout(() => el.remove(), 900);
    if (alive.size) return toast(`${el.dataset.name} besiegt!`, "Noch ein Monster übrig.");
    end();
    if (wave < WAVES) {
      toast(`Welle ${wave} von ${WAVES} geschafft`, "Sie kommen gleich wieder …");
      timer = window.setTimeout(() => spawn(wave + 1), 900);
    } else {
      toast("Sieg!", "Winmakler und ELO sind Geschichte. Wino 2 wird repariert.");
      repairAll();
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
  if (!on) repairAll();
  if (on) timer = window.setTimeout(() => spawn(1), 5000);
}
