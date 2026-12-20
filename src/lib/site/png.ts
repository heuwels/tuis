import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { initWasm, Resvg } from "@resvg/resvg-wasm";

// SVG to PNG with resvg, for the MCP tool that shows Claude the drawing.
// The WebAssembly build needs no native packages, so it runs on amd64 and
// arm64 alike. It has no system fonts: the drawing uses Inter from fonts/.

let ready: Promise<void> | null = null;
let font: Uint8Array | null = null;

function init(): Promise<void> {
  if (!ready) {
    const wasm = fs.readFileSync(require.resolve("@resvg/resvg-wasm/index_bg.wasm"));
    font = new Uint8Array(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "fonts", "Inter-Regular.ttf")));
    ready = initWasm(wasm).catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

export async function svgToPng(svg: string, width = 1200): Promise<Uint8Array> {
  await init();
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: Math.max(200, Math.min(3000, Math.round(width))) },
    font: { fontBuffers: [font!], defaultFontFamily: "Inter", loadSystemFonts: false },
    background: "#ffffff",
  });
  return resvg.render().asPng();
}

/** The size in pixels of a PNG or a JPEG, from its first bytes. */
export function imageSize(data: Uint8Array): { width: number; height: number; type: "png" | "jpeg" } | null {
  if (data.length > 24 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20), type: "png" };
  }
  if (data.length > 4 && data[0] === 0xff && data[1] === 0xd8) {
    let i = 2;
    while (i + 9 < data.length) {
      if (data[i] !== 0xff) return null;
      const marker = data[i + 1];
      const len = (data[i + 2] << 8) | data[i + 3];
      // SOF0 to SOF15, except DHT (C4), JPG (C8) and DAC (CC).
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: (data[i + 5] << 8) | data[i + 6], width: (data[i + 7] << 8) | data[i + 8], type: "jpeg" };
      }
      i += 2 + len;
    }
  }
  return null;
}
