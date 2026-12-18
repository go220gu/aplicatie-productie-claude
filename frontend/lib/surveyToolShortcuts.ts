export const SURVEY_TOOLS=['select','node','pan','line','rect','ellipse','text','dimension'] as const;
export type SurveyTool=typeof SURVEY_TOOLS[number];
export const SURVEY_TOOL_LABELS:Record<SurveyTool,string>={select:'Selectează / mută',node:'Editează noduri',pan:'Mână / pan',line:'Linie',rect:'Dreptunghi',ellipse:'Elipsă',text:'Text',dimension:'Cotă cu denumire'};
export const DEFAULT_SURVEY_SHORTCUTS:Record<SurveyTool,string>={select:'V',node:'N',pan:'H',line:'L',rect:'R',ellipse:'E',text:'T',dimension:'D'};
export function surveyToolChord(event:{key:string;ctrlKey?:boolean;metaKey?:boolean;altKey?:boolean;shiftKey?:boolean}){const key=event.key.length===1?event.key.toUpperCase():event.key;if(!/^[A-Z0-9]$/.test(key))return'';return[event.ctrlKey||event.metaKey?'Ctrl':'',event.altKey?'Alt':'',event.shiftKey?'Shift':'',key].filter(Boolean).join('+');}
export function restoreSurveyShortcuts(value:unknown):Record<SurveyTool,string>{
  const result={...DEFAULT_SURVEY_SHORTCUTS};if(!value||typeof value!=='object')return result;const row=value as Record<string,unknown>,used=new Set<string>();
  for(const tool of SURVEY_TOOLS){const chord=row[tool];if(typeof chord!=='string'||chord!==''&&!/^(Ctrl\+)?(Alt\+)?(Shift\+)?[A-Z0-9]$/.test(chord)||['Ctrl+A','Ctrl+D','Ctrl+Z','Ctrl+Y','Ctrl+V','Ctrl+C','Ctrl+X'].includes(String(chord))||chord&&used.has(chord))continue;result[tool]=chord;if(chord)used.add(chord);}
  // Invalid imports cannot create conflicts with defaults that were retained.
  used.clear();for(const tool of SURVEY_TOOLS){if(result[tool]&&used.has(result[tool]))result[tool]='';if(result[tool])used.add(result[tool]);}return result;
}
