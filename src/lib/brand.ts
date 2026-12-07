/** The house signature. An owner-uploaded replacement still takes precedence. */
export const HOUSE_NAME = "SCENTSABAD";
export const HOUSE_LOGO = "/images/scentsabad-logo.png";
export const HOUSE_EMBLEM = "/brand/scentsabad-emblem.svg";
export const HOUSE_LOCKUP = "/brand/scentsabad-signature.svg";

export function isHouseLogo(url?: string | null): boolean {
  return !url || url === HOUSE_LOGO || url === HOUSE_LOCKUP || url === HOUSE_EMBLEM;
}
