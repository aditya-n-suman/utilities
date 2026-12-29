// Renders public/icons/{16,32,48,128}.png.  Usage: npm run icons
import { writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect x="1" y="11" width="62" height="42" rx="9" fill="#0b6bcb"/>
  <path d="M20 21 9 32l11 11M44 21l11 11-11 11M11 32h42" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
for (const size of [16, 32, 48, 128]) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
  writeFileSync(new URL(`../public/icons/${size}.png`, import.meta.url), png);
}
