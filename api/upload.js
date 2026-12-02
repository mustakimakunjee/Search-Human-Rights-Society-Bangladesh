import crypto from "node:crypto";
import { handle, json, fail, readJson, requireSession, ghPut } from "./_lib.js";

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

export const POST = handle(async (request) => {
  const s = await requireSession(request);
  const { name, type, data } = await readJson(request);
  const ext = TYPES[type];
  if (!ext) return fail(400, "Only JPG, PNG, WEBP or GIF images");
  if (typeof data !== "string" || data.length > 4_000_000) return fail(413, "Image too large (max about 3 MB)");
  const buf = Buffer.from(data, "base64");
  const sig = buf.subarray(0, 12).toString("hex");
  const looksOk = sig.startsWith("ffd8ff") || sig.startsWith("89504e47") || sig.startsWith("47494638") || buf.subarray(8, 12).toString() === "WEBP";
  if (!looksOk) return fail(400, "Not an image");
  const base = String(name || "image").toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "image";
  const file = `${base}-${crypto.randomBytes(3).toString("hex")}.${ext}`;
  await ghPut(`src/assets/uploads/${file}`, data, null, `Upload ${file} from admin panel (${s.email})`, true);
  return json({ ok: true, path: `/assets/uploads/${file}` });
});
