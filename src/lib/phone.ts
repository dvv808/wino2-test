/**
 * Mobile or landline? Real Austrian mobiles start with +43 6 / 06. The prototype is public, so its made-up numbers use the
 * fake area code 3699 instead: +43 3699 2… = mobile, +43 3699 1… = landline (+43 3699 4708 … = Winter Durchwahlen).
 */
export function isMobileNumber(value: string) {
  const v = value.replace(/[()]/g, "").trim();
  return /^\+?43\s*6|^06/.test(v) || /^(\+?43\s*)?0?3699\s*2/.test(v);
}
