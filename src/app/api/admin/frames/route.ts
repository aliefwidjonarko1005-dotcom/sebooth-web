import { getAdminUser } from "@/lib/apiSecurity";
import { guardServiceClient } from "@/lib/boothGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Frame library: .sebooth-frame.json files exported from the booth app (Admin › Frames › Export ke web),
// kept in the private bucket booth-frames and installed on a booth with the owner-signed `install_frame`.
const MAX = 40 * 1024 * 1024;

/** GET /api/admin/frames — uploaded frames, newest first. */
export async function GET() {
  if (!(await getAdminUser())) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const svc = guardServiceClient();
  if (!svc) return Response.json({ success: false, error: "Server not configured" }, { status: 503 });
  const { data } = await svc.from("booth_frames").select("id, name, sha256, size, created_at").eq("uploaded", true).order("created_at", { ascending: false });
  return Response.json({ success: true, frames: data || [] });
}

/** POST /api/admin/frames { name, sha256, size } — a new row plus a signed upload URL; confirm with POST /api/admin/frames/:id. */
export async function POST(req: Request) {
  if (!(await getAdminUser())) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const svc = guardServiceClient();
  if (!svc) return Response.json({ success: false, error: "Server not configured" }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const { name, sha256, size } = body as { name?: unknown; sha256?: unknown; size?: unknown };
  if (typeof name !== "string" || !name.trim() || typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256) ||
      typeof size !== "number" || size <= 0 || size > MAX) {
    return Response.json({ success: false, error: "Bad frame file (max 40 MB)" }, { status: 400 });
  }
  const id = crypto.randomUUID();
  const path = `${id}.json`;
  const { error } = await svc.from("booth_frames").insert({ id, name: name.trim().slice(0, 80), sha256, size, path });
  if (error) return Response.json({ success: false, error: "Save failed" }, { status: 500 });
  const { data: up, error: upErr } = await svc.storage.from("booth-frames").createSignedUploadUrl(path);
  if (upErr || !up) return Response.json({ success: false, error: "Upload URL failed" }, { status: 500 });
  return Response.json({ success: true, id, uploadUrl: up.signedUrl });
}
