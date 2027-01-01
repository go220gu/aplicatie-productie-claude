"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera as Icoana, Images } from 'lucide-react';
import { Avertizare, Buton, Dialog, SeIncarca } from '@/components/ui/Baza';

/** Pe telefon și tabletă se deschide camera aparatului; pe calculator, camera web într-o fereastră. */
export function useCamera(onPoze: (f: File[]) => void) {
  const camera = useRef<HTMLInputElement>(null), galerie = useRef<HTMLInputElement>(null), [web, setWeb] = useState<{ numai: boolean } | null>(null), alese = (e: React.ChangeEvent<HTMLInputElement>) => { const f = [...e.target.files || []]; e.target.value = ''; if (f.length) onPoze(f); };
  return {
    fa: (numai = false) => { if (window.matchMedia('(pointer:coarse)').matches) camera.current?.click(); else setWeb({ numai }); }, alege: () => galerie.current?.click(),
    element: <><input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={alese} data-camera=""/><input ref={galerie} type="file" accept="image/*" multiple hidden onChange={alese}/>{web && <CameraWeb onInchide={() => setWeb(null)} onPoza={f => { setWeb(null); onPoze([f]); }} onAlege={web.numai ? undefined : () => { setWeb(null); galerie.current?.click(); }}/>}</>,
  };
}
export const ButoanePoze = ({ onFa, onAlege, mare = false }: { onFa: () => void; onAlege?: () => void; mare?: boolean }) => <div className="flex flex-wrap gap-2"><Buton mic={!mare} icon={Icoana} className="[@media(pointer:coarse)]:!min-h-11" onClick={onFa}>Fă poza</Buton>{onAlege && <Buton mic={!mare} icon={Images} className="[@media(pointer:coarse)]:!min-h-11" onClick={onAlege}>Alege poze</Buton>}</div>;
function CameraWeb({ onInchide, onPoza, onAlege }: { onInchide: () => void; onPoza: (f: File) => void; onAlege?: () => void }) {
  const video = useRef<HTMLVideoElement>(null), [gata, setGata] = useState(false), [eroare, setEroare] = useState('');
  useEffect(() => {
    let viu = true, flux: MediaStream | null = null; const rau = (t: string) => { if (viu) setEroare(t); };
    void (async () => { if (!navigator.mediaDevices?.getUserMedia) { rau('Camera se poate folosi numai pe adresa https a aplicației sau direct pe calculatorul-server.'); return; } try { flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); if (!viu) { flux.getTracks().forEach(t => t.stop()); return; } if (video.current) { video.current.srcObject = flux; await video.current.play().catch(() => {}); } } catch (e) { const n = (e as { name?: string }).name; rau(n === 'NotAllowedError' ? 'Browserul nu are voie să folosească camera. Permite camera pentru acest site, apoi încearcă din nou.' : n === 'NotFoundError' ? 'Calculatorul nu are cameră.' : 'Camera nu pornește. Închide programele care o folosesc și încearcă din nou.'); } })();
    return () => { viu = false; flux?.getTracks().forEach(t => t.stop()); };
  }, []);
  const fa = useCallback(() => { const v = video.current; if (!v?.videoWidth) return; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')?.drawImage(v, 0, 0); c.toBlob(b => { if (b) onPoza(new File([b], 'poza.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', .92); }, [onPoza]);
  return <Dialog lat="mare" titlu="Fă poza" onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton>{eroare ? onAlege && <Buton fel="principal" icon={Images} onClick={onAlege}>Alege de pe calculator</Buton> : <Buton fel="principal" icon={Icoana} disabled={!gata} onClick={fa}>Fă poza</Buton>}</>}>{eroare ? <Avertizare>{eroare}</Avertizare> : <div className="relative"><video ref={video} muted playsInline onLoadedData={() => setGata(true)} className="mx-auto max-h-[65dvh] w-full rounded-lg bg-slate-900 object-contain"/>{!gata && <div className="absolute inset-0 flex items-center justify-center [&_p]:!text-white"><SeIncarca text="Pornește camera…"/></div>}</div>}</Dialog>;
}
