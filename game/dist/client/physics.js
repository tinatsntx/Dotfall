import { HEIGHT } from './engine.js';
export const ORIGIN = { x: .65, y: -1.1 };
export const BUMPERS = [{ x: 3.2, y: -.6, r: .34 }, { x: 5.35, y: -1.45, r: .32 }];
export function velocity(aim) { const speed = 2.2 + Math.max(0, Math.min(100, aim.power)) * .047, radians = aim.angle * Math.PI / 180; return { x: Math.cos(radians) * speed, y: -Math.sin(radians) * speed }; }
export function simulateShot(board, aim, bumpers = BUMPERS) {
    const v = velocity(aim), dt = 1 / 120, gravity = 6.8;
    let x = ORIGIN.x, y = ORIGIN.y, vx = v.x, vy = v.y;
    const path = [{ x, y, t: 0 }], collisions = [];
    let bounced = false, rebounds = 0;
    for (let step = 1; step <= 720; step++) {
        x += vx * dt;
        y += vy * dt + gravity * dt * dt * .5;
        vy += gravity * dt;
        if (y < -3.4) {
            y = -3.4;
            vy = Math.abs(vy) * .78;
            rebounds++;
            collisions.push({ x, y, t: step * dt, target: 'ceiling' });
        }
        if (y >= -2.8 && y < HEIGHT) {
            if (x < .24 && vx < 0) {
                x = .24;
                vx = Math.abs(vx) * .85;
                rebounds++;
                collisions.push({ x, y, t: step * dt, target: 'rail' });
            }
            else if (x > 6.76 && vx > 0) {
                x = 6.76;
                vx = -Math.abs(vx) * .85;
                rebounds++;
                collisions.push({ x, y, t: step * dt, target: 'rail' });
            }
        }
        for (const [bumper, b] of bumpers.entries()) {
            const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy), r = b.r + .36;
            if (d < r && d > .001) {
                const nx = dx / d, ny = dy / d, into = vx * nx + vy * ny;
                if (into < 0) {
                    vx -= 1.78 * into * nx;
                    vy -= 1.78 * into * ny;
                    x = b.x + nx * (r + .001);
                    y = b.y + ny * (r + .001);
                    rebounds++;
                    collisions.push({ x, y, t: step * dt, target: 'bumper', bumper });
                }
            }
        }
        const p = { x, y, t: step * dt };
        path.push(p);
        if (vy > 0 && x >= -.2 && x <= 7.2) {
            for (let c = 0; c < 7; c++) {
                if (!board[c].length)
                    continue;
                const cx = c + .5, cy = HEIGHT - board[c].length + .5;
                if (Math.hypot(x - cx, y - cy) <= .83 && y < cy + .2) {
                    if (board[c].length >= HEIGHT)
                        return { column: null, path, reason: 'full', impact: p, rebounds, collisions };
                    if (!bounced) {
                        bounced = true;
                        vx *= .4;
                        vy = -Math.abs(vy) * .12;
                        y = cy - .85;
                        break;
                    }
                    return { column: c, path, reason: 'landed', impact: p, rebounds, collisions };
                }
            }
            if (y >= HEIGHT - .42) {
                const c = Math.floor(x);
                if (c >= 0 && c < 7 && board[c].length < HEIGHT)
                    return { column: c, path, reason: 'landed', impact: p, rebounds, collisions };
            }
        }
        if (y > HEIGHT + 1.3 || x < -5 || x > 12)
            return { column: null, path, reason: 'missed', impact: p, rebounds, collisions };
    }
    return { column: null, path, reason: 'missed', impact: path[path.length - 1], rebounds, collisions };
}
export function pullAim(dx, dy, boardWidth) {
    const distance = Math.hypot(dx, dy);
    return { angle: Math.atan2(dy, -dx) * 180 / Math.PI, power: Math.min(100, distance / (boardWidth * .22) * 100) };
}
