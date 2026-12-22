import type PocketBase from 'pocketbase';
import {createHash} from 'node:crypto';
import {TUTORIAL_VERSIONS,tutorialId,type TutorialAction,type TutorialId,type TutorialProgress} from '../guidedTours';
import {WorkflowIssueError} from './workflowIssuesService';
const STORE='workflow_issue_commits';
const recordId=(user:string,tour:TutorialId,action:TutorialAction)=>createHash('sha256').update(`guided-tour:${user}:${tour}:v${TUTORIAL_VERSIONS[tour]}:${action}`).digest('hex').slice(0,15);
export class GuidedToursService {
  constructor(private admin:PocketBase){}
  async read(actor:{id:string},value:unknown):Promise<TutorialProgress>{
    let tour:TutorialId;try{tour=tutorialId(value);}catch{throw new WorkflowIssueError('Tutorial necunoscut.');}
    const ids=(['dismiss','complete'] as const).map(action=>recordId(actor.id,tour,action));
    const rows=await this.admin.collection(STORE).getFullList({filter:ids.map(id=>`id="${id}"`).join(' || '),fields:'id',requestKey:null});
    const completed=rows.some(row=>row.id===ids[1]);
    return {dismissed:completed||rows.some(row=>row.id===ids[0]),completed};
  }
  async save(actor:{id:string},input:Record<string,unknown>):Promise<TutorialProgress>{
    if(Object.keys(input).some(key=>!['tour','action'].includes(key)))throw new WorkflowIssueError('Opțiune de tutorial invalidă.');
    let tour:TutorialId;try{tour=tutorialId(input.tour);}catch{throw new WorkflowIssueError('Tutorial necunoscut.');}
    if(input.action!=='dismiss'&&input.action!=='complete')throw new WorkflowIssueError('Acțiune de tutorial invalidă.');
    const id=recordId(actor.id,tour,input.action);
    // Immutable, per-action markers make concurrent dismiss/complete safe and retries idempotent.
    try{await this.admin.collection(STORE).create({id,kind:'cursor',issue_key:`tour:${actor.id}`,fingerprint:`tutorial:${tour}:v${TUTORIAL_VERSIONS[tour]}:${input.action}`,cursor:{tour,version:TUTORIAL_VERSIONS[tour],action:input.action}},{requestKey:null});}
    catch(error){
      try{await this.admin.collection(STORE).getOne(id,{fields:'id',requestKey:null});}
      catch{throw error;}
    }
    return this.read(actor,tour);
  }
}
