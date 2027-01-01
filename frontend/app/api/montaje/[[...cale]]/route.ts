import { creeazaRuteMontaje } from '@/lib/server/montaje/http';

const trateaza = creeazaRuteMontaje();
type Context = { params: Promise<{ cale?: string[] }> };
export const GET = async (request: Request, { params }: Context) => trateaza(request, (await params).cale);
export const POST = GET;
