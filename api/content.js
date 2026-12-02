import { handle, json, fail, readJson, requireSession, ghGet, ghPut, CONTENT_FILES } from "./_lib.js";

export const GET = handle(async (request) => {
  await requireSession(request);
  const key = new URL(request.url).searchParams.get("file");
  const path = CONTENT_FILES[key];
  if (!path) return fail(400, "Unknown file");
  const file = await ghGet(path);
  if (!file) return fail(404, "Not found");
  return json({ data: JSON.parse(file.text), sha: file.sha });
});

export const PUT = handle(async (request) => {
  const s = await requireSession(request);
  const { file: key, data, sha } = await readJson(request);
  const path = CONTENT_FILES[key];
  if (!path) return fail(400, "Unknown file");
  if (!data || typeof data !== "object" || Array.isArray(data)) return fail(400, "Invalid data");
  const text = JSON.stringify(data, null, 2) + "\n";
  if (text.length > 500_000) return fail(413, "Too large");
  const out = await ghPut(path, text, sha, `Update ${key} from admin panel (${s.email})`);
  return json({ ok: true, sha: out.sha });
});
