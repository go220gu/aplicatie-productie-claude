// Read-only historical metadata. Live AI sessions have been removed.
export type SurveyLiveRecord = {id:string;model:string;at:string;seconds:number;responses:number;estimatedUsd:number|null;partial:boolean;pricingDate:string;summary:string};
