import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { BaseAuthStore } from 'pocketbase';

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  
  // Verificăm doar dacă există cookie-ul
  const authCookie = request.cookies.get('pb_auth');
  const auth = new BaseAuthStore();
  try { auth.loadFromCookie(request.headers.get('cookie') || ''); } catch { /* Invalid cookie is not a session. */ }
  const isLoggedIn = auth.isValid;
  if (authCookie?.value && !isLoggedIn) response.cookies.delete('pb_auth');

  const currentPath = request.nextUrl.pathname;

  // --- REGULI DE REDIRECȚIONARE ---

  // A. Dacă utilizatorul E LOGAT și încearcă să intre pe pagina de Login
  if (isLoggedIn && currentPath.startsWith('/login')) {
    const requested = request.nextUrl.searchParams.get('returnUrl') || '/';
    const returnUrl = requested.startsWith('/') && !requested.startsWith('//') ? requested : '/';
    return NextResponse.redirect(new URL(returnUrl, request.url));
  }

  // B. Dacă utilizatorul NU E LOGAT și încearcă să intre pe o pagină protejată
  // (Orice pagină care nu e login, setup, linkul temporar al unei campanii sau resurse statice)
  if (!isLoggedIn && !currentPath.startsWith('/login') && !currentPath.startsWith('/instalare') && !currentPath.startsWith('/setup') && !currentPath.startsWith('/acces/') && !currentPath.includes('.')) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('returnUrl', currentPath + request.nextUrl.search);
    const redirect = NextResponse.redirect(loginUrl);
    if (authCookie?.value) redirect.cookies.delete('pb_auth');
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
