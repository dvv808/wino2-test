import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as a from "./assets/index";
import { Icon } from "./ui";

/**
 * Third nav too wide (Figma Wino 9432:59582): the pills that do not fit move, from the end, into a last pill
 * "Mehr ▾" pill; its menu (Module-menu look: white card, #6C7A84 outline, 24px icon + 13px label, Dynamic Grey hover)
 * lists them, a click triggers the hidden pill itself. Works on every `.module-nav` without touching the navs:
 * mounted once in App, it watches the DOM and each nav's width.
 */

type Item = { label: string; icon?: string; active: boolean; disabled: boolean; target: HTMLElement };
type Menu = { left: number; top: number; items: Item[] };

const HIDDEN = "nav-hidden";
const MORE = "nav-more";

/** The clickable pills inside one nav child (a pill, a group of pills, the Module ▾ pill). */
function itemsOf(child: Element): Item[] {
  const targets: HTMLElement[] = child.matches("button, a")
    ? [child as HTMLElement]
    : child.querySelector(".module-select-open")
      ? [child.querySelector(".module-select-open") as HTMLElement]
      : [...child.querySelectorAll<HTMLElement>("button.module-pill, a.module-pill, button")].filter((b) => !b.closest(".module-select-chevron"));
  return targets.map((t) => ({
    label: (t.textContent ?? "").replace(/\s+/g, " ").trim() || t.getAttribute("aria-label") || "",
    icon: t.querySelector("img")?.getAttribute("src") ?? undefined,
    active: t.classList.contains("active") || child.classList.contains("active"),
    disabled: (t as HTMLButtonElement).disabled === true,
    target: t,
  }));
}

const icon = (src: string, size: number) => `<span class="icon" style="width:${size}px;height:${size}px"><img alt="" width="${size}" height="${size}" src="${src}"></span>`;

/**
 * The last pill, built like the Module ▾ pill: label "Mehr", then the hidden page you are on, otherwise the first
 * hidden one (icon + name, opens it), and the chevron that opens the menu.
 */
/** Pills made by this copy of the module: one left behind by an older copy (hot reload) is replaced, never reused. */
const mine = new WeakSet<Element>();
// A hot reload brings a fresh copy of this module: drop the pills the old copy left behind.
document.querySelectorAll(".nav-more").forEach((p) => p.remove());

function moreButton(nav: HTMLElement, open: (pill: HTMLElement) => void) {
  let more = nav.querySelector<HTMLElement>(`:scope > .${MORE}`);
  if (more && !mine.has(more)) {
    more.remove();
    more = null;
  }
  if (!more) {
    more = document.createElement("div");
    more.className = `module-pill module-select ${MORE}`;
    mine.add(more);
    more.innerHTML =
      `<button type="button" class="module-select-label">Mehr</button>` +
      `<div class="module-select-value"><button type="button" class="module-select-open"></button>` +
      `<button type="button" class="module-select-chevron" aria-label="Weitere Seiten" aria-haspopup="menu" aria-expanded="false">${icon(a.chevronDown, 16)}</button></div>`;
    const pill = more;
    pill.querySelector(".module-select-label")!.addEventListener("click", () => open(pill));
    pill.querySelector(".module-select-chevron")!.addEventListener("click", () => open(pill));
    // Icon + name open the shown page again (as in Modules); without one, the menu.
    pill.querySelector(".module-select-open")!.addEventListener("click", () => {
      const shown = shownItem(nav);
      if (shown) shown.target.click();
      else open(pill);
    });
  }
  if (nav.lastElementChild !== more) nav.appendChild(more);
  return more;
}

const isGroup = (c: Element) => c.classList.contains("module-group");
/** Hidden pills in nav order: whole hidden children, and single hidden pills inside a still visible group. */
const hiddenItems = (nav: HTMLElement) =>
  [...nav.children].flatMap((c) =>
    c.classList.contains(HIDDEN) ? itemsOf(c) : isGroup(c) ? [...c.children].filter((p) => p.classList.contains(HIDDEN)).flatMap(itemsOf) : [],
  );
const shownItem = (nav: HTMLElement) => {
  const items = hiddenItems(nav);
  return items.find((x) => x.active) ?? items[0];
};

/** Label "Mehr"; value = the hidden page you are on, otherwise the first hidden one (icon + name). */
function fill(nav: HTMLElement, more: HTMLElement) {
  const items = hiddenItems(nav);
  const shown = shownItem(nav);
  const label = more.querySelector(".module-select-label")!;
  if (label.textContent !== "Mehr") label.textContent = "Mehr";
  label.setAttribute("title", `${items.length} weitere Seiten`);
  const html = shown
    ? `${shown.icon ? icon(shown.icon, 24) : ""}<span class="module-select-text" title="${shown.label}">${shown.label}</span>`
    : "";
  const value = more.querySelector(".module-select-open")!;
  if (value.innerHTML !== html) value.innerHTML = html;
  more.classList.toggle("active", items.some((x) => x.active));
}

