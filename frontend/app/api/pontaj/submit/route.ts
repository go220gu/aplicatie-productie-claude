import { NextRequest, NextResponse } from "next/server";
import { createHash } from 'node:crypto';
import PocketBase, { BaseAuthStore } from "pocketbase";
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
    "http://127.0.0.1:8090"
  ).trim();
  const url = raw.startsWith("http") ? raw : `https://${raw.replace(/^\/+/, "")}`;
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
async function getLastPontajEventTodayBucharest(pb: PocketBase, userId: string, todayKey: string) {
  const escUid = escapePbFilterValue(userId);
  const res = await pb.collection(COL_PONTAJ_ENTRIES).getList(1, 1, {
    fields: "id,event_type,created", skipTotal: true,
    filter: `user="${escUid}"`,
    sort: "-created",
    requestKey: null,
  });
  for (const it of res.items) {
    const created = it?.created;
    if (!created) continue;
    if (bucharestDayKeyFromRecordCreated(String(created)) === todayKey) {
      return it as { id:string; event_type?: PontajEventType; created?: string };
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
  const userPb = new PocketBase(base, new BaseAuthStore());
  userPb.autoCancellation(false);
  userPb.authStore.save(token, null as never);
  try {
    await userPb.collection("users").authRefresh({ headers: { "X-Craftelis-Server": "1" } });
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
    const db = adminEmail && adminPassword ? new PocketBase(base, new BaseAuthStore()) : userPb;
    const privileged = db !== userPb;
    if (adminEmail && adminPassword) {
      db.autoCancellation(false);
      await db.admins.authWithPassword(adminEmail, adminPassword);
    } else {
      delete payload.server_ip;
    }

    const day = bucharestCalendarDayKey();
    const last = await getLastPontajEventTodayBucharest(db, userId, day);
    const previous = last?.id ?? "";
    const changed = () => NextResponse.json({
      error: "Pontajul s-a schimbat. Verifică ultima înregistrare înainte de a continua."
    }, {status:409});
    if ((body.expected_day !== undefined && body.expected_day !== day) ||
        (body.expected_previous !== undefined && body.expected_previous !== previous)) return changed();
    if (last?.event_type === event_type) {
      const next = event_type === "sosire" ? "plecare" : "sosire";
      return NextResponse.json({error: `Ai deja o „${event_type}” înregistrată. Apasă mai întâi „${next}”.`}, {status:409});
    }
    if (event_type === "plecare" && last?.event_type !== "sosire") {
      return NextResponse.json({error: "Nu poți înregistra plecarea înainte de sosire."}, {status:409});
    }

    let otherId = "";
    if (privileged) {
      const conflict = await db.collection(COL_PONTAJ_ENTRIES).getList(1, 1, {
        filter: `device_id="${escapePbFilterValue(device_id)}" && user!="${escapePbFilterValue(userId)}"`,
        fields:"user", skipTotal:true, requestKey:null,
      });
      otherId = conflict.items[0]?.user || "";
    }
    if (day !== bucharestCalendarDayKey()) return changed();

    // All workers reading the same predecessor compete for one PocketBase primary key.
    const id = createHash("sha256").update(JSON.stringify(["pontaj", userId, day, previous])).digest("hex").slice(0,15);
    const entries = db.collection(COL_PONTAJ_ENTRIES);
    try {
      await entries.create({...payload, id}, {requestKey:null});
    } catch (error) {
      const existing = await entries.getOne(id, {fields:"user,event_type",requestKey:null}).catch(() => null);
      if (existing?.user === userId && existing.event_type === event_type) return changed();
      throw error;
    }

    // Only the successful writer reports a shared device. Never retry a saved clock event for an alert failure.
    let alertFailed = false;
    if (otherId) {
      try {
        await db.collection(COL_PONTAJ_ALERTS).create({
          user:userId, other_user:otherId, device_id,
          message:"Același device a înregistrat deja pontaj pentru alt utilizator. Verificare necesară.",
          resolved:false,
        }, {requestKey:null});
      } catch {
        alertFailed = true;
        console.error("[pontaj] Device alert could not be saved");
      }
    }
    return NextResponse.json({
      ok:true, id, alert_device_conflict:!!otherId, alert_failed:alertFailed,
      ...(!privileged && {hint:"Alerta pentru un dispozitiv comun și IP-ul de încredere nu sunt garantate."}),
    });
  } catch {
    return NextResponse.json({error:"Nu am putut confirma pontajul. Verifică ultima înregistrare."}, {status:503});
  }
}
