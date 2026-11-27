// Dojo belts, lowest first. Blue is the 5th belt; the last 2 are not named yet and show as grey slots.
export const BELTS = [
  { name: "Yellow", color: "#f5b82e", tint: "#fdf0cf", text: "#a06c00" },
  { name: "Orange", color: "#ee7f1a", tint: "#fde3cc", text: "#b25a07" },
  { name: "Green", color: "#3d9a46", tint: "#d6ecd8", text: "#2b6e32" },
  { name: "Purple", color: "#5c4b7d", tint: "#ddd7e6", text: "#5c4b7d" },
  { name: "Blue", color: "#2f6fd1", tint: "#d6e4f8", text: "#1f56a8" },
] as const;

export const BELT_SLOTS = 7;

export const beltIndex = (name: string | null | undefined) =>
  name ? BELTS.findIndex((b) => b.name.toLowerCase() === name.trim().toLowerCase()) : -1;