/** Shows every child, then hides them from the end until the rest plus the "Mehr" pill fit. */
function layout(nav: HTMLElement, open: (pill: HTMLElement) => void) {
  // Only what sits in the nav row: a modal or popover rendered inside the nav (e.g. Mitarbeiter anlegen) is fixed / absolute and stays untouched.
  const inRow = (c: Element) => {
    const pos = getComputedStyle(c).position;
    return pos !== "fixed" && pos !== "absolute";
  };
  nav.querySelectorAll(`:scope > .${HIDDEN}`).forEach((c) => {
    if (!inRow(c)) c.classList.remove(HIDDEN);
  });
  const kids = [...nav.children].filter((c) => !c.classList.contains(MORE) && inRow(c)) as HTMLElement[];
  kids.forEach((k) => {
    k.classList.remove(HIDDEN);
    if (isGroup(k)) [...k.children].forEach((p) => p.classList.remove(HIDDEN));
  });
  const existing = nav.querySelector<HTMLElement>(`:scope > .${MORE}`);
  if (existing && !mine.has(existing)) existing.remove();
  else if (existing) existing.hidden = true;
  const box = nav.getBoundingClientRect();
  const limit = box.right - parseFloat(getComputedStyle(nav).paddingRight || "0") + 0.5;
  const last = kids[kids.length - 1];
  if (!last || (last.getBoundingClientRect().right <= limit && nav.scrollWidth <= nav.clientWidth + 1)) return;
  const more = moreButton(nav, open);
  more.hidden = false;
  // Hide from the end, one pill at a time: a group (Dokumente · Notizen · Mail · Workflows) gives up its pills one by
  // one and only disappears when it is empty, so the row never hides more than it has to (the first pill always stays).
  const units: { el: Element; group?: HTMLElement }[] = kids.flatMap((k) =>
    isGroup(k) && k.children.length ? [...k.children].map((el) => ({ el, group: k })) : [{ el: k as Element }],
  );
  for (let i = units.length - 1; i > 0; i -= 1) {
    const { el, group } = units[i];
    el.classList.add(HIDDEN);
    if (group && [...group.children].every((p) => p.classList.contains(HIDDEN))) {
      [...group.children].forEach((p) => p.classList.remove(HIDDEN));
      group.classList.add(HIDDEN);
    }
    fill(nav, more);
    if (more.getBoundingClientRect().right <= limit) break;
  }
}

export function NavOverflow() {
  const [menu, setMenu] = useState<Menu | null>(null);
  const openRef = useRef<(button: HTMLElement) => void>(() => {});
  openRef.current = (pill) => {
    const items = hiddenItems(pill.parentElement!);
    const r = pill.getBoundingClientRect();
    setMenu((m) => (m ? null : { left: Math.min(r.left, window.innerWidth - 250), top: r.bottom + 8, items }));
  };

  useEffect(() => {
    const open = (b: HTMLElement) => openRef.current(b);
    const sizes = new ResizeObserver((entries) => entries.forEach((e) => layout(e.target as HTMLElement, open)));
    const seen = new WeakSet<Element>();
    let frame = 0;
    const scan = () => {
      frame = 0;
      document.querySelectorAll<HTMLElement>(".module-nav").forEach((nav) => {
        if (!seen.has(nav)) {
          seen.add(nav);
          sizes.observe(nav);
        }
        layout(nav, open);
      });
    };
    const schedule = () => (frame ||= requestAnimationFrame(scan));
    // Our own "weitere" pill moving around is no reason to lay out again.
    const ours = (n: Node) => n instanceof Element && n.classList.contains(MORE);
    const inside = (n: Node) => (n instanceof Element ? n : n.parentElement)?.closest(`.${MORE}, .nav-more-menu`);
    const watch = new MutationObserver((records) => {
      const relevant = records.some(
        (r) => !inside(r.target) && !(r.type === "childList" && [...r.addedNodes, ...r.removedNodes].every(ours) && (r.addedNodes.length || r.removedNodes.length)),
      );
      if (relevant) schedule();
    });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      watch.disconnect();
      sizes.disconnect();
      document.querySelectorAll(`.${MORE}`).forEach((p) => p.remove());
      document.querySelectorAll(`.module-nav > .${HIDDEN}, .module-nav > .module-group > .${HIDDEN}`).forEach((k) => k.classList.remove(HIDDEN));
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      const t = e.target as Element | null;
      if (t?.closest?.(".nav-more-menu") || t?.closest?.(`.${MORE}`)) return;
      setMenu(null);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", () => setMenu(null), { once: true });
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", key);
    };
  }, [menu]);

  useEffect(() => {
    document.querySelectorAll(`.${MORE}`).forEach((b) => {
      b.classList.toggle("open", Boolean(menu));
      b.querySelector(".module-select-chevron")?.setAttribute("aria-expanded", String(Boolean(menu)));
    });
  }, [menu]);

  if (!menu) return null;
  return createPortal(
    <div className="module-menu nav-more-menu" role="menu" style={{ left: menu.left, top: menu.top }}>
      {menu.items.map((item, i) => (
        <button
          key={i}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          className={item.active ? "module-menu-item active" : "module-menu-item"}
          style={{ "--i": i } as React.CSSProperties}
          onClick={() => {
            setMenu(null);
            item.target.click();
          }}
        >
          {item.icon ? <Icon src={item.icon} size={24} /> : <span className="nav-more-noicon" />}
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}
