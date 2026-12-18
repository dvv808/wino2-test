import type React from "react";
import { Fragment, useRef, useState } from "react";
import * as a from "../assets/index";
import { Icon, useClickOutside } from "../ui";
import { MODULE_GROUPS, MODULE_ICON, moduleMenuLabel, type HrmModule } from "./hrmModules";

/**
 * Every Module ▾ menu opens on hover (no click needed) and closes shortly after the pointer leaves pill and menu,
 * so lists can be switched with one click. Spread the result on the `.module-pick` wrapper. Touch / click on the
 * chevron still toggles it.
 */
export function useHoverMenu(setOpen: (open: boolean) => void) {
  const timer = useRef<number | undefined>(undefined);
  const clear = () => window.clearTimeout(timer.current);
  return {
    // Only the chevron area (and the open menu itself) opens it: the icon + name and the ‹ › arrows stay plain clicks.
    onMouseOver: (event: React.MouseEvent) => {
      if (!(event.target as Element).closest?.(".module-select-chevron, .module-menu")) return;
      clear();
      setOpen(true);
    },
    onMouseLeave: () => {
      clear();
      timer.current = window.setTimeout(() => setOpen(false), 180);
    },
  };
}

/** A Module ▾ section caption: 11px uppercase text (Figma Wino 23264:260523). */
export function ModuleMenuHead({ label, i = 0 }: { label: string; icon?: string; i?: number }) {
  return <span className="module-menu-head" style={{ "--i": i } as React.CSSProperties}>{label}</span>;
}

/**
 * The modules of a Module ▾ menu in their sections (`MODULE_GROUPS`): uppercase caption, the modules with their
 * icon, spacing between groups. Only the modules in `modules` are shown (e.g. HRM leaves out
 * Kalender & Arbeitszeit); a group without any is skipped.
 */
/** The modules in menu order (Zeiterfassung, Anträge & Reisen, Entwicklung), as the ‹ › arrows step through them. */
export const menuOrder = (modules: readonly HrmModule[]) => MODULE_GROUPS.flatMap((g) => g.items.filter((m) => modules.includes(m)));

/** The module `by` steps from `current` (wraps around). */
export function stepIn<T>(list: readonly T[], current: T, by: number): T {
  const i = list.indexOf(current);
  return list[((i < 0 ? 0 : i) + by + list.length) % list.length];
}

/** ‹ / › in the Module pill: shown on hover, one click = the previous / next module (CSS `.module-step`). */
export function ModuleStep({ dir, onStep }: { dir: "prev" | "next"; onStep: () => void }) {
  return (
    <button type="button" className={`module-step ${dir}`} aria-label={dir === "prev" ? "Vorheriges Modul" : "Nächstes Modul"} onClick={onStep}>
      <Icon src={a.chevronDown} size={14} />
    </button>
  );
}

export function ModuleMenuGroups({ modules, active, onPick }: { modules: readonly HrmModule[]; active?: HrmModule | string; onPick: (module: HrmModule) => void }) {
  let n = 0; // running index for the staggered fade-in
  const groups = MODULE_GROUPS.map((g) => ({ ...g, items: g.items.filter((m) => modules.includes(m)) })).filter((g) => g.items.length);
  return (
    <>
      {groups.map((group, i) => (
        <Fragment key={group.label}>
          {i ? <span className="module-menu-divider" aria-hidden /> : null}
          <ModuleMenuHead label={group.label} i={n++} />
          {group.items.map((item) => (
            <button type="button" role="menuitem" key={item} className={item === active ? "module-menu-item active" : "module-menu-item"} style={{ "--i": n++ } as React.CSSProperties} onClick={() => onPick(item)}>
              <Icon src={MODULE_ICON[item]} size={24} />
              {moduleMenuLabel(item)}
            </button>
          ))}
        </Fragment>
      ))}
    </>
  );
}

/**
 * A Module ▾ pill with a plain list (one section): Organisation (Mail, Telefonie …), Finanzen (Forderungen,
 * Verbindlichkeiten). Same look as the HRM one; the value shows the picked module with its icon.
 */
export function ModulePick<T extends string>({ title, items, active, onPick }: { title: string; items: { id: T; label: string; icon: string; short?: string }[]; active?: T; onPick: (id: T) => void }) {
  const [menu, setMenu] = useState(false);
  const [last, setLast] = useState<T>(active ?? items[0].id);
  const shown = items.find((t) => t.id === (active ?? last)) ?? items[0];
  const ref = useClickOutside<HTMLDivElement>(menu, () => setMenu(false));
  const hover = useHoverMenu(setMenu);
  const open = (id: T) => {
    setMenu(false);
    setLast(id);
    onPick(id);
  };
  return (
    <div className="module-pick" ref={ref} {...hover}>
      <div className={`module-pill module-select${menu ? " open" : ""}${active ? " active" : ""}`}>
        <button type="button" className="module-select-label" onClick={() => open(shown.id)}>
          Module
        </button>
        <div className="module-select-value">
          {/* Icon + name open the module page, the chevron opens the menu. */}
          <ModuleStep dir="prev" onStep={() => open(stepIn(items.map((t) => t.id), shown.id, -1))} />
          <button type="button" className="module-select-open" onClick={() => { setMenu(false); open(shown.id); }}>
            <Icon src={shown.icon} size={24} />
            <span className="module-select-text" title={shown.label}>{shown.short ?? shown.label}</span>
          </button>
          <ModuleStep dir="next" onStep={() => open(stepIn(items.map((t) => t.id), shown.id, 1))} />
          <button type="button" className="module-select-chevron" aria-label="Module wählen" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <Icon src={a.chevronDown} size={16} />
          </button>
        </div>
      </div>
      {menu ? (
        <div className="module-menu" role="menu">
          <ModuleMenuHead label={title} />
          {items.map((t, i) => (
            <button type="button" role="menuitem" key={t.id} className={t.id === active ? "module-menu-item active" : "module-menu-item"} style={{ "--i": i + 1 } as React.CSSProperties} onClick={() => open(t.id)}>
              <Icon src={t.icon} size={24} />
              {t.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
