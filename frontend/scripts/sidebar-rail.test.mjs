import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(file, dependencies={}) {
  const mod={exports:{}};
  const source=ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  new Function('exports','module','require',source)(mod.exports,mod,name=>name in dependencies?dependencies[name]:name==='@/lib/limba/motor'?{tr:x=>x,trSelector:x=>x}:require(name));
  return mod.exports;
}
const {ADMIN_PAGES,accessibleAdminPages}=load('../lib/adminNavigation.ts');
const customization=load('../lib/uiCustomization.ts');
const {NAV_ITEMS,normalizeCustomization,userCustomization,withUserCustomization}=customization;
test('button sizes are validated and saved independently for each user',()=>{
  assert.equal(normalizeCustomization().sidebarScale,100);
  for(const invalid of [NaN,Infinity,'150',null])assert.equal(normalizeCustomization({sidebarScale:invalid}).sidebarScale,100);
  assert.equal(normalizeCustomization({sidebarScale:0}).sidebarScale,75);
  assert.equal(normalizeCustomization({sidebarScale:400}).sidebarScale,200);
  assert.equal(normalizeCustomization({sidebarScale:133}).sidebarScale,135);
  const first=normalizeCustomization({sidebarScale:135}),second=normalizeCustomization({sidebarScale:175});
  const saved=withUserCustomization(withUserCustomization({unrelated:'kept'},'alice',first),'bob',second);
  assert.equal(userCustomization(saved,'alice').sidebarScale,135);
  assert.equal(userCustomization(saved,'bob').sidebarScale,175);
  assert.equal(userCustomization(saved,'new-user').sidebarScale,100);
  assert.equal(saved.unrelated,'kept');
  const {sidebarLayoutStyles}=load('../lib/sidebarLayout.ts',{'./uiCustomization':customization});
  assert(sidebarLayoutStyles(135).includes('--rail-gutter: 64.8px'));
  assert(sidebarLayoutStyles('untrusted').includes('--rail-scale: 1;'));
});
test('administration directory retains existing access restrictions',()=>{
  const none=()=> 'none', reports=zone=>zone==='pontaj_admin'?'view':'none';
  assert.deepEqual(accessibleAdminPages(false,none).map(x=>x.path),['/admin/customization']);
  assert.deepEqual(accessibleAdminPages(false,reports).map(x=>x.path).sort(),['/admin/customization','/admin/departments','/admin/pontaj']);
  assert.equal(accessibleAdminPages(true,()=> 'edit').length,ADMIN_PAGES.length);
  assert.deepEqual(accessibleAdminPages(true,none).map(x=>x.path),['/admin/customization']);
  for(const page of ADMIN_PAGES)assert(fs.existsSync(new URL(`../app${page.path}/page.tsx`,import.meta.url)),`${page.path} exists`);
  assert.equal(new Set(ADMIN_PAGES.map(page=>page.path)).size,ADMIN_PAGES.length);
});

