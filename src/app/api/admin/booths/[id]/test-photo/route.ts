import { getAdminUser } from "@/lib/apiSecurity";
import { guardServiceClient } from "@/lib/boothGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET /api/admin/booths/:id/test-photo — the latest test capture of a booth as JSON { takenAt, exposure, image (base64) }. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminUser();
  if (!admin) return Response.json({ success: false, error: "Unauthorized. Admin access required." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ success: false, error: "Bad booth id" }, { status: 400 });
  const svc = guardServiceClient();
  if (!svc) return Response.json({ success: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" }, { status: 503 });

  const { data } = await svc.from("booth_test_photos").select("image, exposure, taken_at").eq("device_id", id).maybeSingle();
  return Response.json({ success: true, photo: data ? { image: data.image, exposure: data.exposure, takenAt: data.taken_at } : null });
}
