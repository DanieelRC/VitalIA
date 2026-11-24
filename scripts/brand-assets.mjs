// Genera los íconos y la imagen para redes a partir del logo original (brand/vitalia-logo-original.jpg).
// Uso: node scripts/brand-assets.mjs
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const SRC = "brand/vitalia-logo-original.jpg";
const BG = { r: 10, g: 30, b: 19 }; // verde profundo del fondo del logo
// Caja de la hoja dentro del logo original (1483×704)
const LEAF = { left: 300, top: 195, width: 262, height: 314 };

mkdirSync("public/brand", { recursive: true });
mkdirSync("public/icons", { recursive: true });

// Hoja con fondo transparente: alfa según la distancia al color de fondo, y se recupera el color sin el fondo.
async function leafTransparent() {
  const { data, info } = await sharp(SRC).extract(LEAF).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, j = 0; i < data.length; i += info.channels, j += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const d = Math.max(Math.abs(r - BG.r), Math.abs(g - BG.g), Math.abs(b - BG.b));
    const a = Math.min(1, Math.max(0, (d - 12) / 70));
    const un = (c, bg) => (a > 0 ? Math.min(255, Math.max(0, Math.round((c - bg * (1 - a)) / a))) : 0);
    out[j] = un(r, BG.r); out[j + 1] = un(g, BG.g); out[j + 2] = un(b, BG.b); out[j + 3] = Math.round(a * 255);
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

// Cuadrado con la hoja centrada; `pad` es la fracción de margen por lado.
async function square(leaf, size, pad, background) {
  const inner = Math.round(size * (1 - pad * 2));
  const resized = await sharp(leaf).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: resized, gravity: "center" }]).png().toBuffer();
}

const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const dark = { ...BG, alpha: 1 };
const leaf = await leafTransparent();

await sharp(await square(leaf, 256, 0.02, clear)).toFile("public/brand/logo-mark.png");
await sharp(await square(leaf, 192, 0.04, clear)).toFile("src/app/icon.png");
await sharp(await square(leaf, 180, 0.14, dark)).toFile("src/app/apple-icon.png");
await sharp(await square(leaf, 192, 0.14, dark)).toFile("public/icons/icon-192.png");
await sharp(await square(leaf, 512, 0.14, dark)).toFile("public/icons/icon-512.png");
await sharp(await square(leaf, 512, 0.22, dark)).toFile("public/icons/maskable-512.png");

// Logo completo (para Schema.org y correos) y la imagen para redes 1200×630.
await sharp(SRC).resize(1200).png().toFile("public/brand/vitalia-logo.png");
const logo = await sharp(SRC).resize(1200, 570).toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 3, background: BG } })
  .composite([{ input: logo, top: 30, left: 0 }]).png().toFile("src/app/opengraph-image.png");
await sharp("src/app/opengraph-image.png").toFile("src/app/twitter-image.png");

console.log("Listo: íconos, logo y opengraph-image generados.");
