// Пересборка: npx vite-node scripts/export-heroes.ts (Node 22+).
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { archmage } from '../src/render/three/archmage';
import { champion } from '../src/render/three/champions';
import { materialLayers } from '../src/render/three/materials';
import type { Skin } from '../src/render/three/skeleton';
import type { HeroId } from '../src/core/campaign';

const side = 64;
const layers = materialLayers(side);

// Внешние редакторы читают единый PNG, в игре UV возвращаются в слои массива WebGL.
function atlas() {
  const width = side*4, height = side*2;
  const rows = Buffer.alloc(height*(1+3*width));
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    const layer = Math.floor(y/side)*4+Math.floor(x/side);
    const p = 4*((layer*side+y%side)*side+x%side);
    rows.set(layers.subarray(p,p+3), y*(1+3*width)+1+3*x);
  }
  function chunk(name:string, data:Buffer) {
    const result = Buffer.alloc(12+data.length);
    result.writeUInt32BE(data.length);
    result.write(name,4);
    result.set(data,8);
    result.writeUInt32BE(crc32(result.subarray(4,-4)),8+data.length);
    return result;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height,4);
  header.set([8,2],8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}

function rotation(angles:Float32Array, i:number) {
  const x=angles[i*3]!/2, y=angles[i*3+1]!/2, z=angles[i*3+2]!/2;
  const sx=Math.sin(x), sy=Math.sin(y), sz=Math.sin(z);
  const cx=Math.cos(x), cy=Math.cos(y), cz=Math.cos(z);
  return [sx*cy*cz-cx*sy*sz, cx*sy*cz+sx*cy*sz, cx*cy*sz-sx*sy*cz, cx*cy*cz+sx*sy*sz];
}

// Соседние полосы нередко дублируют общую кромку. Сохраняем разрывы UV и нормалей.
function compact({vertices,indices}:Skin) {
  const seen=new Map<string,number>(), packed:number[]=[];
  const remap=new Uint16Array(vertices.length/14);
  for(let i=0;i<vertices.length;i+=14) {
    const row=vertices.subarray(i,i+14);
    const key=row.join(',');
    if(!seen.has(key)) {
      seen.set(key,packed.length/14);
      packed.push(...row);
    }
    remap[i/14]=seen.get(key)!;
  }
  return {v:new Float32Array(packed),indices:indices.map(i=>remap[i]!)};
}

