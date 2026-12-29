import { creeazaRuteAsistent } from '@/lib/server/asistent/http';

const trateaza = creeazaRuteAsistent();
type Context = { params: Promise<{ cale: string[] }> };
export const GET = async (request: Request, { params }: Context) => trateaza(request, (await params).cale);
export const POST = GET;
