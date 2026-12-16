import { useEffect, useState } from "react";

/**
 * Profilfotos changed in Management → Organisation → Marketing. The Marketing tab also writes the photo onto the
 * team member (`TeamMember.photo`), so everything reading the team follows; this store covers the rest: `photoOf`,
 * and the places that show the logged-in user (Julia Atkinson) with a fixed image (`mePhoto`). "" = photo removed.
 * In memory (like the rest of Organisation): a reload resets.
 */
const ME = "Julia Atkinson";
const overrides = new Map<string, string>();
let version = 0;
const listeners = new Set<() => void>();

export function setPhoto(name: string, src: string) {
  overrides.set(name, src);
  version += 1;
  listeners.forEach((fn) => fn());
}
/** A team member changed in place (e.g. Bewerber → Mitarbeiter): re-render the App root so tabs and lists follow. */
export function notifyTeamChange() {
  version += 1;
  listeners.forEach((fn) => fn());
}
/** The changed photo of a person ("" when removed), undefined when never changed. */
export const photoOverride = (name: string) => overrides.get(name);
/** The logged-in user's photo: as changed in Marketing, else the given default image. */
export const mePhoto = (fallback: string) => overrides.get(ME) ?? fallback;

/** Re-render on photo changes (mounted at the App root, so every view follows). */
export function usePhotos() {
  const [, tick] = useState(0);
  useEffect(() => {
    const fn = () => tick((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return version;
}
