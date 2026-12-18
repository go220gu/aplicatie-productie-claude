"use client";
import AppRecoveryPanel from '@/components/AppRecoveryPanel';
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <AppRecoveryPanel message="Pagina a întâmpinat o eroare. Poți reîncerca sau încărca versiunea actuală a aplicației." onRetry={reset}/>;
}
