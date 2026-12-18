"use client";
import AppRecoveryPanel from '@/components/AppRecoveryPanel';
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="ro"><body><AppRecoveryPanel message="Interfața nu s-a putut încărca. Reîncarcă aplicația sau repară sesiunea." onRetry={reset}/></body></html>;
}
