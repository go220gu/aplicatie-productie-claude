import { NextRequest, NextResponse } from 'next/server';

const PB_URL_RAW = (process.env.POCKETBASE_URL || process.env.NEXT_PUBLIC_POCKETBASE_URL || 'https://tough-scallop.pikapod.net').trim();
const PB_URL = PB_URL_RAW.startsWith('http') ? PB_URL_RAW : 'https://' + PB_URL_RAW.replace(/^\/+/, '');

/**
 * Proxy pentru PocketBase - forward request-uri către PocketBase cu Origin/Referer corecte.
 * Ex: POST /api/pb-proxy/admins/auth-with-password → POST https://tough-scallop.pikapod.net/api/admins/auth-with-password
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, (await params).path, 'GET');
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, (await params).path, 'POST');
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, (await params).path, 'PATCH');
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, (await params).path, 'DELETE');
}

async function proxyRequest(request: NextRequest, pathSegments: string[], method: string) {
  if (!PB_URL) {
    return NextResponse.json({ error: 'POCKETBASE_URL not configured' }, { status: 500 });
  }

  const base = PB_URL.replace(/\/$/, '');
  // Pe Pikapod, Railway (și altele) API-ul e la /_/api/ (nu la /api/ public). Forțăm /_/api/ pentru toate.
  const apiBase = `${base}/_/api`;
  const path = pathSegments.join('/');
  const targetUrl = `${apiBase}/${path}`;

  // Preiau query string din request original
  const url = new URL(request.url);
  const queryString = url.search;
  const finalUrl = targetUrl + queryString;

  // Antete ca și cum request-ul vine din browser pe PocketBase (same-origin)
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Origin': base,
    'Referer': `${base}/_/`,
  };

  // Copiez Authorization dacă există în request-ul original
  const authHeader = request.headers.get('Authorization');
  if (authHeader) headers['Authorization'] = authHeader;

  try {
    let body: string | undefined;
    if (method !== 'GET' && method !== 'DELETE') {
      body = await request.text();
    }

    console.log(`[PB-Proxy] ${method} ${finalUrl}`);
    const res = await fetch(finalUrl, {
      method,
      headers,
      body: body || undefined,
    });

    const contentType = res.headers.get('content-type');
    let responseBody: unknown;
    if (contentType?.includes('application/json')) {
      responseBody = await res.json();
    } else {
      responseBody = await res.text();
    }

    if (!res.ok) {
      console.error(`[PB-Proxy] Error ${res.status} from ${finalUrl}:`, responseBody);
      // Returnăm eroarea cu detalii pentru debug
      return NextResponse.json({
        error: 'PocketBase request failed',
        detail: responseBody,
        status: res.status,
        url: finalUrl,
      }, { status: res.status });
    }

    return NextResponse.json(responseBody, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  } catch (e) {
    console.error('PB proxy error:', e instanceof Error ? e.message : String(e));
    return NextResponse.json({ error: (e instanceof Error && e.message) || 'Proxy error', detail: String(e) }, { status: 500 });
  }
}
