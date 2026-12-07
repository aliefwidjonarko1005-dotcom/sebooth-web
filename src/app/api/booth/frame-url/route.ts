import { NextRequest } from "next/server";
import { authenticateApprovedBooth, signedJson } from "@/lib/boothGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PATH = "/api/booth/frame-url";

/**
 * POST /api/booth/frame-url { deviceId, ts, counter, frameId } — device-signed.
 * A 10-minute download URL for a library frame. The booth checks the file against the sha256 in the
 * owner-signed install_frame command, so this route cannot swap the frame.
 */
export async function POST(req: NextRequest) {
  const auth = await authenticateApprovedBooth(req, PATH);
  if (auth instanceof Response) return auth;
  const { svc, body } = auth;
  if (typeof body.frameId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.frameId)) return signedJson(PATH, { success: false, error: "bad frameId" });
  const { data: row } = await svc.from("booth_frames").select("path").eq("id", body.frameId).eq("uploaded", true).maybeSingle();
  if (!row) return signedJson(PATH, { success: false, error: "frame not found" });
  const { data } = await svc.storage.from("booth-frames").createSignedUrl(row.path, 600);
  return signedJson(PATH, data?.signedUrl ? { success: true, url: data.signedUrl } : { success: false, error: "url failed" });
}
