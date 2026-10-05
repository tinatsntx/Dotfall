import {chromium} from 'playwright';
import {existsSync} from 'node:fs';
import {simulateShot,BUMPERS,LANE} from '../dist/physics.js';
import {ringPass} from '../dist/gameplay.js';
export const launchBrowser=()=>chromium.launch({...(process.env.DOTFALL_BROWSER?{executablePath:process.env.DOTFALL_BROWSER}:process.platform==='win32'&&existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')?{channel:'chrome'}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
export async function setup(browser,options={},errors=[]){const {gameRoom='rebound',...browserOptions}=options,context=await browser.newContext(browserOptions),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(room=>{window.tools=new Map();Object.defineProperty(document,'modelContext',{value:{registerTool(tool){window.tools.set(tool.name,tool);}}});if(room==='rebound'){localStorage.setItem('dotfall.rooms.v1',JSON.stringify({stars:{drop:1,bank:1},best:{}}));document.addEventListener('DOMContentLoaded',()=>document.querySelector('#room-rebound').click());}const Native=window.AudioContext;window.audioCount=0;window.mediaSourceCount=0;if(Native)window.AudioContext=class extends Native{constructor(...args){super(...args);window.audioCount++;const create=this.createMediaElementSource.bind(this);this.createMediaElementSource=(...a)=>{window.mediaSourceCount++;return create(...a);};}};},gameRoom);await page.goto('http://127.0.0.1:4173/');return{page,context};}
export const state=p=>p.evaluate(()=>window.tools.get('read_dotfall_round').execute({}));
export const ready=p=>p.waitForFunction(()=>['ready','end'].includes(window.tools.get('read_dotfall_round').execute({}).phase),{},{timeout:12000});
// Original Rebound Room browser fixtures use clean, bumper-free pulls to retain
// their exact pre-bonus scores. Bumper scoring has its own physical/browser coverage.
export function powerFor(board,column,bumpers=BUMPERS,ring=null){for(let power=0;power<=100;power++){const shot=simulateShot(board,{power},bumpers);if(shot.column===column&&!shot.collisions.some(c=>c.target==='bumper')&&!ringPass(shot,ring))return{power};}throw new Error(`Unreachable column ${column+1}`);}
// A clean pull for the round on the page: no bumper and not through the lit ring.
export async function cleanPower(page,column){const s=await state(page);return powerFor(s.board,column,BUMPERS,s.ring);}
// The plunger is the only launcher. A tap on it without a pull starts the session.
export const begin=page=>page.locator('#launcher').click({position:{x:12,y:12}});
// Keyboard pull: Down/Up move the plunger five percent, Right/Left one, and hold it there.
export async function setAim(page,aim){await page.locator('#board').focus();let now=(await state(page)).aim.power;while(now!==aim.power){const gap=aim.power-now,key=gap>=5?'ArrowDown':gap<=-5?'ArrowUp':gap>0?'ArrowRight':'ArrowLeft';await page.keyboard.press(key);now+={ArrowDown:5,ArrowUp:-5,ArrowRight:1,ArrowLeft:-1}[key];}}
export const fire=page=>page.keyboard.press('Enter');
// A real mouse pull to an exact power: the plunger follows the pointer one to one.
export async function pull(page,power){const box=await page.locator('#launcher').boundingBox(),cell=(await page.locator('#board').boundingBox()).width/7,x=box.x+box.width/2,y=box.y+cell*.6;let dy=cell*.25+cell*LANE.travel*power/100+.05;await page.mouse.move(x,y);await page.mouse.down();for(let i=0;i<8;i++){await page.mouse.move(x,y+dy);const got=(await state(page)).aim.power;if(got===power)break;dy+=(power-got)*cell*LANE.travel/100;}const got=(await state(page)).aim.power;await page.mouse.up();return got;}
export async function uiShot(page,column){await setAim(page,await cleanPower(page,column-1));await fire(page);await ready(page);return state(page);}
