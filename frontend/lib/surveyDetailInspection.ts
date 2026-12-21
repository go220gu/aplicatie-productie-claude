export type DetailInspectionFrame = {x:number;y:number;side:number};
export type DetailInspectionBounds = {x:number;y:number;width:number;height:number};
type Point = {x:number;y:number};

export function fitDetailInspection(frame:DetailInspectionFrame,bounds:DetailInspectionBounds):DetailInspectionFrame {
  const limit=Math.min(bounds.width,bounds.height);
  const side=Math.max(limit*.3,Math.min(limit*.96,frame.side));
  return {side,x:Math.max(bounds.x,Math.min(bounds.x+bounds.width-side,frame.x)),y:Math.max(bounds.y,Math.min(bounds.y+bounds.height-side,frame.y))};
}

// Transient screen geometry only: never changes the saved photo or detail crop.
export function transformDetailInspection(frame:DetailInspectionFrame,bounds:DetailInspectionBounds,ratio:number,translation:Point={x:0,y:0},anchor:Point={x:frame.x+frame.side/2,y:frame.y+frame.side/2}):DetailInspectionFrame {
  const side=fitDetailInspection({...frame,side:frame.side*ratio},bounds).side;
  const scale=side/frame.side;
  return fitDetailInspection({side,x:anchor.x+(frame.x-anchor.x)*scale+translation.x,y:anchor.y+(frame.y-anchor.y)*scale+translation.y},bounds);
}
