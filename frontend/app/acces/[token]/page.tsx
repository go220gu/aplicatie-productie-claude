import type { Metadata } from 'next';
import PaginaAcces from '@/components/campanii/PaginaAcces';

export const metadata: Metadata = { title: 'Craftelis', description: '', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function Acces({ params }: { params: Promise<{ token: string }> }) { return <PaginaAcces token={(await params).token}/>; }
