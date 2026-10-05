import {readProgress,emptyProgress,type Progress} from './progress.js';
import {dayNumber} from './daily.js';
export interface HistoryEntry {roomId:string;rulesVersion:string;score:number;stars:number;shots:number;endedAt:number;elapsedMs:number|null;ranked:boolean}
export interface Profile {progress:Progress;history:HistoryEntry[]}
// Cloud progress is personal convenience data, never leaderboard evidence.
export function cleanProgress(value:unknown):Progress{
 const p=readProgress({getItem:()=>JSON.stringify(value)}),today=Math.floor(Date.now()/864e5);
 for(const [id,score]of Object.entries(p.best))p.best[id]=Math.min(score,1000000);
 for(const date of Object.keys(p.daily)){const day=dayNumber(date)!;if(day>today+1||day<today-400)delete p.daily[date];}
 p.endless=Math.min(p.endless,1000000);
 const dates=Object.keys(p.daily).filter(d=>p.daily[d]>0).sort();let count=0,best=0,last='';
 for(const date of dates){count=last&&(dayNumber(date)! - dayNumber(last)!)===1?count+1:1;best=Math.max(best,count);last=date;}
 p.streak={last,count,best};
 if(!['none','party','top','crown','halo'].includes(p.wear.hat))p.wear.hat='none';
 if(!['lavender','mint','sunset','midnight'].includes(p.wear.cabinet))p.wear.cabinet='lavender';
 return p;
}
export function mergeProgress(base:Progress,incoming:Progress):Progress{
 const out=emptyProgress();
 for(const field of ['stars','best','daily'] as const)for(const key of new Set([...Object.keys(base[field]),...Object.keys(incoming[field])]))out[field][key]=Math.max(base[field][key]??0,incoming[field][key]??0);
 out.endless=Math.max(base.endless,incoming.endless);out.wear={...incoming.wear};return cleanProgress(out);
}