function encode(id:HeroId, model:Skin) {
  const {v,indices}=compact(model);
  const {bones,pose}=model;
  const chunks:Buffer[]=[];
  const bufferViews:object[]=[], accessors:object[]=[];
  let length=0;
  function view(bytes:Uint8Array, target?:number) {
    const byteOffset=length, byteLength=bytes.byteLength;
    const padding=(-byteLength)&3;
    chunks.push(Buffer.from(bytes),Buffer.alloc(padding));
    length+=byteLength+padding;
    return bufferViews.push({buffer:0,byteOffset,byteLength,target})-1;
  }
  function accessor(data:Float32Array|Uint16Array|Uint8Array, type:'SCALAR'|'VEC2'|'VEC3'|'VEC4'|'MAT4',
    target?:number, extra={}) {
    const componentType=data instanceof Float32Array?5126:data instanceof Uint16Array?5123:5121;
    const count=data.length/({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type]);
    const bufferView=view(new Uint8Array(data.buffer,data.byteOffset,data.byteLength),target);
    return accessors.push({bufferView,componentType,type,count,...extra})-1;
  }

  const count=v.length/14;
  const positions=new Float32Array(count*3), normals=new Float32Array(count*3);
  const uv=new Float32Array(count*2), colors=new Uint16Array(count*4);
  const joints=new Uint8Array(count*4), weights=new Uint16Array(count*4), finish=new Uint16Array(count*2);
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<count;i++) {
    const p=i*14, layer=v[p+8]!, rgb=v[p+9]!;
    for(let k=0;k<3;k++) {
      const x=v[p+k]!;
      min[k]=Math.min(min[k]!,x);
      max[k]=Math.max(max[k]!,x);
      positions[i*3+k]=x;
      normals[i*3+k]=v[p+3+k]!;
      const c=((rgb>>(16-8*k))&255)/255;
      colors[i*4+k]=Math.round(65535*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4));
    }
    colors[i*4+3]=65535;
    uv[i*2]=(layer%4+v[p+6]!)/4;
    uv[i*2+1]=(Math.floor(layer/4)+v[p+7]!)/2;
    finish[i*2]=layer;
    finish[i*2+1]=Math.round(65535*v[p+10]!);
    const w=Math.round(v[p+13]!*65535);
    joints[i*4]=w===65535?0:v[p+11]!;
    joints[i*4+1]=w===0?0:v[p+12]!;
    weights[i*4]=65535-w;
    weights[i*4+1]=w;
  }
  const attributes={
    POSITION:accessor(positions,'VEC3',34962,{min,max}),
    NORMAL:accessor(normals,'VEC3',34962),
    TEXCOORD_0:accessor(uv,'VEC2',34962),
    COLOR_0:accessor(colors,'VEC4',34962,{normalized:true}),
    JOINTS_0:accessor(joints,'VEC4',34962),
    WEIGHTS_0:accessor(weights,'VEC4',34962,{normalized:true}),
    _FINISH:accessor(finish,'VEC2',34962),
  };
  const primitive={attributes,indices:accessor(indices,'SCALAR',34963),material:0};
  const nodes=bones.map(({parent,x,y,z},i)=>{
    const p=bones[parent];
    const children=bones.flatMap((b,j)=>b.parent===i?[j]:[]);
    return {name:'Joint '+i,translation:[x-(p?.x??0),y-(p?.y??0),z-(p?.z??0)],
      children:children.length?children:undefined};
  });
  const bind=bones.flatMap(({x,y,z})=>[1,0,0,0, 0,1,0,0, 0,0,1,0, -x,-y,-z,1]);
  const skin={joints:bones.map((_,i)=>i),skeleton:0,inverseBindMatrices:accessor(new Float32Array(bind),'MAT4')};

  function clip(name:string, seconds:number, steps:number, sample:(t:number)=>Float32Array) {
    const times=Float32Array.from({length:steps+1},(_,i)=>seconds*i/steps);
    const frames=Array.from(times,(_,i)=>sample(i/steps));
    const input=accessor(times,'SCALAR',undefined,{min:[0],max:[times[steps]]});
    const samplers=bones.map((_,i)=>({
      input,output:accessor(new Float32Array(frames.flatMap(a=>rotation(a,i))),'VEC4'),
    }));
    const channels=bones.map((_,node)=>({sampler:node,target:{node,path:'rotation'}}));
    // Для аддитивного смешивания в движке сохраняем исходные углы без потери оборотов.
    const angles=new Float32Array(frames.length*bones.length*3);
    frames.forEach((frame,i)=>angles.set(frame,i*frame.length));
    return {name,samplers,channels,extras:{angles:accessor(angles,'VEC3')}};
  }
  const spin=id==='seer'?2:id==='knight'?1.3:0;
  const duration=spin?Math.PI*2*Math.round(spin*5/(2*Math.PI))/spin:4.8;
  const animations=[
    clip('Idle',duration,80,t=>{
      const a=pose(t*duration,0,0,0);
      // Сшиваем конец дыхания с началом, сохраняя непрерывное вращение кристалла.
      if(t>.8) {
        const b=pose((t-1)*duration,0,0,0);
        const u=(t-.8)*5;
        for(let i=0;i<a.length;i++) if(!spin||i!==a.length-2)
          a[i]=a[i]!+(b[i]!-a[i]!)*u*u*(3-2*u);
      }
      return a;
    }),
    clip('Run',.5,32,t=>pose(0,t*2*Math.PI,1,0)),
    clip('Cast',.48,8,t=>pose(0,0,0,Math.sin(t*Math.PI))),
  ];
  const image=view(atlas());
  const doc={
    asset:{version:'2.0',generator:'Night Meadow'},extras:{id,tier:0},scene:0,
    scenes:[{nodes:[0,bones.length]}],nodes:[...nodes,{name:id,mesh:0,skin:0}],
    meshes:[{primitives:[primitive]}],skins:[skin],animations,
    images:[{bufferView:image,mimeType:'image/png'}],textures:[{source:0}],
    materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.65}}],
    accessors,bufferViews,buffers:[{byteLength:length}],
  };
  const json=JSON.stringify(doc);
  const padded=Buffer.from(json+' '.repeat((-json.length)&3));
  const words=(...values:number[])=>Buffer.from(new Uint32Array(values).buffer);
  return Buffer.concat([words(0x46546c67,2,28+padded.length+length,padded.length,0x4e4f534a),
    padded,words(length,0x004e4942),...chunks]);
}

for(const id of ['mage','warden','seer','knight'] as const) {
  const glb=encode(id,id==='mage'?archmage(0):champion(id,0));
  writeFileSync('src/render/three/heroes/'+id+'.glb',glb);
  console.log(id,glb.length);
}
