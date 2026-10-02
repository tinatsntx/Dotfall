import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright-core/index.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import {angleFor} from '/workspace/dotfall-game/tests/browser-helpers.mjs';
const directory='/workspace/dotfall-video';await mkdir(`${directory}/recording`,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1280,height:900},recordVideo:{dir:`${directory}/recording`,size:{width:1280,height:900}}});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{window.tools=new Map();Object.defineProperty(document,'modelContext',{value:{registerTool(t){window.tools.set(t.name,t);}}});});
await page.goto('http://127.0.0.1:4173/');await page.waitForTimeout(400);
const arena=await page.locator('#arena').boundingBox();await writeFile(`${directory}/arena.json`,JSON.stringify(arena));
await page.locator('#music').click();await page.locator('#effects').click();await page.locator('#launch').click();
await page.evaluate(()=>{const cursor=document.createElement('div');cursor.id='record-cursor';Object.assign(cursor.style,{position:'fixed',width:'13px',height:'13px',borderRadius:'50%',background:'#fff',border:'2px solid #6d527e',boxShadow:'0 0 0 6px #9e78b440',pointerEvents:'none',zIndex:'2000',left:'0',top:'0',transform:'translate(-50%,-50%)'});document.body.append(cursor);document.addEventListener('pointermove',e=>{cursor.style.left=e.clientX+'px';cursor.style.top=e.clientY+'px';});document.addEventListener('pointerdown',()=>cursor.style.background='#e9b381');document.addEventListener('pointerup',()=>cursor.style.background='#fff');});
const state=()=>page.evaluate(()=>window.tools.get('read_dotfall_round').execute({}));
const ready=()=>page.waitForFunction(()=>['ready','end'].includes(window.tools.get('read_dotfall_round').execute({}).phase),{},{timeout:15000});
await page.waitForTimeout(1000);
// A real recorded mouse pull for the opening shot.
let aim=angleFor((await state()).board,0),board=await page.locator('#board').boundingBox(),launcher=await page.locator('#launcher').boundingBox();
let distance=board.width*.22*aim.power/100;
if(distance>=12){const ax=launcher.x+launcher.width/2,ay=launcher.y+launcher.height/2,radians=aim.angle*Math.PI/180;await page.mouse.move(ax,ay);await page.mouse.down();await page.mouse.move(ax-Math.cos(radians)*distance,ay+Math.sin(radians)*distance,{steps:20});await page.waitForTimeout(550);await page.mouse.up();await ready();}
if((await state()).score!==180){await page.locator('#restart').click();for(const [id,value]of [['angle',aim.angle],['strength',aim.power]])await page.locator('#'+id).evaluate((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));},value);await page.locator('#launch').click();await ready();}
const milestones=[{seconds:0,score:0},{score:(await state()).score}];
for(const column of [1,3,3,4,0,2,2]){aim=angleFor((await state()).board,column);for(const[id,value]of[['angle',aim.angle],['strength',aim.power]])await page.locator('#'+id).evaluate((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));},value);await page.mouse.move(arena.x+arena.width*.7,arena.y+arena.height*.6,{steps:8});await page.waitForTimeout(250);await page.locator('#launch').click();await ready();milestones.push({score:(await state()).score});await page.waitForTimeout(350);}
await page.waitForTimeout(1200);await page.locator('#play-again').click();
// Some additional free pulls provide real rebounds without repeating a win montage.
for(const [dx,dy]of[[-30,40],[-47,23],[-20,65]]){launcher=await page.locator('#launcher').boundingBox();const ax=launcher.x+launcher.width/2,ay=launcher.y+launcher.height/2;await page.mouse.move(ax,ay);await page.mouse.down();await page.mouse.move(ax+dx,ay+dy,{steps:16});await page.waitForTimeout(450);await page.mouse.up();await ready();await page.waitForTimeout(400);}
await page.waitForTimeout(1000);await page.screenshot({path:`${directory}/gameplay-still.png`});
const video=page.video();await context.close();await video.saveAs(`${directory}/gameplay.webm`);await browser.close();await writeFile(`${directory}/recording-report.json`,JSON.stringify({errors,arena,milestones,source:'Actual local DOTFALL version 3 gameplay; same build deployed to ChatGPT Sites.',firstShotAim:aim},null,2));console.log({result:'recorded',errors,arena,milestones});
