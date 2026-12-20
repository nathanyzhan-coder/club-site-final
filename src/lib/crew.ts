export const suits = [
  ['Amber', '#d78238', '#f6b967', '#b86b33'],
  ['Mint', '#25b59c', '#7cead1', '#167669'],
  ['Sky', '#408cdc', '#84d6ff', '#3157a6'],
  ['Lilac', '#9364da', '#ceacff', '#6042a2'],
  ['Rose', '#db527a', '#ff9cac', '#a02e58'],
  ['Frost', '#c0d0dc', '#f6fcff', '#8094af'],
];
export const cosmetics = ['None', 'Crown', 'Cat ears', 'Antenna'];
export type Look = { suit: number; cosmetic: number };
export function validLook(value: unknown): value is Look {
  if (!value || typeof value !== 'object') return false;
  const { suit, cosmetic } = value as Look;
  return Number.isInteger(suit) && suit >= 0 && suit < suits.length &&
    Number.isInteger(cosmetic) && cosmetic >= 0 && cosmetic < cosmetics.length;
}

const hats = [
  [],
  ['...y...yy...y...', '...yy.yyyy.yy...', '...yyyyrRyyyy...', '....yyyyyyyy....'],
  ['..k..........k..', '..ks........sk..', '..krsk....ksrk..', '..krrsikkisrrk..'],
  ['...........cc...', '...........cc...', '..........ww....', '.........ww.....'],
];
const body = [
  '....iiiiiiii....',
  '...iwwiiiiiii...',
  '..iiiiiiiiiiii..',
  '..ikkkkkkkkkki..',
  '.skvccvvvvvvvks.',
  '.skvcvvvvvvvvks.',
  '.skvvvvvvvvvvks.',
  '..ikkkkkkkkkki..',
  '...issssssssi...',
  '....kkkkkkkk....',
  '.iiissssssssiii.',
  'iissskkkkkksssii',
  'sssskcccccksssss',
  'wwrskvvvvvkssrww',
  'mmkskwykkwksrkmm',
  'ssrssssssssssrss',
  'gmgkkkkyykkkkgcg',
  'gGgrrrrrrrrrrgGg',
  'gggrrrrkkrrrrggg',
  '...rrrr..rrrr...',
  '...isss..sssi...',
  '...rrrr..rrrr...',
  '..kkkkk..kkkkk..',
  '..vvvvv..vvvvv..',
];
type Run = { color: string; start: number; length: number };
const cache = new Map<number, Run[][]>();
// Group vertical pixels for the ship renderer, which draws one screen column at a time.
export function crewSprite({ suit, cosmetic }: Look) {
  const key = suit * cosmetics.length + cosmetic;
  const cached = cache.get(key);
  if (cached) return cached;
  const [, s, i, r] = suits[suit];
  const palette: Record<string, string> = {
    s, i, r, g: '#3f4c5c', G: '#576673', m: '#869eac', k: '#162235', v: '#345478', c: '#8bf6ff', w: '#fff5de', y: '#ffcf42', R: '#fb5167',
  };
  const rows = [...(cosmetic ? hats[cosmetic] : Array(4).fill('')), ...body];
  const columns = Array.from({ length: 16 }, (_, x) => {
    const runs: Run[] = [];
    rows.forEach((row, y) => {
      const color = palette[row[x]];
      if (!color) return;
      const last = runs.at(-1);
      if (last && last.color === color && last.start + last.length === y) last.length++;
      else runs.push({ color, start: y, length: 1 });
    });
    return runs;
  });
  cache.set(key, columns);
  return columns;
}
