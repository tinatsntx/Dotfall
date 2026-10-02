export const NAMES = { R: 'Pip', B: 'Bloop', G: 'Sprig', Y: 'Sunny' };
export const HUES = { R: '#f27f96', B: '#89a8ed', G: '#8dcaa6', Y: '#f0cc6e' };
export function dotling(color, look = 0, happy = false) {
    const index = { R: 0, B: 1, G: 2, Y: 3 }[color], x = (index % 2) * 100, y = Math.floor(index / 2) * 100;
    return `<svg class="plush-dot ${happy ? 'pleased' : ''}" viewBox="3 3 94 94" role="img" aria-label="${NAMES[color]}" xmlns="http://www.w3.org/2000/svg" style="--look:${look}"><image href="./dotfall-plush-atlas.png" x="${-x}" y="${-y}" width="200" height="200"/></svg>`;
}
