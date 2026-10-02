import type {Color} from './engine.js';
export const NAMES: Record<Color,string>={R:'Pip',B:'Bloop',G:'Sprig',Y:'Sunny'};
export const HUES: Record<Color,string>={R:'#f27f96',B:'#89a8ed',G:'#8dcaa6',Y:'#f0cc6e'};
export function dotling(color:Color,look=0,happy=false):string{
 const index={R:0,B:1,G:2,Y:3}[color],x=(index%2)*100,y=Math.floor(index/2)*100;
 return `<svg class="plush-dot ${happy?'pleased':''}" viewBox="3 3 94 94" role="img" aria-label="${NAMES[color]}" xmlns="http://www.w3.org/2000/svg" style="--look:${look}"><image href="./dotfall-plush-atlas.png" x="${-x}" y="${-y}" width="200" height="200"/></svg>`;
}
