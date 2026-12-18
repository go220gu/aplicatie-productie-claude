export type PhotoView={zoom:number;cx:number;cy:number};
export type PhotoScreenPoint={x:number;y:number};
export const initialPhotoView:PhotoView={zoom:1,cx:.5,cy:.5};
export function validatePhotoView(value:unknown):PhotoView {
  if(value===undefined)return {...initialPhotoView};
  const view=value as PhotoView;if(!view||![view.zoom,view.cx,view.cy].every(Number.isFinite)||view.zoom<1||view.zoom>6)throw Error('Încadrarea fotografiei este invalidă.');
  const half=.5/view.zoom;if(view.cx<half-1e-8||view.cx>1-half+1e-8||view.cy<half-1e-8||view.cy>1-half+1e-8)throw Error('Încadrarea trebuie să rămână în fotografie.');
  return clampPhotoView(view);
}
export function photoViewCrop(value?:PhotoView){const view=validatePhotoView(value);return{x:view.cx-.5/view.zoom,y:view.cy-.5/view.zoom,w:1/view.zoom,h:1/view.zoom};}
export function clampPhotoView(view:PhotoView):PhotoView {
  const zoom=Math.max(1,Math.min(6,view.zoom)),half=.5/zoom;
  return {zoom,cx:Math.max(half,Math.min(1-half,view.cx)),cy:Math.max(half,Math.min(1-half,view.cy))};
}
export function pinchPhotoView(start:PhotoView,anchor:PhotoScreenPoint,ratio:number,translation:PhotoScreenPoint,unitsPerPixel:number,width:number,height:number):PhotoView {
  const zoom=Math.max(1,Math.min(6,start.zoom*ratio)),actualRatio=zoom/start.zoom;
  return clampPhotoView({zoom,cx:anchor.x+(start.cx-anchor.x)/actualRatio-translation.x*unitsPerPixel/(actualRatio*width),cy:anchor.y+(start.cy-anchor.y)/actualRatio-translation.y*unitsPerPixel/(actualRatio*height)});
}
export function photoSwipeDirection(dx:number,dy:number,duration:number):-1|1|null {
  return duration<=1500&&Math.abs(dx)>=60&&Math.abs(dx)>Math.abs(dy)*1.5?(dx<0?1:-1):null;
}
