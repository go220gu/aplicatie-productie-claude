import { creeazaRutePublice } from '@/lib/server/campanii/acces';
export const runtime = 'nodejs';
const trateaza = creeazaRutePublice();
type Context = { params: Promise<{ cale: string[] }> };
export const GET = async (request: Request, { params }: Context) => trateaza(request, (await params).cale);
export const POST = GET;
