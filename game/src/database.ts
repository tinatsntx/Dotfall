import type {WinRecord} from './replay.js';
export interface D1Result<T=Record<string,unknown>> {results:T[];success:boolean;meta?:{changes?:number}}
export interface D1Statement {
 bind(...values:(string|number)[]):D1Statement;
 all<T=Record<string,unknown>>():Promise<D1Result<T>>;
 first<T=Record<string,unknown>>():Promise<T|null>;
 run():Promise<D1Result>;
}
export interface Database {prepare(sql:string):D1Statement;batch(statements:D1Statement[]):Promise<D1Result[]>}
export interface LeaderboardEntry {rank:number;name:string;score:number;shotsLeft:number}
export interface PersonalBest {rank:number;bestScore:number;shotsLeft:number;total:number}
export async function readBoard(db:Database,roomId:string,version:string,email:string|null){
 const ranked=`SELECT email, display_name, score, shots_left, ROW_NUMBER() OVER (ORDER BY score DESC, shots_left DESC, achieved_at ASC, rowid ASC) AS rank, COUNT(*) OVER () AS total FROM room_scores WHERE room_id=? AND rules_version=?`;
 const top=db.prepare(`WITH ranked AS (${ranked}) SELECT rank, display_name AS name, score, shots_left AS shotsLeft FROM ranked ORDER BY rank LIMIT 10`).bind(roomId,version);
 const own=email?db.prepare(`WITH ranked AS (${ranked}) SELECT rank, score AS bestScore, shots_left AS shotsLeft, total FROM ranked WHERE email=?`).bind(roomId,version,email):db.prepare('SELECT NULL WHERE 0');
 const total=db.prepare('SELECT COUNT(*) AS total FROM room_scores WHERE room_id=? AND rules_version=?').bind(roomId,version);
 const results=await db.batch([top,own,total]);
 return {top:results[0].results as unknown as LeaderboardEntry[],personal:(results[1].results[0]??null) as unknown as PersonalBest|null,total:Number(results[2].results[0]?.total??0)};
}
export async function saveBest(db:Database,email:string,name:string,record:WinRecord,score:number,shotsLeft:number){
 const result=await db.prepare(`INSERT INTO room_scores (email,room_id,rules_version,display_name,score,shots_left,achieved_at,shot_record)
 VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(email,room_id,rules_version) DO UPDATE SET
 display_name=excluded.display_name,score=excluded.score,shots_left=excluded.shots_left,achieved_at=excluded.achieved_at,shot_record=excluded.shot_record
 WHERE excluded.score>room_scores.score OR (excluded.score=room_scores.score AND excluded.shots_left>room_scores.shots_left)
 RETURNING score`).bind(email,record.roomId,record.rulesVersion,name,score,shotsLeft,Date.now(),JSON.stringify(record.seed===undefined?record.shots:{seed:record.seed,shots:record.shots})).all();
 return result.results.length>0;
}
export async function removeScores(db:Database,email:string){await db.prepare('DELETE FROM room_scores WHERE email=?').bind(email).run();}
