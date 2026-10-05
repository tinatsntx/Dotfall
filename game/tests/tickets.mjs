import worker from '../dist/server/index.js';
import {randomUUID} from 'node:crypto';
export async function ticket(DB,record,email='one@sites.test'){
 const id=randomUUID();
 const call=async data=>{const headers={'Content-Type':'application/json',Origin:'https://game.test'};if(email)headers['oai-authenticated-user-email']=email;
 const response=await worker.fetch(new Request('https://game.test/api/clock',{method:'POST',headers,body:JSON.stringify(data)}),{DB});if(!response.ok)throw Error(JSON.stringify(await response.json()));return response.json();};
 await call({action:'start',id,roomId:record.roomId});
 for(let i=0;i<record.shots.length;i++){await call({action:'pause',id,power:record.shots[i].power,sequence:i+1});if(i+1<record.shots.length)await call({action:'resume',id,sequence:i+1});}
 return {...record,clockId:id};
}
