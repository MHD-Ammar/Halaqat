/**
 * Makes the app icons in public/icons from the logo (public/halaqat.png): the
 * emblem without the word under it, on white. Run again after a logo change:
 *   pnpm --filter @halaqat/web icons
 */
import sharp from "sharp";

const LOGO = new URL("../public/halaqat.png", import.meta.url).pathname;
const OUT = new URL("../public/icons/", import.meta.url).pathname;
// The emblem is the top of the logo; the word "Halakat" sits below this line
const EMBLEM_HEIGHT = 350;

const top = await sharp(LOGO).extract({ left: 0, top: 0, width: 341, height: EMBLEM_HEIGHT }).png().toBuffer();
const emblem = await sharp(top).trim().png().toBuffer();

/** The emblem at `share` of a white square of `size` pixels */
async function icon(size, share, file) {
  const inner = Math.round(size * share);
  const art = await sharp(emblem).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: "#ffffff" } })
    .composite([{ input: art, gravity: "center" }])
    .png()
    .toFile(OUT + file);
}

await icon(192, 0.8, "icon-192x192.png");
await icon(512, 0.8, "icon-512x512.png");
// Android crops maskable icons to a circle: keep the emblem in the middle 60%
await icon(512, 0.6, "maskable-512x512.png");
await icon(180, 0.8, "apple-touch-icon.png");

// The small notification badge: Android shows only its shape, in white
const shape = await sharp(emblem).resize(60, 60, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().extractChannel("alpha").toBuffer();
await sharp({ create: { width: 60, height: 60, channels: 3, background: "#ffffff" } })
  .joinChannel(shape)
  .extend({ top: 6, bottom: 6, left: 6, right: 6, background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(OUT + "icon-72x72.png");

// eslint-disable-next-line no-console
console.log("Icons written to public/icons");
