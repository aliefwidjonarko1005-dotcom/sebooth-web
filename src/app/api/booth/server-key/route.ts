import { createPublicKey } from "crypto";
import { serverSigningKey } from "@/lib/boothGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/booth/server-key — the PUBLIC half of BOOTH_SIGNING_KEY (SPKI DER base64), to copy into the
 * kiosk's SERVER_PUBLIC_KEY pin. Public by design; kiosks never fetch it at runtime (they use the pin).
 */
export async function GET() {
  const key = serverSigningKey();
  if (!key) return Response.json({ success: false, error: "BOOTH_SIGNING_KEY not configured" }, { status: 503 });
  const spki = createPublicKey(key).export({ format: "der", type: "spki" }).toString("base64");
  return Response.json({ success: true, serverPublicKey: spki });
}
