import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const load = file => { const exports = {}; vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports }); return exports; };
test('temporary keyboard fitting does not replace the manually chosen floating anchor', () => {
  const { fitFloatingPosition } = load('mobileDesktop.ts');
  const preferred = { x: 400, y: 300 }, panel = { width: 200, height: 50 };
  const closed = fitFloatingPosition(preferred, { width: 844, height: 390 }, panel);
  const open = fitFloatingPosition(preferred, { width: 844, height: 180 }, panel);
  assert.equal(open.y, 130); assert.equal(closed.y, 300);
  assert.equal(fitFloatingPosition(preferred, { width: 844, height: 390 }, panel).y, 300);
  assert.deepEqual(preferred, { x: 400, y: 300 });
});

test('mobile toolbar snaps near edges and keeps that edge during keyboard resize and minimizing',()=>{
  const {fitFloatingPosition,nearestFloatingEdge}=load('mobileDesktop.ts');
  const viewport={width:400,height:800},panel={width:230,height:36},position={x:169,y:470};
  const edge=nearestFloatingEdge(position,viewport,panel);assert.equal(edge,'right');
  assert.equal(fitFloatingPosition(position,viewport,panel,edge).x,170);
  const minimized=fitFloatingPosition(position,viewport,{width:52,height:36},edge);assert.equal(minimized.x,348);assert.equal(minimized.y,470);
  const keyboard=fitFloatingPosition(position,{width:400,height:300},panel,edge);assert.equal(keyboard.x,170);assert.equal(keyboard.y,264);
  assert.equal(fitFloatingPosition(position,viewport,panel,edge).y,470,'Closing the keyboard restores the preferred anchor');
  assert.equal(nearestFloatingEdge({x:70,y:300},viewport,{width:100,height:36}),null,'Dragging into the middle detaches the toolbar');
});

test('dragging and minimizing the mobile toolbar persist its edge and reopen collapsed',()=>{
  const entries=new Map(),storage={getItem:key=>entries.get(key)||null,setItem:(key,value)=>entries.set(key,value)},jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
  entries.set('toolbar-test',JSON.stringify({x:120,y:450}));
  const source=ts.transpileModule(fs.readFileSync(new URL('../components/FloatingMobilePanel.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  function mount(){const states=[],refs=[];let si=0,ri=0;const react={useState:initial=>{const i=si++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],value=>states[i]=typeof value==='function'?value(states[i]):value];},useRef:initial=>refs[ri++]||(refs[ri-1]={current:initial}),useEffect:()=>{}};
    const exports={};vm.runInNewContext(source,{exports,require:name=>name==='react'?react:name==='react/jsx-runtime'?jsx:name==='lucide-react'?{}:load('mobileDesktop.ts'),localStorage:storage,sessionStorage:storage,window:{visualViewport:{width:400,height:800,offsetLeft:0,offsetTop:0}},innerWidth:400,innerHeight:800});
    return ()=>{si=ri=0;const tree=exports.default({scale:1,storageKey:'toolbar-test',label:'toolbar',dockable:true,children:'controls'});tree.props.ref.current={getBoundingClientRect:()=>({width:states[2]?52:230,height:36})};return tree;};
  }
  const nodes=tree=>tree&&typeof tree==='object'?[tree,...[tree.props?.children].flat(Infinity).flatMap(nodes)]:[];
  const render=mount();let tree=render();const grip=()=>nodes(tree).find(n=>n.type==='button'&&n.props['aria-label']==='Mută toolbar');
  grip().props.onPointerDown({pointerId:1,clientX:120,clientY:450,preventDefault:()=>{},currentTarget:{setPointerCapture:()=>{}}});
  grip().props.onPointerMove({pointerId:1,clientX:169,clientY:470});tree=render();grip().props.onPointerUp({pointerId:1});tree=render();
  assert.equal(JSON.parse(entries.get('toolbar-test')).edge,'right');
  nodes(tree).find(n=>n.props?.['aria-label']==='Minimizează bara mobilă').props.onClick();tree=render();assert.equal(JSON.parse(entries.get('toolbar-test')).collapsed,true);
  entries.clear();const prima=mount()();assert(nodes(prima).some(n=>n.props?.['aria-label']==='Extinde bara mobilă'),'Fără o alegere salvată bara pornește strânsă, ca să nu acopere pagina');
  entries.set('toolbar-test',JSON.stringify({x:120,y:450,edge:null,collapsed:false}));assert(nodes(mount()()).some(n=>n.props?.['aria-label']==='Minimizează bara mobilă'),'Cine a lăsat-o deschisă o găsește deschisă');
  entries.set('toolbar-test',JSON.stringify({x:348,y:470,edge:'right',collapsed:true}));
  const reopened=mount()();assert(nodes(reopened).some(n=>n.props?.hidden===true));assert(nodes(reopened).some(n=>n.props?.['aria-label']==='Extinde bara mobilă'));
});
test('changing desktop resolution enforces a fresh fit and then restores pinch zoom bounds', () => {
  const { desktopViewportContent } = load('mobileDesktop.ts');
  for (const width of [1280,1440,1920,2560]) {
    const scale = 844 / width, locked = desktopViewportContent(844,width,true), released = desktopViewportContent(844,width);
    assert(locked.includes(`width=${width},`)); assert(locked.includes(`minimum-scale=${scale}`)); assert(locked.includes(`maximum-scale=${scale}`));
    assert(released.includes(`minimum-scale=${scale}`), 'Desktop never shrinks below fit after a dialog or content change'); assert(released.includes('maximum-scale=5')); assert(released.includes('user-scalable=yes'));
  }
});
test('three keyboard presets have distinct increasing key sizes for text and number entry', () => {
  const { KEYBOARD_SIZES } = load('virtualKeyboard.ts');
  assert.deepEqual(Object.keys(KEYBOARD_SIZES), ['small','medium','large']);
  assert(KEYBOARD_SIZES.small.width < KEYBOARD_SIZES.medium.width && KEYBOARD_SIZES.medium.width < KEYBOARD_SIZES.large.width);
  assert(KEYBOARD_SIZES.small.numberWidth < KEYBOARD_SIZES.large.numberWidth);
});
