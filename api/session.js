import { handle, json, configured, requireSession } from "./_lib.js";
export const GET = handle(async (request) => {
  if (!configured()) return json({ configured: false }, 503);
  const s = await requireSession(request);
  return json({ configured: true, email: s.email });
});
