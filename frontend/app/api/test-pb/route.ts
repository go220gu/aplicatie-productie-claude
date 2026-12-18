import { NextResponse } from 'next/server';

const PB_URL_RAW = (process.env.POCKETBASE_URL || process.env.NEXT_PUBLIC_POCKETBASE_URL || 'https://tough-scallop.pikapod.net').trim();
const PB_URL = PB_URL_RAW.startsWith('http') ? PB_URL_RAW : 'https://' + PB_URL_RAW.replace(/^\/+/, '');

export async function GET() {
  if (!PB_URL) {
    return NextResponse.json({ error: 'POCKETBASE_URL not configured' }, { status: 500 });
  }

  const base = PB_URL.replace(/\/$/, '');
  const isPikapod = base.includes('pikapod.net');
  const apiBase = isPikapod ? `${base}/_/api` : `${base}/api`;
  const testUrl = `${apiBase}/admins/auth-with-password`;

  const info: any = {
    pbUrl: PB_URL,
    isPikapod,
    apiBase,
    testUrl,
    willTry: 'Trying to POST to testUrl with test credentials...',
  };

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Origin': base,
      'Referer': `${base}/_/`,
    };

    const res = await fetch(testUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identity: 'test@test.com', password: 'test' }),
    });

    const text = await res.text();
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      parsed = text;
    }

    info.responseStatus = res.status;
    info.responseBody = parsed;
    info.success = res.ok;

    return NextResponse.json(info);
  } catch (e: any) {
    info.error = e?.message || String(e);
    return NextResponse.json(info, { status: 500 });
  }
}
