type Point={id:string;x:number;y:number};

/** Small features retain visible edges instead of being covered by their corner handles. */
export function surveyPointRadius(point:Point,points:Point[],interactive:boolean){
  const nearest=points.filter(other=>other.id!==point.id).reduce((distance,other)=>Math.min(distance,Math.hypot(point.x-other.x,point.y-other.y)),Infinity);
  return Math.max(1.25,Math.min(interactive?8:4,nearest*0.2));
}

/** Transparent touch areas may overlap; always select the geometrically nearest vertex. */
export function nearestSurveyPoint(points:Point[],x:number,y:number){
  return points.reduce<Point|undefined>((nearest,point)=>!nearest||Math.hypot(point.x-x,point.y-y)<Math.hypot(nearest.x-x,nearest.y-y)?point:nearest,undefined);
}
