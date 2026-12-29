import type {TourRect} from './guidedTours';
import {trSelector} from './limba/motor';
export function findTourElement(selectors:string[]):HTMLElement|null{
  for(const selector of selectors)for(const element of document.querySelectorAll<HTMLElement>(trSelector(selector))){
    const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
    if(rect.width>1&&rect.height>1&&style.visibility!=='hidden'&&style.display!=='none'&&!element.closest('[hidden],[inert]'))return element;
  }
  return null;
}
export function visibleTourRect(element:HTMLElement):TourRect|null{
  const rect=element.getBoundingClientRect();let left=Math.max(6,rect.left-5),top=Math.max(6,rect.top-5),right=Math.min(innerWidth-6,rect.right+5),bottom=Math.min(innerHeight-6,rect.bottom+5);
  for(let parent=element.parentElement;parent;parent=parent.parentElement){
    const style=getComputedStyle(parent),box=parent.getBoundingClientRect();
    if(/hidden|auto|scroll|clip/.test(style.overflowX)){left=Math.max(left,box.left);right=Math.min(right,box.right);}
    if(/hidden|auto|scroll|clip/.test(style.overflowY)){top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom);}
  }
  return right-left>2&&bottom-top>2?{x:left,y:top,width:right-left,height:bottom-top}:null;
}
export function hasOtherTourDialog(own?:HTMLElement|null,parentDialog?:HTMLElement|null):boolean {
  return [...document.querySelectorAll<HTMLElement>('[aria-modal="true"],dialog[open]')].some(element=>element!==parentDialog&&!own?.contains(element)&&!!element.getClientRects().length&&getComputedStyle(element).visibility!=='hidden');
}
