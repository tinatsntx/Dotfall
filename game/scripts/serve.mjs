import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import worker from '../dist/server/index.js';
import {localDatabase} from './local-d1.mjs';
const root=resolve('dist/client'),port=Number(process.env.DOTFALL_PORT??4173);
await mkdir('.local',{recursive:true});const DB=await localDatabase('.local/preview.sqlite');
const ASSETS={async fetch(request){try{
 const pathname=decodeURIComponent(new URL(request.url).pathname),file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+sep))return new Response('Forbidden',{status:403});
 const body=await readFile(file);return new Response(body,{headers:{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.mp3':'audio/mpeg','.mp4':'video/mp4'})[extname(file)]??'application/octet-stream'}});
 }catch{return new Response('Not found',{status:404});}}};
const server=createServer(async(req,res)=>{try{
 const origin=`http://127.0.0.1:${port}`,url=new URL(req.url,origin);
 // Synthetic sign-in is confined to this loopback preview, outside the Worker.
 if(['/signin-with-chatgpt','/signout-with-chatgpt'].includes(url.pathname)){
  res.writeHead(302,{'Location':'/','Cache-Control':'no-store','Set-Cookie':`__dotfall_preview=${url.pathname==='/signin-with-chatgpt'?'1':''}; Path=/; HttpOnly; SameSite=Lax${url.pathname==='/signout-with-chatgpt'?'; Max-Age=0':''}`}).end();return;
 }
 const headers=new Headers();for(const [key,value]of Object.entries(req.headers))if(value&&!key.startsWith('oai-authenticated-user-'))headers.set(key,Array.isArray(value)?value.join(','):value);
 if(req.headers.cookie?.split(';').some(c=>c.trim()==='__dotfall_preview=1')){
  headers.set('oai-authenticated-user-email','preview@sites.test');headers.set('oai-authenticated-user-full-name','Preview Player');
 }
 const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>16384){res.writeHead(413).end('Record too large');return;}chunks.push(chunk);}
 const request=new Request(url,{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
 const response=await worker.fetch(request,{DB,ASSETS});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500).end('Local preview request failed');}});
server.listen(port,'127.0.0.1',()=>console.log(`Dotfall local preview: http://127.0.0.1:${port}/ (synthetic sign-in, local SQLite only)`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{DB.close();process.exit(0);}));
