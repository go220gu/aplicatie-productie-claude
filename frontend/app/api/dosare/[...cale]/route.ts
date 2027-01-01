import { creeazaRuteDosare } from '@/lib/server/dosare/http';

const trateaza = creeazaRuteDosare();
type Context = { params: Promise<{ cale: string[] }> };
export const GET = async (request: Request, { params }: Context) => trateaza(request, (await params).cale);
export const POST = GET;
