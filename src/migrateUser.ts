/**
 * The logged-in prototype user is Julia Atkinson (CPO); it used to be "Lucy Dallon". Data already in the browser
 * (chats, Homeoffice requests, Wino 1 edits, recent tags …) is rewritten once, so nothing is lost.
 */
const DONE = "wino.user.julia";
try {
  if (!localStorage.getItem(DONE)) {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const value = localStorage.getItem(key);
      if (value && /Lucy D[au]llon|Dullon Lucy/.test(value)) {
        localStorage.setItem(key, value.replace(/Lucy D[au]llon/g, "Julia Atkinson").replace(/Dullon Lucy/g, "Atkinson Julia"));
      }
    }
    localStorage.setItem(DONE, "1");
  }
} catch {
  // storage not available
}
export {};
