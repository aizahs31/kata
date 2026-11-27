// Dojo-style compare: ignore trailing spaces on each line and trailing blank lines.
export function normalize(out: string): string {
  return out.replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd()).join("\n").trimEnd();
}

export function matches(actual: string, expected: string): boolean {
  return normalize(actual) === normalize(expected);
}
