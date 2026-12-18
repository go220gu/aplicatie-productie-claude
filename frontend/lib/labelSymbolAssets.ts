/** Roșu standard etichete simbol (CorelDRAW). */
export const LABEL_SYMBOL_RED = "#E31E24";

/** @deprecated – folosește LABEL_SYMBOL_RED */
export const THIS_SIDE_UP_RED = LABEL_SYMBOL_RED;

/** Grafică „Fragile” exportată CorelDRAW. */
export const FRAGILE_VIEWBOX = { w: 147.27, h: 220.43 } as const;

export const FRAGILE_FRAME_PATH =
  "M7.9 9.05l132.13 0 0 204.37 -132.13 0 0 -204.37zm-7.9 -9.05l147.27 0 0 220.43 -147.27 0 0 -220.43z";

/** Text „FRAGILE” + bandă inferioară (contur vectorial). */
export const FRAGILE_TEXT_PATH =
  "M10.51 168.5l126.64 0 0 42.14 -126.64 0 0 -42.14zm11.5 31.74l0 -21.33 11.95 0 0 3.61 -8.43 0 0 5.07 7.29 0 0 3.61 -7.29 0 0 9.06 -3.52 0zm14.84 0l0 -21.33 7.4 0c1.86,0 3.21,0.19 4.05,0.58 0.85,0.38 1.52,1.06 2.02,2.04 0.51,0.98 0.76,2.1 0.76,3.36 0,1.6 -0.38,2.93 -1.15,3.97 -0.77,1.04 -1.91,1.7 -3.43,1.97 0.76,0.54 1.38,1.14 1.87,1.79 0.49,0.65 1.16,1.81 1.99,3.47l2.12 4.16 -4.2 0 -2.52 -4.66c-0.9,-1.65 -1.52,-2.7 -1.86,-3.13 -0.33,-0.43 -0.68,-0.73 -1.06,-0.88 -0.38,-0.16 -0.97,-0.24 -1.78,-0.24l-0.71 0 0 8.91 -3.52 0zm3.52 -12.31l2.6 0c1.68,0 2.73,-0.09 3.15,-0.26 0.42,-0.17 0.75,-0.48 0.98,-0.9 0.24,-0.43 0.36,-0.96 0.36,-1.6 0,-0.72 -0.16,-1.3 -0.47,-1.74 -0.31,-0.44 -0.75,-0.72 -1.32,-0.83 -0.29,-0.05 -1.14,-0.07 -2.56,-0.07l-2.74 0 0 5.42zm29.69 12.31l-3.79 0 -1.5 -4.86 -6.98 0 -1.45 4.86 -3.73 0 6.75 -21.33 3.72 0 6.97 21.33zm-6.44 -8.46l-2.42 -7.9 -2.35 7.9 4.77 0zm16.4 0.63l0 -3.61 7.56 0 0 8.51c-0.73,0.88 -1.8,1.65 -3.19,2.32 -1.39,0.67 -2.81,1 -4.24,1 -1.82,0 -3.4,-0.47 -4.75,-1.41 -1.35,-0.94 -2.36,-2.28 -3.04,-4.03 -0.68,-1.74 -1.02,-3.65 -1.02,-5.7 0,-2.22 0.38,-4.2 1.14,-5.93 0.76,-1.73 1.87,-3.06 3.33,-3.98 1.12,-0.71 2.5,-1.06 4.16,-1.06 2.16,0 3.85,0.56 5.06,1.67 1.21,1.12 1.99,2.65 2.34,4.62l-3.5 0.8c-0.24,-1.05 -0.7,-1.88 -1.38,-2.49 -0.67,-0.61 -1.51,-0.91 -2.53,-0.91 -1.53,0 -2.75,0.6 -3.65,1.79 -0.9,1.2 -1.36,2.97 -1.36,5.32 0,2.54 0.46,4.44 1.37,5.71 0.92,1.27 2.12,1.9 3.6,1.9 0.73,0 1.47,-0.18 2.21,-0.53 0.74,-0.35 1.37,-0.78 1.9,-1.29l0 -2.71 -4.01 0zm10.69 7.84l0 -21.33 3.52 0 0 21.33 -3.52 0zm6.97 0l0 -21.16 3.52 0 0 17.55 8.72 0 0 3.61 -12.24 0zm14.74 0l0 -21.33 12.88 0 0 3.61 -9.35 0 0 4.74 8.7 0 0 3.61 -8.7 0 0 5.78 9.69 0 0 3.61 -13.22 0z";

/** Pahar / simbol fragile (zonă superioară). */
export const FRAGILE_GLASS_PATH =
  "M10.45 11.88l126.98 0 0 153.42 -126.98 0 0 -153.42zm70.18 138.01l29.31 0 0 9.41 -70.63 0 0 -9.24 29.65 0 0 -43.67c0,0 -24.61,4.03 -34.1,-26.45l17.72 -19.23 1.76 -10.16 14.7 0.08 -3.19 -7.47 10.75 -7.31 -4.45 -3.19 11.84 -12.26 31.66 0 0 54.84c0,0 -4.79,30.9 -35.94,30.82l0.92 43.84zm-48.3 -82.24l-0.48 -45.79 34.25 -0.96 -12.56 11.6 7.98 0.2 -5.39 3.41 -2.66 9.55 -8.05 -1.5 0.34 11.05 -13.44 12.42z";

/** CorelDRAW folosește fill-rule evenodd pentru chenare și litere. */
export const COREL_SVG_FILL_ATTRS = 'fill-rule="evenodd" clip-rule="evenodd"';

