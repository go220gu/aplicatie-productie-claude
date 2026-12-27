import { creeazaRute } from '@/lib/server/comercial/http';

const trateaza = creeazaRute();
type Context = { params: Promise<{ cale: string[] }> };
export const GET = async (request: Request, { params }: Context) => trateaza(request, (await params).cale);
export const POST = GET;
