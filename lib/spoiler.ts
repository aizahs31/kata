// AI feedback must hint, never solve. Drop any line that looks like code.
const CODE = /```|[{}]|;\s*$|=>|\bdef\s+\w+\s*\(|\breturn\s+\S|\b\w+\s*\+?=\s*\S|\w\[[^\]]*\]\s*=|\b(for|while|if)\s*\(/;

export function noSpoiler(text: string): string {
  return CODE.test(text) ? "(hidden: this hint contained code)" : text.slice(0, 400);
}
