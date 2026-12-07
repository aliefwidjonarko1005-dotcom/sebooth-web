import { createHash } from "crypto";
import { getAdminUser } from "@/lib/apiSecurity";
import { guardServiceClient } from "@/lib/boothGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function setup(params: Promise<{ id: string }>) {
  if (!(await getAdminUser())) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ success: false, error: "Bad id" }, { status: 400 });
  const svc = guardServiceClient();
  if (!svc) return Response.json({ success: false, error: "Server not configured" }, { status: 503 });
  return { id, svc };
}

/** POST /api/admin/frames/:id — confirm an upload: the stored file must hash to the sha256 given at creation. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await setup(params);
  if (s instanceof Response) return s;
  const { data: row } = await s.svc.from("booth_frames").select("path, sha256").eq("id", s.id).maybeSingle();
  if (!row) return Response.json({ success: false, error: "Not found" }, { status: 404 });
  const { data: file } = await s.svc.storage.from("booth-frames").download(row.path);
  const hash = file ? createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex") : null;
  if (hash !== row.sha256) {
    await s.svc.storage.from("booth-frames").remove([row.path]);
    await s.svc.from("booth_frames").delete().eq("id", s.id);
    return Response.json({ success: false, error: "Upload incomplete, try again" }, { status: 400 });
  }
  await s.svc.from("booth_frames").update({ uploaded: true }).eq("id", s.id);
  return Response.json({ success: true });
}

/** DELETE /api/admin/frames/:id — remove from the library (booths that installed it keep their copy). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await setup(params);
  if (s instanceof Response) return s;
  const { data: row } = await s.svc.from("booth_frames").select("path").eq("id", s.id).maybeSingle();
  if (row) await s.svc.storage.from("booth-frames").remove([row.path]);
  await s.svc.from("booth_frames").delete().eq("id", s.id);
  return Response.json({ success: true });
}
