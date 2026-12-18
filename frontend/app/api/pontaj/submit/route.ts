import { NextRequest, NextResponse } from "next/server";
import PocketBase from "pocketbase";
import {
  bucharestCalendarDayKey,
  bucharestDayKeyFromRecordCreated,
  COL_PONTAJ_ALERTS,
  COL_PONTAJ_ENTRIES,
  escapePbFilterValue,
  type PontajEventType,
} from "@/lib/pontaj";

function pbBaseUrl(): string {
  const raw = (
    process.env.POCKETBASE_URL ||
    process.env.NEXT_PUBLIC_POCKETBASE_URL ||
    "https://tough-scallop.pikapod.net"
  ).trim();
  let url = raw.startsWith("http") ? raw : `https://${raw.replace(/^\/+/, "")}`;
  return url.replace(/\/$/, "");
}

function getClientIp(request: NextRequest): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const xr = request.headers.get("x-real-ip");
  if (xr) return xr.trim();
  const vercel = request.headers.get("x-vercel-forwarded-for");
  if (vercel) return vercel.split(",")[0].trim();
  return "unknown";
}

function readBearer(request: NextRequest): string | null {
  const h = request.headers.get("Authorization");
  if (!h) return null;
  if (h.startsWith("Bearer ")) return h.slice(7).trim();
  return h.trim() || null;
}

/**
 * Ultimul eveniment pontaj din ziua curentă (Europe/Bucharest), după `created`.
 * Nu folosim filtru PB pe interval de zi (fus server ≠ București → false negative la „plecare”).
 */
async function getLastPontajEventTodayBucharest(pb: PocketBase, userId: string) {
  const todayKey = bucharestCalendarDayKey();
  const escUid = escapePbFilterValue(userId);
  const res = await pb.collection(COL_PONTAJ_ENTRIES).getList(1, 80, {
    filter: `user="${escUid}"`,
    sort: "-created",
    requestKey: null,
  });
  for (const it of res.items as any[]) {
    const created = it?.created;
    if (!created) continue;
    if (bucharestDayKeyFromRecordCreated(String(created)) === todayKey) {
      return it as { event_type?: PontajEventType; created?: string };
    }
  }
  return null;
}

