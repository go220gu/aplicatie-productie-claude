export type SurveySymbolShape = { lines: number[][][]; circles?: number[][] };
export type SurveySymbol = SurveySymbolShape & { id: string; name: string; group: string; code: string };
const arrow = (x=18,y=12):number[][][] => [[[4,y],[x,y]],[[x-5,y-5],[x,y],[x-5,y+5]]];
const rotate = (lines:number[][][],turn:number) => lines.map(line=>line.map(([x,y])=>{for(let n=0;n<turn;n++)[x,y]=[24-y,x];return[x,y];}));
export const SURVEY_SYMBOLS: SurveySymbol[] = [
  {id:'warning',name:'Atenție / mențiune',group:'Repere',code:'!',lines:[[[12,4],[12,14]],[[12,18],[12,19]]]},
  {id:'question',name:'De verificat / întrebare',group:'Repere',code:'?',lines:[[[6,7],[7,4],[12,3],[17,5],[18,8],[15,11],[12,13],[12,15]],[[12,19],[12,20]]]},
  {id:'plus-minus',name:'Plus / minus',group:'Repere',code:'PM',lines:[[[5,8],[19,8]],[[12,2],[12,14]],[[5,20],[19,20]]]},
  {id:'return',name:'Întoarce piesa',group:'Direcții',code:'RET',lines:[[[18,18],[18,7],[5,7]],[[10,2],[5,7],[10,12]]]},
  ...(['right','down','left','up'] as const).map((id,i)=>({id:`arrow-${id}`,name:['Săgeată dreapta','Săgeată jos','Săgeată stânga','Săgeată sus'][i],group:'Direcții',code:['R','DN','L','UP'][i],lines:rotate(arrow(),i)})),
  ...(['ne','se','sw','nw'] as const).map((id,i)=>{const a=-Math.PI/4+i*Math.PI/2;return{id:`arrow-${id}`,name:['Săgeată dreapta sus','Săgeată dreapta jos','Săgeată stânga jos','Săgeată stânga sus'][i],group:'Direcții',code:id.toUpperCase(),lines:arrow().map(line=>line.map(([x,y])=>[12+(x-12)*Math.cos(a)-(y-12)*Math.sin(a),12+(x-12)*Math.sin(a)+(y-12)*Math.cos(a)]))};}),
  ...(['right','down','left','up'] as const).map((id,i)=>({id:`corner-${id}`,name:['Cot 90° dreapta','Cot 90° jos','Cot 90° stânga','Cot 90° sus'][i],group:'Direcții',code:`C${i+1}`,lines:rotate([[[5,20],[5,7],[19,7]],[[14,2],[19,7],[14,12]]],i)})),
  ...(['up','right','down','left'] as const).map((id,i)=>({id:`uturn-${id}`,name:['Întoarcere U sus','Întoarcere U dreapta','Întoarcere U jos','Întoarcere U stânga'][i],group:'Direcții',code:`U${i+1}`,lines:rotate([[[5,20],[5,8],[7,4],[12,3],[17,6],[18,10],[18,19]],[[13,14],[18,19],[23,14]]],i)})),
  {id:'voltage',name:'Voltaj / alimentare electrică',group:'Electric',code:'V',lines:[[[13,2],[4,14],[11,14],[9,22],[21,9],[13,9],[13,2]]]},
  {id:'no-voltage',name:'Fără alimentare electrică',group:'Electric',code:'NV',lines:[[[13,2],[4,14],[11,14],[9,22],[21,9],[13,9]],[[3,3],[21,21]]]},
  {id:'power-supply',name:'Sursă de alimentare',group:'Electric',code:'PSU',lines:[[[6,6],[18,6],[18,18],[6,18],[6,6]],[[2,12],[6,12]],[[18,12],[22,12]],[[9,10],[13,10]],[[11,8],[11,12]],[[10,15],[15,15]]]},
  {id:'ground',name:'Împământare',group:'Electric',code:'GND',lines:[[[12,2],[12,12]],[[3,12],[21,12]],[[6,16],[18,16]],[[9,20],[15,20]]]},
  {id:'socket',name:'Priză',group:'Electric',code:'PR',circles:[[12,12,9]],lines:[[[9,9],[9,12]],[[15,9],[15,12]],[[10,17],[14,17]]]},
  {id:'diameter',name:'Diametru',group:'Geometrie',code:'DIA',circles:[[12,12,8]],lines:[[[4,22],[20,2]]]},
  {id:'angle-90',name:'Unghi de 90 grade',group:'Geometrie',code:'90',lines:[[[5,3],[5,20],[22,20]],[[5,14],[11,14],[11,20]]]},
  {id:'angle-45',name:'Unghi de 45 grade',group:'Geometrie',code:'45',lines:[[[3,20],[22,20]],[[3,20],[19,4]],[[10,20],[10,17],[8,15]]]},
  {id:'level',name:'Nivel / aliniere',group:'Geometrie',code:'NIV',lines:[[[2,8],[22,8],[22,16],[2,16],[2,8]],[[10,8],[10,16]],[[14,8],[14,16]]],circles:[[12,12,1]]},
  {id:'drill',name:'Bormașină / găurire',group:'Montaj',code:'DR',lines:[[[3,5],[16,5],[19,8],[19,12],[8,12],[5,9],[3,9],[3,5]],[[19,8],[23,8]],[[10,12],[9,21],[14,21],[15,12]],[[11,15],[14,15]]]},
  {id:'driver',name:'Șurubelniță electrică',group:'Montaj',code:'SD',lines:[[[3,4],[14,4],[18,8],[18,11],[8,11],[8,21],[3,21],[3,4]],[[18,8],[23,8]],[[11,14],[14,14],[14,18],[8,18]]]},
  {id:'bolt',name:'Șurub și piuliță',group:'Montaj',code:'BOLT',lines:[[[3,4],[9,4],[9,9],[3,9],[3,4]],[[6,9],[6,22]],[[3,13],[9,11]],[[3,18],[9,16]],[[14,8],[19,5],[23,8],[23,14],[19,17],[14,14],[14,8]]],circles:[[18.5,11,2]]},
  {id:'wood-screw',name:'Holțșurub',group:'Montaj',code:'HS',lines:[[[4,3],[20,3],[15,8],[9,8],[4,3]],[[9,8],[10,19],[12,22],[14,19],[15,8]],[[9,11],[15,9]],[[10,15],[14,13]],[[10,18],[14,16]]]},
  {id:'tape',name:'Rolă bandă dubluadezivă',group:'Montaj',code:'BDA',circles:[[10,10,7],[10,10,3]],lines:[[[17,10],[17,17],[22,17],[22,21],[12,21],[8,17]]]},
  {id:'glue',name:'Adeziv / lipire',group:'Montaj',code:'GL',lines:[[[8,7],[16,7],[18,20],[6,20],[8,7]],[[10,7],[10,3],[14,3],[14,7]],[[10,12],[14,12],[14,17],[10,17],[10,12]]]},
  {id:'hand',name:'Manipulare manuală',group:'Manipulare',code:'MAN',lines:[[[5,12],[2,9],[1,11],[5,19],[8,22],[16,22],[20,16],[20,7],[18,7],[18,13],[17,4],[15,4],[15,12],[14,2],[12,2],[12,12],[10,4],[8,4],[9,13],[7,7],[5,7],[5,12]]]},
  {id:'no-hand',name:'A nu se manipula',group:'Manipulare',code:'NM',lines:[[[5,12],[2,9],[1,11],[5,19],[8,22],[16,22],[20,16],[20,7],[18,7],[18,13],[17,4],[15,4],[15,12],[14,2],[12,2],[12,12],[10,4],[8,4],[9,13]],[[2,2],[22,22]]]},
  {id:'fragile',name:'Fragil',group:'Manipulare',code:'FR',lines:[[[5,2],[19,2],[18,10],[15,13],[9,13],[6,10],[5,2]],[[12,13],[12,21]],[[7,21],[17,21]],[[13,2],[10,7],[14,7],[11,12]]]},
  {id:'two-people',name:'Manipulare în două persoane',group:'Manipulare',code:'2P',circles:[[5,5,2],[19,5,2]],lines:[[[5,8],[5,16],[2,22]],[[5,16],[8,22]],[[19,8],[19,16],[16,22]],[[19,16],[22,22]],[[5,10],[9,13]],[[19,10],[15,13]],[[9,10],[15,10],[15,16],[9,16],[9,10]]]},
  {id:'water',name:'Apă / umiditate',group:'Mediu',code:'H2O',lines:[[[12,2],[4,13],[4,17],[7,21],[17,21],[20,17],[20,13],[12,2]]]},
  {id:'heat',name:'Temperatură / căldură',group:'Mediu',code:'T',circles:[[12,18,4]],lines:[[[9,15],[9,4],[10,2],[14,2],[15,4],[15,15]],[[12,7],[12,18]]]},
  {id:'protect',name:'Echipament de protecție',group:'Mediu',code:'PPE',lines:[[[12,2],[21,6],[19,17],[12,22],[5,17],[3,6],[12,2]],[[8,12],[11,15],[17,8]]]},
];
export const surveySymbol = (id?: string) => SURVEY_SYMBOLS.find(symbol => symbol.id === id) || SURVEY_SYMBOLS[0];