const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'};
const react={useCallback:fn=>fn,useState:value=>[value,()=>{}],useRef:()=>({current:null}),useEffect:()=>{},useLayoutEffect:()=>{},useSyncExternalStore:(_,read,server)=>server()};
const {default:Rail}=load('../components/SidebarRail.tsx',{
  react,'react/jsx-runtime':jsx,'next/link':'a',
  '@/hooks/useSidebarScroll':{useSidebarScroll:()=>({scrollRef:{current:null},contentRef:{current:null}})},
});
function nodes(tree,predicate){
  if(!tree||typeof tree!=='object')return [];
  const children=[tree.props?.children].flat(Infinity);
  return [...(predicate(tree)?[tree]:[]),...children.flatMap(child=>nodes(child,predicate))];
}
test('rail picks only the most specific active route, keeps input order and disables prefetch',()=>{
  const items=['calendar','warehouse','supplies'].map(id=>NAV_ITEMS.find(item=>item.id===id));
  const tree=Rail({items,pathname:'/aprovizionare/materiale-comandate',label:item=>item.label,admin:true,unread:0,hidden:false,onNavigate:()=>{},scope:'test'});
  const links=nodes(tree,node=>node.type==='a');
  assert.deepEqual(links.slice(0,3).map(node=>node.props['data-sidebar-item']),items.map(item=>item.id));
  assert.deepEqual(links.filter(node=>node.props['aria-current']==='page').map(node=>node.props.href),['/aprovizionare']);
  assert(links.every(node=>node.props.prefetch===false&&node.props['aria-label']));
  assert.equal(links.at(-1).props.href,'/admin');
  assert.equal(tree.props.inert,false);
  assert.equal(nodes(tree,node=>node.type==='button'&&node.props['data-sidebar-account']!==undefined).length,1);
  const personal=Rail({items:[],pathname:'/comenzi',label:item=>item.label,admin:false,unread:0,hidden:true,onNavigate:()=>{},scope:'test'});
  assert.equal(nodes(personal,node=>node.type==='a')[0].props.href,'/admin/customization');
  assert.equal(personal.props.inert,true);
});
test('mobile navigation and rail share filtering without restoring the large sidebar',()=>{
  const preferences=normalizeCustomization({order:['calendar','warehouse','orders','issues'],hidden:['calendar']});
  const effects=[];
  const {default:Sidebar}=load('../components/Sidebar.tsx',{
    react:{...react,useEffect:effect=>effects.push(effect)},'react/jsx-runtime':jsx,'next/link':'a',
    'next/navigation':{usePathname:()=>'/comenzi',useRouter:()=>({})},
    '@/lib/pocketbase':{authStore:{model:{id:'test',roluri:[]}}},
    '@/hooks/usePermissions':{usePermissions:()=>({loading:false,can:zone=>zone==='magazie'?'none':'view'})},
    '@/context/LanguageContext':{useLanguage:()=>({t:key=>key,locale:'ro'})},
    '@/context/UiCustomizationProvider':{useUiCustomization:()=>({preferences})},
    '@/hooks/useIdentitate':{useIdentitate:()=>null},
    '@/hooks/useNotificationPermission':{useNotificationPermission:()=> 'default'},
    '@/hooks/useOperatorChatUnread':{useOperatorChatUnread:()=>({unreadUtilaje:[]})},
    '@/lib/uiCustomization':{NAV_ITEMS,accesNav:customization.accesNav},
    '@/lib/machineAlerts':{},'@/lib/saveFeedback':{},
    '@/lib/sidebarLayout':{sidebarLayoutStyles:()=>''},
    '@/lib/accountMenu':load('../lib/accountMenu.ts'),
    '@/hooks/useSidebarScroll':{useSidebarScroll:()=>({scrollRef:{current:null},contentRef:{current:null}})},
    './GardaHala':{doarHala:()=>false},
    './SidebarRail':{default:Rail,__esModule:true},'./NotificationCenterBell':{},
    './NotificationCenterProvider':{useNotificationCenter:()=>({loaded:false,enabled:true})},
    '@/context/AppFeaturesProvider':{useAppFeature:()=>false},
  });
  const reported=[];
  const tree=Sidebar({onToggle:value=>reported.push(value)});
  assert.equal(nodes(tree,node=>node.props?.className?.includes('ui-sidebar-toggle')).length,0,'No top-left sidebar toggle remains');
  const rail=nodes(tree,node=>node.type===Rail)[0];
  assert.equal(rail.props.items.some(item=>['calendar','warehouse','issues'].includes(item.id)),false);
  assert.equal(rail.props.items[0].id,'orders');
  const menu=nodes(tree,node=>node.props?.id==='app-account-menu')[0];
  const mobile=nodes(menu,node=>node.props?.['aria-label']==='Navigație mobilă')[0];
  assert.deepEqual(nodes(mobile,node=>node.props?.['data-sidebar-item']).map(node=>node.props['data-sidebar-item']),rail.props.items.map(item=>item.id));
  assert.equal(nodes(tree,node=>node.type==='aside'||node.props?.className?.includes('ui-sidebar-backdrop')).length,0);
  assert.equal(menu.props.hidden,true);
  assert.equal(rail.props.hidden,false,'The icon rail stays visible when the account menu opens');
  // This effect reports the rail footprint to older page layouts, regardless of drawer state.
  const footprint=effects.find(effect=>String(effect).includes('onToggle'));
  footprint();assert.deepEqual(reported,[false]);
});

test('account popover stays beside its trigger and within small or shifted viewports',()=>{
  const {accountMenuPosition}=load('../lib/accountMenu.ts');
  const desktop=accountMenuPosition({left:0,right:32,bottom:788},{left:0,top:0,width:1280,height:800},300);
  assert.equal(desktop.left,40);assert.equal(desktop.top,488);assert.equal(desktop.width,288);
  for(const viewport of [{left:0,top:0,width:320,height:400},{left:90,top:120,width:390,height:300},{left:0,top:0,width:250,height:180}]){
    const position=accountMenuPosition({left:viewport.left+8,right:viewport.left+80,bottom:viewport.top+viewport.height-10},viewport,700);
    assert(position.left>=viewport.left+8);assert(position.left+position.width<=viewport.left+viewport.width-8);
    assert(position.top>=viewport.top+8);assert(position.top+position.maxHeight<=viewport.top+viewport.height-8);
  }
});