export async function POST(request: NextRequest) {
  const token = readBearer(request);
  if (!token) {
    return NextResponse.json({ error: "Lipsește autorizarea" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalid" }, { status: 400 });
  }

  const event_type = body.event_type as PontajEventType | undefined;
  if (event_type !== "sosire" && event_type !== "plecare") {
    return NextResponse.json({ error: "event_type trebuie să fie sosire sau plecare" }, { status: 400 });
  }

  const device_id = typeof body.device_id === "string" ? body.device_id.trim() : "";
  if (!device_id || device_id.length < 4) {
    return NextResponse.json({ error: "device_id invalid" }, { status: 400 });
  }

  const exception_note =
    typeof body.exception_note === "string" ? body.exception_note.slice(0, 2000) : "";
  const lat = typeof body.lat === "number" && Number.isFinite(body.lat) ? body.lat : undefined;
  const lng = typeof body.lng === "number" && Number.isFinite(body.lng) ? body.lng : undefined;
  const accuracy_m =
    typeof body.accuracy_m === "number" && Number.isFinite(body.accuracy_m)
      ? body.accuracy_m
      : undefined;
  const client_ts = typeof body.client_ts === "string" ? body.client_ts.slice(0, 40) : "";

  const base = pbBaseUrl();
  const userPb = new PocketBase(base);
  userPb.autoCancellation(false);
  userPb.authStore.save(token, null as never);
  try {
    await userPb.collection("users").authRefresh();
  } catch {
    return NextResponse.json({ error: "Sesiune invalidă" }, { status: 401 });
  }

  const userId = (userPb.authStore.model as { id?: string } | null)?.id;
  if (!userId) {
    return NextResponse.json({ error: "Utilizator necunoscut" }, { status: 401 });
  }

  const server_ip = getClientIp(request);

  const payload: Record<string, unknown> = {
    user: userId,
    event_type,
    exception_note: exception_note || "",
    device_id,
    server_ip,
  };
  if (lat !== undefined) payload.lat = lat;
  if (lng !== undefined) payload.lng = lng;
  if (accuracy_m !== undefined) payload.accuracy_m = accuracy_m;
  if (client_ts) payload.client_ts = client_ts;

  const adminEmail = process.env.POCKETBASE_ADMIN_EMAIL?.trim();
  const adminPassword = process.env.POCKETBASE_ADMIN_PASSWORD?.trim();

  try {
    if (adminEmail && adminPassword) {
      const adminPb = new PocketBase(base);
      adminPb.autoCancellation(false);
      await adminPb.admins.authWithPassword(adminEmail, adminPassword);

      // Validare anti-dublare consecutivă în aceeași zi (Europe/Bucharest):
      // - "sosire" nu poate veni după "sosire" fără "plecare" între ele
      // - "plecare" nu poate veni după "plecare" sau fără "sosire" inițială
      const last = await getLastPontajEventTodayBucharest(adminPb, userId);
      const lastType = last?.event_type;

      if (event_type === "sosire" && lastType === "sosire") {
        return NextResponse.json(
          { error: 'Ai deja o "sosire" înregistrată. Apasă mai întâi "plecare".' },
          { status: 409 }
        );
      }
      if (event_type === "plecare" && !lastType) {
        return NextResponse.json(
          { error: 'Nu poți înregistra "plecare" înainte de "sosire".' },
          { status: 409 }
        );
      }
      if (event_type === "plecare" && lastType === "plecare") {
        return NextResponse.json(
          { error: 'Ai deja o "plecare" înregistrată. Apasă mai întâi "sosire".' },
          { status: 409 }
        );
      }

      const escDev = escapePbFilterValue(device_id);
      const escUid = escapePbFilterValue(userId);
      const conflict = await adminPb.collection(COL_PONTAJ_ENTRIES).getList(1, 1, {
        filter: `device_id="${escDev}" && user!="${escUid}"`,
        requestKey: null,
      });

      if (conflict.items.length > 0) {
        const row = conflict.items[0] as { user?: string };
        const otherId = typeof row.user === "string" ? row.user : "";
        if (otherId) {
          await adminPb.collection(COL_PONTAJ_ALERTS).create(
            {
              user: userId,
              other_user: otherId,
              device_id,
              message:
                "Același device a înregistrat deja pontaj pentru alt utilizator. Verificare necesară.",
              resolved: false,
            },
            { requestKey: null }
          );
        }
      }

      const record = await adminPb.collection(COL_PONTAJ_ENTRIES).create(payload, { requestKey: null });
      return NextResponse.json({ ok: true, id: record.id, alert_device_conflict: conflict.items.length > 0 });
    }

    const last = await getLastPontajEventTodayBucharest(userPb, userId);
    const lastType = last?.event_type;

    if (event_type === "sosire" && lastType === "sosire") {
      return NextResponse.json(
        { error: 'Ai deja o "sosire" înregistrată. Apasă mai întâi "plecare".' },
        { status: 409 }
      );
    }
    if (event_type === "plecare" && !lastType) {
      return NextResponse.json(
        { error: 'Nu poți înregistra "plecare" înainte de "sosire".' },
        { status: 409 }
      );
    }
    if (event_type === "plecare" && lastType === "plecare") {
      return NextResponse.json(
        { error: 'Ai deja o "plecare" înregistrată. Apasă mai întâi "sosire".' },
        { status: 409 }
      );
    }

    const { server_ip: _ip, ...userPayload } = payload;
    void _ip;
    const record = await userPb.collection(COL_PONTAJ_ENTRIES).create(userPayload, { requestKey: null });
    return NextResponse.json({
      ok: true,
      id: record.id,
      alert_device_conflict: false,
      hint:
        "Fără POCKETBASE_ADMIN_EMAIL/PASSWORD: alerta device comun și IP de încredere nu sunt garantate.",
    });
  } catch (e: unknown) {
    const err = e as { status?: number; message?: string; data?: unknown };
    const msg = err?.message || "Eroare PocketBase";
    return NextResponse.json({ error: msg, data: err?.data }, { status: err?.status && err.status < 600 ? err.status : 500 });
  }
}
