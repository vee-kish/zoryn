import { db } from "@/db/database";

export const THEMES = [
  { id: "botanical", name: "Botanical", swatch: ["#FAF7F2", "#355747", "#EBCDD2"] },
  { id: "blush", name: "Blush", swatch: ["#FFF6F5", "#9B4D62", "#DDE8D6"] },
  { id: "sage", name: "Sage", swatch: ["#F4F7F1", "#2F6B4F", "#F1D9DC"] },
  { id: "cocoa", name: "Cocoa", swatch: ["#F7F1EA", "#6B4A3A", "#E9D3D6"] },
  { id: "night", name: "Night", swatch: ["#1F2622", "#8FBF9F", "#6B4A55"] },
] as const;

export const FONTS = [
  { id: "classic", name: "Classic", sample: "Fraunces and Inter" },
  { id: "storybook", name: "Storybook", sample: "Lora and Nunito" },
  { id: "editorial", name: "Editorial", sample: "Playfair Display and DM Sans" },
  { id: "simple", name: "Simple", sample: "Your device's own fonts" },
] as const;

export const SIZES = [
  { id: "small", name: "Small" },
  { id: "normal", name: "Normal" },
  { id: "large", name: "Large" },
] as const;

export interface Appearance {
  theme: (typeof THEMES)[number]["id"];
  font: (typeof FONTS)[number]["id"];
  size: (typeof SIZES)[number]["id"];
  name: string;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "botanical",
  font: "classic",
  size: "normal",
  name: "",
};

const KEY = "zoryn.appearance";

export function readStoredAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    return normalizeAppearance(JSON.parse(raw));
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function normalizeAppearance(value: unknown): Appearance {
  const candidate =
    value && typeof value === "object"
      ? (value as Partial<Record<keyof Appearance, unknown>>)
      : {};

  return {
    theme: THEMES.some((item) => item.id === candidate.theme)
      ? (candidate.theme as Appearance["theme"])
      : DEFAULT_APPEARANCE.theme,
    font: FONTS.some((item) => item.id === candidate.font)
      ? (candidate.font as Appearance["font"])
      : DEFAULT_APPEARANCE.font,
    size: SIZES.some((item) => item.id === candidate.size)
      ? (candidate.size as Appearance["size"])
      : DEFAULT_APPEARANCE.size,
    name:
      typeof candidate.name === "string"
        ? candidate.name.slice(0, 100)
        : DEFAULT_APPEARANCE.name,
  };
}

export function applyAppearance(a: Appearance) {
  const root = document.documentElement;
  root.dataset.theme = a.theme;
  root.dataset.font = a.font;
  root.dataset.size = a.size;
  requestAnimationFrame(() => {
    const c = getComputedStyle(root).getPropertyValue("--color-primary").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c || "#355747");
  });
}

export async function saveAppearance(a: Appearance) {
  const normalized = normalizeAppearance(a);
  try {
    localStorage.setItem(KEY, JSON.stringify(normalized));
  } catch {
    /* The IndexedDB copy is still the fallback, when browser storage is blocked. */
  }
  applyAppearance(normalized);
  await db.settings.put({ key: "appearance", value: normalized });
  return normalized;
}

export async function syncAppearanceFromDb() {
  const s = await db.settings.get("appearance");
  if (!s) return;
  const a = normalizeAppearance(s.value);
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* ignore */
  }
  applyAppearance(a);
}