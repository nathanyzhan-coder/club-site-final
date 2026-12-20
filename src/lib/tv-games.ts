import { createLab } from './tv-lab';

import { createDungeon } from './tv-dungeon';
import { createDrive } from './tv-drive';

export const games = {
  1: {name:'Crazy Drive', tip:'Last car standing wins. Turbo through traffic and rivals. Three coins restore a life.'},
  2: {name:'Lab Bros', tip:'Up jumps. For Double Jump, press again in midair. Stand on all pads together, collect both keys and meet at EXIT.'},
  4: {name:'Dungeon Escape', tip:'Gold square = treasury. Beware mimics! Red potions heal 2 HP. Clear all monsters and bring the key to EXIT. Controller X attacks, A uses your ability.'}
};
export type Mode = keyof typeof games;

export const choices = {
  1: [],
  2: ['Double Jump','High Jump','Super Speed','Energy Shield'],
  4: ['Knight','Wizard','Archer','Healer']
};
export function picker(mode:Mode,seat:number,value:number,change:(index:number)=>void) {
  const select=document.createElement('select');
  select.setAttribute('aria-label','P'+seat+(mode===2?' power':' hero'));
  choices[mode].forEach((name,i)=>select.add(new Option('P'+seat+' \u00b7 '+name,String(i))));
  select.value=String(value);
  select.onchange=()=>change(Number(select.value));
  return select;
}

export function createGame(host:HTMLElement,mode:Mode,count=4,seat=0,picks:number[]=[])  {
  if(mode===1)return createDrive(host,count);
  if(mode===2)return createLab(host,count,picks);
  return createDungeon(host,count,seat,picks);
}
