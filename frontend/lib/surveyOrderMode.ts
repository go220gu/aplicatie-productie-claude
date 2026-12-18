export const isSurveyOrderTitle=(value:unknown)=>typeof value==='string'&&/^\s*\[releveu\]/i.test(value);
export const surveyOrderHiddenSections=['estimare','logistica'] as const;
/** Survey orders retain their old data, but do not require commercial articles or shipping. */
export const surveyOrderRequirements=(survey:boolean)=>({articles:!survey,logistics:!survey});
