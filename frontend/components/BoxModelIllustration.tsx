import { BOX_MODELS, type BoxKind } from '@/lib/boxDieline';

/** Original schematic drawings; not photographs or licensed catalogue artwork. */
export default function BoxModelIllustration({ model }: { model: BoxKind }) {
  type P = [number, number, number];
  const carton = model.includes('tuck'), shipping = ['rsc','overlap','hsc'].includes(model);
  const l = carton ? 1.3 : 2.2, w = carton ? .9 : 1.4, h = carton ? 1.8 : shipping ? 1.2 : .5;
  const project = ([x,y,z]: P) => `${108+x*38-y*32},${115+x*13+y*17-z*40}`;
  const face = (points: P[], fill: string, key: string, dash = false) => <polygon key={key} points={points.map(project).join(' ')} fill={fill} stroke="#805d37" strokeWidth="1.3" strokeLinejoin="round" strokeDasharray={dash ? '3 2' : undefined}/>;
  const panels = [
    face([[0,0,0],[l,0,0],[l,w,0],[0,w,0]], '#f3dfbd','floor'),
    face([[0,0,0],[l,0,0],[l,0,h],[0,0,h]], '#d3b083','back'),
    face([[0,0,0],[0,w,0],[0,w,h],[0,0,h]], '#dec096','left'),
  ];
  if (model.startsWith('mailer')) {
    panels.push(face([[0,0,h],[l,0,h],[l,-w*.45,h+w*.8],[0,-w*.45,h+w*.8]],'#f2dab5','lid'));
    panels.push(face([[0,-w*.45,h+w*.8],[l,-w*.45,h+w*.8],[l-.12,-w*.6,h+w*.9],[.12,-w*.6,h+w*.9]],'#d6b284','tuck'));
  }
  if (shipping && model !== 'hsc') {
    const f = model === 'overlap' ? w*.85 : w*.45;
    panels.push(face([[0,0,h],[l,0,h],[l,-f*.7,h+f*.5],[0,-f*.7,h+f*.5]],'#f0d5ab','back-flap'));
    panels.push(face([[l,0,h],[l,w,h],[l+.45,w,h+.35],[l+.45,0,h+.35]],'#dabc92','right-flap'));
  }
  if (carton) panels.push(face([[0,0,h],[l,0,h],[l,-.7,h+.25],[0,-.7,h+.25]],'#edd0a3','carton-lid'));
  if (model === 'sleeve' || model === 'drawer') {
    panels.push(face([[0,0,h],[l,0,h],[l,w,h],[0,w,h]],'#f1d8b0','sleeve-top'));
    panels.push(face([[0,w,0],[l,w,0],[l,w,h],[0,w,h]],'#d8b583','front'));
    panels.push(face([[l,0,0],[l,w,0],[l,w,h],[l,0,h]],'#806344','opening'));
    if (model === 'drawer') {
      panels.push(face([[l,0,.08],[l+.7,0,.08],[l+.7,w,.08],[l,w,.08]],'#f4e0bf','drawer-base'));
      panels.push(face([[l,w,.08],[l+.7,w,.08],[l+.7,w,.43],[l,w,.43]],'#d8b583','drawer-side'));
      panels.push(face([[l+.7,0,.08],[l+.7,w,.08],[l+.7,w,.43],[l+.7,0,.43]],'#e7cba2','drawer-end'));
    }
  } else {
    panels.push(face([[l,0,0],[l,w,0],[l,w,h],[l,0,h]],'#d5ae79','right'));
    panels.push(face([[0,w,0],[l,w,0],[l,w,h],[0,w,h]],'#e6c698','front'));
  }
  if (shipping && model !== 'hsc') panels.push(face([[0,w,h],[l,w,h],[l,w+.5,h+.25],[0,w+.5,h+.25]],'#efd2a7','front-flap'));
  if (model === 'tray_lid') {
    const r = .09;
    panels.push(face([[0,0,h],[l,0,h],[l-r,r,h],[r,r,h]],'#f5e4c8','rim-back'));
    panels.push(face([[0,w,h],[l,w,h],[l-r,w-r,h],[r,w-r,h]],'#f5e4c8','rim-front'));
    panels.push(face([[0,0,h],[0,w,h],[r,w-r,h],[r,r,h]],'#e6c698','rim-left'));
    panels.push(face([[l,0,h],[l,w,h],[l-r,w-r,h],[l-r,r,h]],'#e6c698','rim-right'));
    const z = h+1.1;
    panels.push(face([[-.1,-.1,z],[l+.1,-.1,z],[l+.1,w+.1,z],[-.1,w+.1,z]],'#f1d7ae','cap-top'));
    panels.push(face([[l+.1,-.1,z],[l+.1,w+.1,z],[l+.1,w+.1,z-.3],[l+.1,-.1,z-.3]],'#cfa977','cap-side'));
    panels.push(face([[-.1,w+.1,z],[l+.1,w+.1,z],[l+.1,w+.1,z-.3],[-.1,w+.1,z-.3]],'#e5c292','cap-front'));
  }
  if (model === 'cross_wrap') {
    panels.push(face([[0,0,h],[l,0,h],[l,w,h],[0,w,h]],'#edcda0','wrap-top'));
    panels.push(face([[0,w*.48,h+.01],[l,w*.48,h+.01],[l,w*.52,h+.01],[0,w*.52,h+.01]],'#c8a374','seam'));
    panels.push(face([[l*.48,0,h+.02],[l*.52,0,h+.02],[l*.52,w,h+.02],[l*.48,w,h+.02]],'#d5b285','cross-seam'));
  }
  const doubled = model === 'tray_lock' || model === 'mailer_lock';
  return <svg viewBox="25 0 225 200" className="w-full h-full" role="img" aria-label={`Formă asamblată: ${BOX_MODELS.find(m => m.id === model)?.name}`}>
    <ellipse cx="135" cy="174" rx="78" ry="10" fill="#0f172a" opacity=".05"/>
    {panels}
    {doubled && <path d={`M${project([l-.08,0,h-.05])} L${project([l-.08,w,h-.05])} M${project([.08,0,h-.05])} L${project([.08,w,h-.05])}`} stroke="#805d37" fill="none" strokeWidth="2"/>}
    {carton && <path d={`M${project([model === 'reverse_tuck' ? l : 0,w,.08])} L${project([model === 'reverse_tuck' ? l : 0,0,.08])}`} fill="none" stroke="#805d37" strokeDasharray="3 2"/>}
  </svg>;
}
