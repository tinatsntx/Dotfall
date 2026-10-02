export const COLORS = ['R', 'B', 'G', 'Y'] as const;
export type Color = typeof COLORS[number];
export type Board = Color[][]; // Columns, bottom to top.
export const INITIAL_ROWS = ['.......','.......','.......','.BBB...','.RRRBGY','GYBGYBG','YBGYBGY','BGYBGYG'];
export const QUEUE = 'RYGBGYRBRYGGBYBR';
export const RESERVES = ['YRYGBY','YYBGRY','GRGYYG','RGYRBY','BBRYGR','RYRBBR','GGYBRR'];
export const WIDTH = 7, HEIGHT = 8, GOAL = 6, SHOTS = 16;
export type Totals = Record<Color, number>;
export type Outcome = 'playing' | 'won' | 'lost';
export interface Round { board: Board; cursors: number[]; shots: number; score: number; collected: Totals; outcome: Outcome }
export interface Cell { column: number; row: number }
export interface Frame { kind: 'placed' | 'clear' | 'gravity' | 'refill'; board: Board; cells: Cell[]; wave: number; score: number; collected: Totals }
export interface Turn { state: Round; frames: Frame[]; column: number; color: Color }
export const cloneBoard = (board: Board): Board => board.map(c => [...c]);
export function fromRows(rows: string[]): Board {
  return Array.from({length: WIDTH}, (_, c) => rows.slice().reverse().flatMap(row => row[c] === '.' ? [] : [row[c] as Color]));
}
export function toRows(board: Board): string[] {
  return Array.from({length: HEIGHT}, (_, y) => Array.from({length: WIDTH}, (_, c) => board[c][HEIGHT - 1 - y] ?? '.').join(''));
}
export function newRound(): Round {
  return { board: fromRows(INITIAL_ROWS), cursors: Array(WIDTH).fill(0), shots: 0, score: 0, collected: {R:0,B:0,G:0,Y:0}, outcome:'playing' };
}
export function findMatches(board: Board): Cell[] {
  const found = new Map<string, Cell>();
  for(let c=0;c<WIDTH;c++) for(let r=0;r<board[c].length;r++) {
    const color = board[c][r];
    for(const [dc, dr] of [[1,0],[0,1],[1,1],[1,-1]]) {
      if(board[c-dc]?.[r-dr] === color) continue;
      const line: Cell[] = [];
      for(let x=c,y=r;x>=0 && x<WIDTH && y>=0 && y<HEIGHT && board[x]?.[y]===color;x+=dc,y+=dr) line.push({column:x,row:y});
      if(line.length>=4) for(const cell of line) found.set(`${cell.column}:${cell.row}`,cell);
    }
  }
  return [...found.values()];
}
export function removeAndFall(board: Board, cells: Cell[]): Board {
  const removal = new Set(cells.map(cell => `${cell.column}:${cell.row}`));
  return board.map((column,c) => column.filter((_,r)=>!removal.has(`${c}:${r}`)));
}
export function refill(board: Board, cursors: number[]): Cell[] {
  const added: Cell[] = [];
  for(let c=0;c<WIDTH;c++) while(board[c].length<4 && cursors[c]<RESERVES[c].length) {
    added.push({column:c,row:board[c].length});
    board[c].push(RESERVES[c][cursors[c]++] as Color);
  }
  return added;
}
export function outcome(state: Round): Outcome {
  if(COLORS.every(c=>state.collected[c]>=GOAL)) return 'won';
  return state.shots>=SHOTS || state.board.every(c=>c.length>=HEIGHT) ? 'lost' : 'playing';
}
export function takeShot(original: Round, column: number): Turn | null {
  if(original.outcome!=='playing' || original.shots>=SHOTS || !Number.isInteger(column) || column<0 || column>=WIDTH || original.board[column].length>=HEIGHT) return null;
  const state: Round = {...original, board:cloneBoard(original.board), cursors:[...original.cursors], collected:{...original.collected}};
  const color=QUEUE[state.shots++] as Color;
  const frames: Frame[]=[];
  let wave=0;
  const frame=(kind: Frame['kind'],cells:Cell[]=[])=>frames.push({kind,board:cloneBoard(state.board),cells:cells.map(c=>({...c})),wave,score:state.score,collected:{...state.collected}});
  state.board[column].push(color);
  frame('placed',[{column,row:state.board[column].length-1}]);
  while(true) {
    const matches=findMatches(state.board);
    if(matches.length) {
      wave++;
      for(const {column:c,row:r} of matches) state.collected[state.board[c][r]]++;
      state.score+=matches.length*10*wave;
      frame('clear',matches);
      state.board=removeAndFall(state.board,matches);
      frame('gravity');
      continue;
    }
    const added=refill(state.board,state.cursors);
    if(added.length) frame('refill',added);
    if(!findMatches(state.board).length) break;
  }
  state.outcome=outcome(state);
  return {state,frames,column,color};
}

// A fired physical shot can miss: it spends its queued piece without a refill.
export function missShot(original:Round):Round|null {
 if(original.outcome!=='playing'||original.shots>=SHOTS)return null;
 const state:Round={...original,board:cloneBoard(original.board),cursors:[...original.cursors],collected:{...original.collected},shots:original.shots+1};
 state.outcome=outcome(state);return state;
}
