export function active(expiry: number, now: number): boolean {
  return expiry >= now;
}
