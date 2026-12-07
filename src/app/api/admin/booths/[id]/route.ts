import { getAdminUser } from "@/lib/apiSecurity";
import { guardServiceClient, RP_ID } from "@/lib/boothGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET /api/admin/booths/:id — one booth, its last 60 days (booth_daily), pending commands and owner keys. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminUser();
  if (!admin) return Response.json({ success: false, error: "Unauthorized. Admin access required." }, { status: 401 });

  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ success: false, error: "Bad booth id" }, { status: 400 });

  const svc = guardServiceClient();
  if (!svc) return Response.json({ success: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" }, { status: 503 });

  const since = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
  const [device, daily, keys, pending] = await Promise.all([
    svc
      .from("booth_devices")
      .select("id, hostname, label, app_version, status, lock_reason, last_seen, last_ip, last_status, created_at")
      .eq("id", id)
      .maybeSingle(),
    svc
      .from("booth_daily")
      .select("day, sessions, paper_first, paper_last, paper_used")
      .eq("device_id", id)
      .gte("day", since)
      .order("day", { ascending: true }),
    svc.from("owner_keys").select("credential_id, label"),
    svc.from("booth_commands").select("id, device_id, command, created_at").eq("device_id", id).is("acked_at", null),
  ]);
  if (!device.data) return Response.json({ success: false, error: "Booth not found" }, { status: 404 });

  return Response.json({
    success: true,
    rpId: RP_ID,
    device: device.data,
    daily: daily.data || [],
    ownerKeys: keys.data || [],
    pendingCommands: pending.data || [],
  });
}
