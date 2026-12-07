import { NextRequest } from "next/server";
import { authenticateApprovedBooth, signedJson } from "@/lib/boothGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PATH = "/api/booth/test-photo";
const MAX_B64 = 3_000_000; // ~2.2 MB JPEG; the booth sends ≤1600 px at q80

/**
 * POST /api/booth/test-photo — the owner's test capture (`test_capture` command), device-signed.
 * Body: { deviceId, ts, counter, image (base64 JPEG), exposure }. Only the latest photo per booth is kept.
 */
export async function POST(req: NextRequest) {
  const auth = await authenticateApprovedBooth(req, PATH);
  if (auth instanceof Response) return auth;
  const { svc, deviceId, body } = auth;

  const image = body.image;
  if (typeof image !== "string" || image.length > MAX_B64 || !image.startsWith("/9j/")) {
    return signedJson(PATH, { success: false, error: "image must be a base64 JPEG under 2 MB" });
  }
  const exposure = body.exposure && typeof body.exposure === "object" && JSON.stringify(body.exposure).length < 1000 ? body.exposure : null;
  const { error } = await svc
    .from("booth_test_photos")
    .upsert({ device_id: deviceId, image, exposure, taken_at: new Date().toISOString() });
  return signedJson(PATH, error ? { success: false, error: "save failed" } : { success: true });
}
