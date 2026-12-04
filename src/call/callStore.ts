/**
 * The one running call (Figma Wino - Concepts 21903:1423659). Started from a person card (Wissen → Organigramm overlay
 * → Telefon), shown by `CallWidget` bottom right on every page until the red button ends it. In memory only.
 */
/** `ringing` = incoming, not picked up yet (Figma 13561:86427): no timer until `acceptCall`. */
export type Call = { name: string | null; phone: string; photo?: string; slug?: string; start: number; ringing?: boolean };

let call: Call | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export const currentCall = () => call;
export function startCall(next: Omit<Call, "start">) {
  call = { ...next, start: Date.now() };
  emit();
}
/** An incoming call: rings until the green button picks it up, then runs like any other. */
export function ringCall(next: Omit<Call, "start" | "ringing">) {
  if (call) return;
  call = { ...next, start: Date.now(), ringing: true };
  emit();
}
export function acceptCall() {
  if (!call?.ringing) return;
  call = { ...call, ringing: false, start: Date.now() };
  emit();
}
export function endCall() {
  call = null;
  emit();
}
export function onCall(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
