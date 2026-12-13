// bitmap.js
function raster(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 16384 || h > 16384 || w * h > 5e7)
    throw Error("Invalid image dimensions");
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
}
function dng(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const le = view.getUint16(0) === 18761;
  const u16 = (p) => view.getUint16(p, le), u32 = (p) => view.getUint32(p, le);
  if (!le && u16(0) !== 19789 || u16(2) !== 42) throw Error("Invalid TIFF");
  const pending = [u32(4)], seen = /* @__PURE__ */ new Set(), previews = [];
  while (pending.length && seen.size < 32) {
    let values = function(tag) {
      const a = tags.get(tag);
      if (!a) return [];
      const type = u16(a + 2), n = u32(a + 4);
      if (![3, 4, 13].includes(type) || n > 16384) return [];
      const step = type === 3 ? 2 : 4, p = n * step <= 4 ? a + 8 : u32(a + 8);
      if (p + step * n > bytes.length) return [];
      return Array.from({ length: n }, (_, i) => step === 2 ? u16(p + i * step) : u32(p + i * step));
    };
    const dir = pending.shift();
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    const count = u16(dir), tags = /* @__PURE__ */ new Map();
    if (count > 2048 || dir + 6 + count * 12 > bytes.length) continue;
    for (let i = 0; i < count; i++) {
      const a = dir + 2 + i * 12;
      tags.set(u16(a), a);
    }
    const get = (k, fallback = 0) => values(k)[0] ?? fallback;
    pending.push(u32(dir + 2 + count * 12), ...values(330).slice(0, 32));
    const w2 = get(256), h2 = get(257), compression = get(259, 1), photo = get(262);
    const bits2 = get(258), channels2 = get(277, 1), rows2 = get(278, h2);
    const offsets2 = values(273), lengths = values(279);
    const jpg = get(513, offsets2.length === 1 && [6, 7].includes(compression) ? offsets2[0] : 0);
    const size = get(514, lengths[0]);
    if (jpg && size > 2 && jpg + size <= bytes.length && bytes[jpg] === 255 && bytes[jpg + 1] === 216) {
      previews.push({ area: w2 * h2, jpg, size });
    }
    if (compression === 1 && [1, 2, 34892].includes(photo) && [1, 3].includes(channels2) && [8, 16].includes(bits2) && get(284, 1) === 1 && w2 && h2 && w2 <= 16384 && h2 <= 16384 && w2 * h2 <= 5e7 && rows2 && offsets2.length === Math.ceil(h2 / rows2)) {
      const stride2 = w2 * channels2 * (bits2 / 8);
      if (offsets2.some((p, i) => p + Math.min(rows2, h2 - i * rows2) * stride2 > bytes.length)) continue;
      previews.push({ area: w2 * h2, w: w2, h: h2, rows: rows2, offsets: offsets2, bits: bits2, channels: channels2, stride: stride2, white: get(50717, 2 ** bits2 - 1), linear: photo === 34892 });
    }
  }
  const best = previews.sort((a, b) => b.area - a.area)[0];
  if (!best) throw Error("No DNG preview");
  if (best.jpg) return new Blob([bytes.subarray(best.jpg, best.jpg + best.size)], { type: "image/jpeg" });
  const { w, h, rows, offsets, bits, channels, stride, white, linear } = best, out = raster(w, h);
  const lut = new Uint8ClampedArray(2 ** bits);
  for (let i = 0; i < lut.length; i++) lut[i] = 255 * (linear ? Math.pow(i / white, 1 / 2.2) : i / white);
  let dest = 0;
  for (let y = 0; y < h; y++) {
    let p = offsets[Math.floor(y / rows)] + y % rows * stride;
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < channels; c++) {
        out.data[dest++] = lut[bits === 8 ? bytes[p] : u16(p)];
        p += bits / 8;
      }
      if (channels === 1) {
        out.data[dest] = out.data[dest - 1];
        out.data[dest + 1] = out.data[dest - 1];
        dest += 2;
      }
      out.data[dest++] = 255;
    }
  }
  return out;
}

// android-media.js
var failure;
var output;
var offset = 0;
var read = async (name) => {
  const response = await fetch(name);
  if (!response.ok) throw Error("Asset unavailable");
  return response.arrayBuffer();
};
window.nextBlock = () => {
  if (failure) return "error:" + failure;
  if (!output) return null;
  if (offset === output.length) return "done";
  const end = Math.min(output.length, offset + 147456);
  let chunk = "";
  for (; offset < end; offset += 8192)
    chunk += String.fromCharCode(...output.subarray(offset, Math.min(end, offset + 8192)));
  offset = end;
  return btoa(chunk);
};
async function image(bytes, ext) {
  let pixels;
  if (ext === "dng") {
    pixels = dng(new Uint8Array(bytes));
    if (pixels instanceof Blob) return new Uint8Array(await pixels.arrayBuffer());
  } else {
    const { default: create } = await import("./avif_dec.js");
    const decoder = await create({ wasmBinary: new Uint8Array(await read("avif_dec.wasm")) });
    pixels = decoder.decode(bytes, 8);
  }
  const { width, height, data } = pixels;
  if (!width || !height || width * height > 24e6) throw Error("size");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
  const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return new Uint8Array(await png.arrayBuffer());
}
async function video(bytes, ext) {
  const [loader, handler, wasm] = await Promise.all([read("ffmpeg-core.js"), read("transcode.js"), read("ffmpeg-core.wasm")]);
  const url = URL.createObjectURL(new Blob([loader, "\n;", handler], { type: "application/javascript" }));
  const worker = new Worker(url);
  try {
    return await new Promise((resolve, reject) => {
      worker.onerror = reject;
      worker.onmessage = (event) => event.data ? resolve(event.data) : reject(Error("Conversion failed"));
      worker.postMessage({ bytes, wasm, ts: ext === "ts" }, [bytes, wasm]);
    });
  } finally {
    worker.terminate();
    URL.revokeObjectURL(url);
  }
}
async function run() {
  const ext = location.hash.slice(1);
  const bytes = await read("data");
  output = ["avif", "dng"].includes(ext) ? await image(bytes, ext) : await video(bytes, ext);
}
run().catch(() => {
  failure = "\u7AEF\u672B\u5185\u3067\u5909\u63DB\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u5F62\u5F0F\u3084\u30B5\u30A4\u30BA\u3001Android System WebView \u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u3092\u3054\u78BA\u8A8D\u304F\u3060\u3055\u3044\u3002";
});
