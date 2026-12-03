import { readFileSync } from "node:fs";

const brand = readFileSync(
  new URL("../../styles/brand-palette.css", import.meta.url),
  "utf8",
).match(/:root\s*\{([^}]+)\}/)[1];
const themeCSS = readFileSync(
  new URL("../../theme/theme.css", import.meta.url),
  "utf8",
);
const light = themeCSS.match(/:root\s*\{([^}]+)\}/)[1];
const dark = themeCSS.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/)[1];
function palette(theme) {
  return Object.fromEntries(
    [
      ...`${brand}\n${light}\n${theme === "dark" ? dark : ""}`.matchAll(
        /--([\w-]+):\s*([^;]+);/g,
      ),
    ].map((match) => [match[1], match[2].trim()]),
  );
}

// Resolve the opaque sRGB tokens used by the contrast checks, including mixes.
function resolve(value, theme) {
  if (/^#[\da-f]{6}$/i.test(value)) return value.slice(1);
  if (value === "white") return "ffffff";
  if (value === "black") return "000000";
  const variable = value.match(/^var\(--([\w-]+)\)$/);
  if (variable) return getThemeColor(variable[1], theme);
  const mix = value.match(
    /^color-mix\(\s*in srgb,\s*(var\(--[\w-]+\))\s+([\d.]+)%,\s*(var\(--[\w-]+\)|white|black)\s*\)$/,
  );
  if (!mix) throw new Error(`Unsupported contrast color: ${value}`);
  const first = resolve(mix[1], theme).match(/../g);
  const second = resolve(mix[3], theme).match(/../g);
  const weight = Number(mix[2]) / 100;
  return first
    .map((channel, index) =>
      Math.round(
        parseInt(channel, 16) * weight +
          parseInt(second[index], 16) * (1 - weight),
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
}

export function getThemeColor(name, theme = "light") {
  const tokens = palette(theme);
  if (!tokens[name]) throw new Error(`Missing color token: ${name}`);
  return resolve(tokens[name], theme);
}

export function getDarkThemeColor(name) {
  return getThemeColor(name, "dark");
}