export function buildFragileSvgMarkup(widthPx: number, heightPx: number): string {
  const { w, h } = FRAGILE_VIEWBOX;
  const a = COREL_SVG_FILL_ATTRS;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${widthPx}" height="${heightPx}" ${a}>
  <rect width="100%" height="100%" fill="#ffffff"/>
  <path ${a} fill="${LABEL_SYMBOL_RED}" d="${FRAGILE_FRAME_PATH}"/>
  <path ${a} fill="${LABEL_SYMBOL_RED}" d="${FRAGILE_TEXT_PATH}"/>
  <path ${a} fill="${LABEL_SYMBOL_RED}" d="${FRAGILE_GLASS_PATH}"/>
</svg>`;
}

/** Grafică „This side up” exportată CorelDRAW – coordonate originale. */

export const THIS_SIDE_UP_VIEWBOX = { w: 251.28, h: 311.19 } as const;

/** Săgeată mare (fill). */
export const THIS_SIDE_UP_ARROW_PATH =
  "M126.41 18.27l68.71 88.82 -37.15 0 0 127.09 78.26 0c1.66,0 3.01,-1.35 3.01,-3.01l0 -216.13c0,-1.66 -1.35,-3.01 -3.01,-3.01l-221.18 0c-1.66,0 -3.01,1.35 -3.01,3.01l0 216.13c0,1.66 1.35,3.01 3.01,3.01l79.24 0 0 -127.65 -36.31 0 68.43 -88.27z";

/** Chenar dublu (fill). */
export const THIS_SIDE_UP_FRAME_PATH =
  "M245.26 12.04l0 287.12c0,3.31 -2.7,6.02 -6.02,6.02l-227.2 0c-3.31,0 -6.02,-2.7 -6.02,-6.02l0 -287.12c0,-3.31 2.7,-6.02 6.02,-6.02l227.2 0c3.31,0 6.02,2.7 6.02,6.02zm-6.02 -12.04l-227.2 0c-6.63,0 -12.04,5.41 -12.04,12.04l0 287.12c0,6.63 5.41,12.04 12.04,12.04l227.2 0c6.63,0 12.04,-5.41 12.04,-12.04l0 -287.12c0,-6.63 -5.41,-12.04 -12.04,-12.04z";

/** Zonă interioară chenar (din path frame). */
const FRAME_INNER_TOP = 12.04;
const FRAME_INNER_HEIGHT = 287.12;
const FRAME_INNER_BOTTOM = FRAME_INNER_TOP + FRAME_INNER_HEIGHT;
const FRAME_INNER_WIDTH = 227.2;
const FRAME_INNER_H_PAD = 22;

/** Titlu centrat în banda de jos, încadrat în chenar. */
export const THIS_SIDE_UP_TITLE = {
  text: "THIS SIDE UP",
  x: THIS_SIDE_UP_VIEWBOX.w / 2,
  y: FRAME_INNER_BOTTOM - 12,
  fontSize: 34,
  /** Lățime țintă – comprimă ușor literele ca să nu atingă marginile. */
  textLength: FRAME_INNER_WIDTH - FRAME_INNER_H_PAD * 2,
  lengthAdjust: "spacingAndGlyphs" as const,
} as const;

export function buildThisSideUpSvgMarkup(widthPx: number, heightPx: number): string {
  const { w, h } = THIS_SIDE_UP_VIEWBOX;
  const { text, x, y, fontSize, textLength, lengthAdjust } = THIS_SIDE_UP_TITLE;
  const a = COREL_SVG_FILL_ATTRS;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${widthPx}" height="${heightPx}" ${a}>
  <rect width="100%" height="100%" fill="#ffffff"/>
  <path ${a} fill="${LABEL_SYMBOL_RED}" d="${THIS_SIDE_UP_ARROW_PATH}"/>
  <path ${a} fill="${LABEL_SYMBOL_RED}" d="${THIS_SIDE_UP_FRAME_PATH}"/>
  <text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="alphabetic"
    textLength="${textLength}" lengthAdjust="${lengthAdjust}"
    font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fontSize}" fill="${LABEL_SYMBOL_RED}">${text}</text>
</svg>`;
}

/** Rasterizează SVG → PNG (doar în browser). */
export function rasterizeSvgToPng(
  svgMarkup: string,
  widthPx: number,
  heightPx: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("rasterizeSvgToPng requires a browser"));
      return;
    }
    const img = new Image();
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = widthPx;
        canvas.height = heightPx;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas 2D unavailable"));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, widthPx, heightPx);
        ctx.drawImage(img, 0, 0, widthPx, heightPx);
        resolve(canvas.toDataURL("image/png"));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("SVG image load failed"));
    img.src = url;
  });
}

const MM_TO_PX = 96 / 25.4;

export function labelSizeToRasterPx(wMm: number, hMm: number): { w: number; h: number } {
  return {
    w: Math.max(120, Math.round(wMm * MM_TO_PX * 3)),
    h: Math.max(120, Math.round(hMm * MM_TO_PX * 3)),
  };
}

export async function getThisSideUpRaster(
  wMm: number,
  hMm: number,
  cache: Map<string, string>
): Promise<string> {
  const { w, h } = labelSizeToRasterPx(wMm, hMm);
  const key = `tsu_${w}x${h}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const dataUrl = await rasterizeSvgToPng(buildThisSideUpSvgMarkup(w, h), w, h);
  cache.set(key, dataUrl);
  return dataUrl;
}

export async function getFragileRaster(
  wMm: number,
  hMm: number,
  cache: Map<string, string>
): Promise<string> {
  const { w, h } = labelSizeToRasterPx(wMm, hMm);
  const key = `frag_v2_${w}x${h}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const dataUrl = await rasterizeSvgToPng(buildFragileSvgMarkup(w, h), w, h);
  cache.set(key, dataUrl);
  return dataUrl;
}
