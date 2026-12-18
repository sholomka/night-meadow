import { rigRegions } from './sovereign-rig';
import type { Skin } from './skeleton';
import { sovereign } from './sovereign';

export interface Avatar {
  data:Int16Array;
  regions:Uint8Array;
  faces:Uint16Array;
  texture:HTMLImageElement;
}

let avatar:Avatar|undefined;
let pending:Promise<void>|undefined;
const tiers=new Map<number,Skin>();

export function loadAvatar() {
  return pending ??= (async()=>{
    const texture=new Image();
    texture.src=new URL('./sovereign-v6.jpg',import.meta.url).href;
    const [response]=await Promise.all([
      fetch(new URL('./sovereign-v6.bin',import.meta.url)), texture.decode(),
    ]);
    if(!response.ok) throw Error('Avatar unavailable');
    const buffer=await response.arrayBuffer();
    const [count,length]=new Uint32Array(buffer,0,2);
    if(count!==54204 || length!==261264 || buffer.byteLength!==8+count*28+length*2)
      throw Error('Invalid avatar');
    const faces=new Uint16Array(buffer,8+count*28);
    if(faces.some(i=>i>=count)) throw Error('Invalid avatar index');
    const data=new Int16Array(buffer,8,count*14);
    avatar={data,regions:rigRegions(data,faces),faces,texture};
  })().catch(()=>{ /* При сбое сети оставляем встроенную модель. */ });
}

export function avatarSkin(tier:number) {
  if(!avatar) { void loadAvatar(); return; }
  let skin=tiers.get(tier);
  if(!skin) { skin=sovereign(tier,avatar); tiers.set(tier,skin); }
  return skin;
}
