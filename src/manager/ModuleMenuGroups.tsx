import type React from "react";
import { Fragment } from "react";
import { Icon } from "../ui";
import { MODULE_GROUPS, MODULE_ICON, moduleMenuLabel, type HrmModule } from "./hrmModules";

/** A Module ▾ section caption: 11px uppercase text (Figma Wino 23264:260523). */
export function ModuleMenuHead({ label, i = 0 }: { label: string; icon?: string; i?: number }) {
  return <span className="module-menu-head" style={{ "--i": i } as React.CSSProperties}>{label}</span>;
}

/**
 * The modules of a Module ▾ menu in their sections (`MODULE_GROUPS`): uppercase caption, the modules with their
 * icon, spacing between groups. Only the modules in `modules` are shown (e.g. HRM leaves out
 * Arbeitszeit & Kalender); a group without any is skipped.
 */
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
