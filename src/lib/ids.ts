let counter = 0;

/** Short unique id. Uses crypto.randomUUID when present, with a counter fallback for old runtimes. */
export function makeId(prefix = "id"): string {
  const uuid = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "";
  counter += 1;
  return `${prefix}_${uuid || `${Date.now().toString(36)}${counter}${Math.random().toString(36).slice(2, 8)}`}`;
}
