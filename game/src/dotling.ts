import type {Color} from './engine.js';
export const NAMES: Record<Color,string>={R:'Pip',B:'Bloop',G:'Sprig',Y:'Sunny'};
export const HUES: Record<Color,string>={R:'#f27f96',B:'#89a8ed',G:'#8dcaa6',Y:'#f0cc6e'};
// Things the cast can wear and colors for the cabinet, unlocked by lifetime stars.
export interface Reward {id:string;name:string;stars:number;accountOnly?:boolean}
export const HATS:readonly Reward[]=[{id:'none',name:'No hat',stars:0},{id:'party',name:'Party hat',stars:3},{id:'top',name:'Top hat',stars:8},{id:'crown',name:'Crown',stars:14},{id:'halo',name:'Starlight halo',stars:0,accountOnly:true}];
export const CABINETS:readonly Reward[]=[{id:'lavender',name:'Lavender',stars:0},{id:'mint',name:'Mint',stars:5},{id:'sunset',name:'Sunset',stars:11},{id:'midnight',name:'Midnight',stars:0,accountOnly:true}];
const HAT_ART:Record<string,string>={
 halo:'<ellipse cx="50" cy="13" rx="22" ry="7" fill="none" stroke="#ffd76b" stroke-width="4"/><path d="m75 4 2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" fill="#ffeaa4"/>',
 party:'<path d="M50 5 37 28h26Z" fill="#f29bb0" stroke="#c96b86" stroke-width="2" stroke-linejoin="round"/><circle cx="50" cy="7" r="3.5" fill="#fff3c4"/>',
 top:'<rect x="38" y="7" width="24" height="17" rx="2" fill="#4a4259"/><rect x="31" y="22" width="38" height="5" rx="2.5" fill="#4a4259"/><rect x="38" y="17" width="24" height="4" fill="#e8a179"/>',
 crown:'<path d="M34 28V11l8 8 8-11 8 11 8-8v17Z" fill="#f3cf6b" stroke="#c99a35" stroke-width="2" stroke-linejoin="round"/>'
};
let worn='none';
export function wearHat(id:string){worn=HAT_ART[id]?id:'none';}
export function dotling(color:Color,look=0,happy=false):string{
 const index={R:0,B:1,G:2,Y:3}[color],x=(index%2)*100,y=Math.floor(index/2)*100;
 return `<svg class="plush-dot ${happy?'pleased':''}" viewBox="3 3 94 94" role="img" aria-label="${NAMES[color]}" xmlns="http://www.w3.org/2000/svg" style="--look:${look}"><image href="./dotfall-plush-atlas.png" x="${-x}" y="${-y}" width="200" height="200"/>${HAT_ART[worn]??''}</svg>`;
}
