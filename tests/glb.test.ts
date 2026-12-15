import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { archmage } from '../src/render/three/archmage';
import { champion } from '../src/render/three/champions';
import { glbHero, preloadHeroes } from '../src/render/three/glb';

const ids=['mage','warden','seer','knight'] as const;

function asset(url:URL) {
  const name=url.pathname.split('/').pop()!;
  return readFileSync('src/render/three/heroes/'+name);
}

afterEach(()=>vi.unstubAllGlobals());

describe('hero GLBs',()=>{
  it.each(ids)('embeds a PNG material and three playable rotation clips for %s',id=>{
    const data=readFileSync('src/render/three/heroes/'+id+'.glb');
    const end=20+data.readUInt32LE(12);
    const file=JSON.parse(data.toString('utf8',20,end));
    expect(file.asset.version).toBe('2.0');
    const material=file.materials[file.meshes[0].primitives[0].material];
    const texture=file.textures[material.pbrMetallicRoughness.baseColorTexture.index];
    const image=file.images[texture.source];
    expect(image.mimeType).toBe('image/png');
    const offset=end+8+file.bufferViews[image.bufferView].byteOffset;
    expect(data.toString('hex',offset,offset+8)).toBe('89504e470d0a1a0a');
    expect(file.animations).toHaveLength(3);
    for(const clip of file.animations) {
      expect(clip.channels).toHaveLength(file.skins[0].joints.length);
      let moving=false;
      for(const channel of clip.channels) {
        expect(channel.target.path).toBe('rotation');
        const {input,output}=clip.samplers[channel.sampler];
        const track=file.accessors[output];
        expect(track.type).toBe('VEC4');
        expect(track.count).toBe(file.accessors[input].count);
        const start=end+8+file.bufferViews[track.bufferView].byteOffset;
        const first=data.subarray(start,start+16);
        for(let i=0;i<track.count;i++) {
          const p=start+16*i;
          const norm=Math.hypot(...[0,4,8,12].map(k=>data.readFloatLE(p+k)));
          if(!(Math.abs(norm-1)<1e-6)) throw new Error('Invalid rotation');
          if(!first.equals(data.subarray(p,p+16))) moving=true;
        }
      }
      expect(moving).toBe(true);
    }
  });

  it('preloads each file once and leaves higher tiers to the original models',async()=>{
    const fetch=vi.fn((url:URL)=>new Response(new Uint8Array(asset(url))));
    vi.stubGlobal('fetch',fetch);
    expect(glbHero('mage',0)).toBeUndefined();
    await Promise.all([preloadHeroes(),preloadHeroes()]);
    expect(fetch).toHaveBeenCalledTimes(4);
    for(const id of ids) {
      expect(glbHero(id,0)).toBeDefined();
      for(const tier of [1,2,3,4]) expect(glbHero(id,tier)).toBeUndefined();
    }
  });

  it.each(ids)('preserves %s triangles, surface details, joint influences and motion',async id=>{
    vi.stubGlobal('fetch',(url:URL)=>new Response(new Uint8Array(asset(url))));
    await preloadHeroes();
    const original=id==='mage'?archmage(0):champion(id,0);
    const model=glbHero(id,0)!;
    expect(model.bones).toEqual(original.bones.map(b=>({...b,x:Math.fround(b.x)})));
    expect(model.indices.length).toBe(original.indices.length);
    const a=original.vertices,b=model.vertices;
    for(let i=0;i<model.indices.length;i++) {
      const p=original.indices[i]!*14,q=model.indices[i]!*14;
      for(let k=0;k<=10;k++) {
        if(!(Math.abs(a[p+k]!-b[q+k]!)<.00001)) throw new Error('Surface mismatch at '+i);
      }
      const w=a[p+13]!;
      if(!(Math.abs(w-b[q+13]!)<.00001) || (w<.99999 && a[p+11]!==b[q+11]) || (w>.00001 && a[p+12]!==b[q+12]))
        throw new Error('Weight mismatch at '+i);
    }
    for(const [t,walk,speed,action] of [[0,0,0,0],[1.2,1.4,1,1],[.55,-2,.6,.35]] as const) {
      const pose=model.pose(t,walk,speed,action);
      const ref=original.pose(t,walk,speed,action);
      expect(pose.length).toBe(ref.length);
      expect(pose.every((v,i)=>Math.abs(v-ref[i]!)<.017)).toBe(true);
    }
  });

  it('isolates truncated, missing and misidentified assets',async()=>{
    vi.resetModules();
    const fresh=await import('../src/render/three/glb');
    vi.stubGlobal('fetch',(url:URL)=>{
      if(url.pathname.endsWith('mage.glb')) return new Response(new Uint8Array(24));
      if(url.pathname.endsWith('seer.glb')) return new Response(null,{status:404});
      return new Response(new Uint8Array(asset(new URL('knight.glb',url))));
    });
    await fresh.preloadHeroes();
    expect(ids.filter(id=>fresh.glbHero(id,0))).toEqual(['knight']);
  });
});
