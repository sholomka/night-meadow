import { avatarSkin } from './sovereign-v6';
import type { HeroId } from '../../core/campaign';
import type { Bone, Skin } from './skeleton';

const heroes = new Map<HeroId,Skin>();
let loading:Promise<void>|undefined;

export function glbHero(id:HeroId,tier:number):Skin|undefined {
  if(id==='sovereign') return avatarSkin(tier);
  return tier===0 ? heroes.get(id) : undefined;
}

export function preloadHeroes():Promise<void> {
  const ids = ['mage','warden','seer','knight'] as const;
  return loading ??= Promise.all(ids.map(async id=>{
    try {
      const response=await fetch(new URL(`./heroes/${id}.glb`,import.meta.url));
      if(response.ok) heroes.set(id,decode(await response.arrayBuffer(),id));
    } catch {
      // При недоступном или повреждённом файле остаётся процедурная модель.
    }
  })).then(()=>undefined);
}

interface HeroFile {
  extras:{id:HeroId;tier:number};
  meshes:{primitives:{attributes:Record<string,number>;indices:number}[]}[];
  skins:{joints:number[];inverseBindMatrices:number}[];
  nodes:{children?:number[]}[];
  accessors:{bufferView:number;componentType:number;type:string;count:number}[];
  bufferViews:{byteOffset:number;byteLength:number}[];
  animations:{name:string;samplers:{input:number}[];extras:{angles:number}}[];
}

function check(ok:boolean):asserts ok {
  if(!ok) throw new Error('Invalid hero GLB');
}

// Узкий профиль scripts/export-heroes.ts: один примитив, плотные массивы без смещений внутри view.
function decode(data:ArrayBuffer,id:HeroId):Skin {
  const header=new DataView(data);
  const word=(i:number)=>header.getUint32(i,true);
  check(word(0)===0x46546c67 && word(4)===2 && word(8)===data.byteLength && word(16)===0x4e4f534a);
  const start=28+word(12);
  check(word(start-4)===0x004e4942 && start+word(start-8)===data.byteLength);
  const doc:HeroFile=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,word(12))));
  check(doc.extras.id===id && doc.extras.tier===0);

  function read<T extends Float32Array|Uint8Array|Uint16Array>(
    index:number, ArrayType:new (data:ArrayBuffer,start:number,length:number)=>T,
    type:'SCALAR'|'VEC2'|'VEC3'|'VEC4'|'MAT4', count?:number,
  ) {
    const a=doc.accessors[index]!;
    const view=doc.bufferViews[a.bufferView]!;
    const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
    check(a.type===type && a.count>0 && (count===undefined||a.count===count));
    const values=new ArrayType(data,start+view.byteOffset,width*a.count);
    check(view.byteOffset>=0 && view.byteLength===values.byteLength &&
      a.componentType=== (values instanceof Float32Array?5126:values instanceof Uint16Array?5123:5121));
    return values;
  }

  const skin=doc.skins[0]!, n=skin.joints.length;
  check(n>0 && n<=30 && skin.joints.every((j,i)=>j===i));
  const bind=read(skin.inverseBindMatrices,Float32Array,'MAT4',n);
  const bones:Bone[]=skin.joints.map(i=>{
    const parent=doc.nodes.findIndex(node=>node.children?.includes(i));
    check(parent<i && (i===0||parent>=0));
    return {parent,x:-bind[i*16+12]!,y:-bind[i*16+13]!,z:-bind[i*16+14]!};
  });

  const primitive=doc.meshes[0]!.primitives[0]!, a=primitive.attributes;
  const pos=read(a.POSITION!,Float32Array,'VEC3'), count=pos.length/3;
  const normal=read(a.NORMAL!,Float32Array,'VEC3',count);
  const uv=read(a.TEXCOORD_0!,Float32Array,'VEC2',count);
  const color=read(a.COLOR_0!,Uint16Array,'VEC4',count);
  const finish=read(a._FINISH!,Uint16Array,'VEC2',count);
  const joints=read(a.JOINTS_0!,Uint8Array,'VEC4',count);
  const weights=read(a.WEIGHTS_0!,Uint16Array,'VEC4',count);
  const indices=read(primitive.indices,Uint16Array,'SCALAR').slice();
  check(indices.length%3===0 && indices.every(i=>i<count));
  const vertices=new Float32Array(count*14);
  for(let i=0;i<count;i++) {
    const p=i*14, j=i*4, layer=finish[i*2]!;
    check(layer<8 && joints[j]!<n && joints[j+1]!<n && weights[j]! + weights[j+1]! === 65535);
    for(let k=0;k<3;k++) {
      vertices[p+k]=pos[i*3+k]!;
      vertices[p+3+k]=normal[i*3+k]!;
    }
    vertices[p+6]=uv[i*2]!*4-layer%4;
    vertices[p+7]=uv[i*2+1]!*2-Math.floor(layer/4);
    vertices[p+8]=layer;
    vertices[p+9]=srgb(color[j]!)*65536+srgb(color[j+1]!)*256+srgb(color[j+2]!);
    vertices[p+10]=finish[i*2+1]!/65535;
    vertices[p+11]=joints[j]!;
    vertices[p+12]=joints[j+1]!;
    vertices[p+13]=weights[j+1]!/65535;
  }

  // Копируем только нужные дорожки, освобождая бинарный контейнер вместе с PNG.
  const stride=n*3;
  function track(name:string) {
    const clip=doc.animations.find(c=>c.name===name)!;
    const times=read(clip.samplers[0]!.input,Float32Array,'SCALAR');
    const duration=times[times.length-1]!;
    check(times.length>1 && duration>0);
    return {frames:read(clip.extras.angles,Float32Array,'VEC3',times.length*n).slice(),
      steps:times.length-1,duration};
  }
  const idle=track('Idle'), run=track('Run'), cast=track('Cast');
  const action=cast.frames.subarray(stride*cast.steps/2,stride*(cast.steps/2+1));
  function sample(out:Float32Array, clip:typeof idle, phase:number, weight:number) {
    const t=(phase-Math.floor(phase))*clip.steps;
    const frame=Math.floor(t), f=t-frame;
    for(let i=0;i<stride;i++) {
      const k=frame*stride+i;
      const value=clip.frames[k]!*(1-f)+clip.frames[k+stride]!*f;
      out[i]=out[i]!+weight*(value-idle.frames[i]!);
    }
  }
  function pose(time:number,walk:number,speed:number,power:number) {
    const out=idle.frames.slice(0,stride);
    sample(out,idle,time/idle.duration,1);
    sample(out,run,walk/(2*Math.PI),speed);
    for(let i=0;i<stride;i++) out[i]=out[i]!+power*(action[i]!-idle.frames[i]!);
    return out;
  }
  return {vertices,indices,bones,pose};
}

function srgb(value:number) {
  const c=value/65535;
  return Math.round(255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055));
}
