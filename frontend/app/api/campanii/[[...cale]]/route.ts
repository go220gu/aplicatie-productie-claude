import { creeazaRuteCampanii } from '@/lib/server/campanii/http';

const trateaza = creeazaRuteCampanii();
type Context = { params: Promise<{ cale?: string[] }> };
export const GET = async (request: Request, { params }: Context) => trateaza(request, (await params).cale);
export const POST = GET;
