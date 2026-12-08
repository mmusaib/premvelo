// Regenerates every icon/splash PNG from assets/brand/logo.svg.
// Usage: npm i --no-save sharp && node assets/brand/generate.mjs assets assets/brand/preview.png
import sharp from "sharp";
import fs from "node:fs";
const out = process.argv[2];
const svg = fs.readFileSync(`${out}/brand/logo.svg`, "utf8");
const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)[0];
const mark = svg.match(/<g id="mark"[\s\S]*?<\/g>/)[0];
const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}${body}</svg>`;
const scaled = (m, k, color) =>
  `<g transform="translate(512 512) scale(${k}) translate(-512 -512)">${color ? m.replaceAll("#ffffff", color) : m}</g>`;
const render = (body, size, file) =>
  sharp(Buffer.from(wrap(body))).resize(size, size).png({ compressionLevel: 9 }).toFile(`${out}/${file}`);

const square = `<rect width="1024" height="1024" fill="url(#bg)"/>`;
const tile = `<rect width="1024" height="1024" rx="232" fill="url(#bg)"/>`;
await render(square + mark, 1024, "icon.png");                     // iOS/legacy (OS masks corners)
await render(scaled(mark, 0.78), 1024, "adaptive-icon.png");          // Android foreground (safe zone)
await render(square, 512, "adaptive-background.png");                 // Android background
await render(scaled(mark, 0.78), 1024, "monochrome-icon.png");        // Android 13 themed icon
// Splash: the tile at half size with transparent padding, because Android 12+
// crops the splash icon to a circle (about the middle two-thirds).
await render(`<g transform="translate(512 512) scale(0.5) translate(-512 -512)">${tile}${mark}</g>`, 1024, "splash-icon.png");
await render(tile + mark, 192, "brand-mark.png");                     // in-app logo
await render(tile + mark, 48, "favicon.png");
// Preview sheet for checking the result.
await sharp({ create: { width: 1100, height: 420, channels: 4, background: "#0f0f0f" } })
  .composite([
    { input: await sharp(`${out}/icon.png`).resize(360).png().toBuffer(), left: 30, top: 30 },
    { input: await sharp(`${out}/splash-icon.png`).resize(200).png().toBuffer(), left: 450, top: 110 },
    { input: await sharp(`${out}/brand-mark.png`).resize(48).png().toBuffer(), left: 720, top: 186 },
    { input: await sharp(`${out}/brand-mark.png`).resize(28).png().toBuffer(), left: 800, top: 196 },
  ])
  .png().toFile(process.argv[3]);
console.log("ok");
