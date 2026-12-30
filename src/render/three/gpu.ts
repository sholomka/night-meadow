import type { Zone } from '../../core/areas';
import { storyPalette } from '../story-guide';
import { mesh, shapes, type Shape } from './geometry';
import { vertex, depth, fragment, mirror } from './shaders';
import { terrainPixels } from './terrain';
import { renderBudget, type Quality } from './quality';
import { SkinBuffer } from './skin-buffer';
import type { ChapterId } from '../../core/campaign';

import type { LevelId } from '../../core/levels';

const expeditionColors: Record<LevelId, readonly [number, number]> = {
  'meadow-4': [0x19313c,0x68dfa7], 'meadow-5': [0x29214b,0xcd89ff], 'meadow-6': [0x381e36,0xff756b],
  'marsh-4': [0x18373b,0x79ddef], 'marsh-5': [0x102039,0x5774cb], 'marsh-6': [0x302349,0xdb78bb],
  'ruins-4': [0x462e33,0xea8852], 'ruins-5': [0x332139,0xe68caa], 'ruins-6': [0x291e39,0xb87af1],
  'peaks-4': [0x394765,0x7ab8ee], 'peaks-5': [0x232958,0x71e3d4], 'peaks-6': [0x3e234d,0xf892bf],
  'meadow-1': [0x34523c,0x829eaa], 'meadow-2': [0x30274b,0x915da3], 'meadow-3': [0x224336,0x519881],
  'marsh-1': [0x1d3c47,0x5597a4], 'marsh-2': [0x34304c,0x9277aa], 'marsh-3': [0x344328,0x85944d],
  'ruins-1': [0x513f33,0xbc855d], 'ruins-2': [0x323859,0x647fb9], 'ruins-3': [0x4e2937,0xb85766],
  'peaks-1': [0x456880,0x8dded9], 'peaks-2': [0x374572,0x908edc], 'peaks-3': [0x486598,0xa0ccff],
};

const palettes = {
  meadow: [0x28463f,0x597ca2],
  marsh: [0x203d3d,0x458880],
  ruins: [0x42374a,0x92699c],
  peaks: [0x435f83,0x8db6de],
} as const;
const stride = 13;
type GL = WebGL2RenderingContext;

function program(gl: GL, source: string) {
  const p = gl.createProgram()!;
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader,code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'Shader');
    gl.attachShader(p,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) ?? 'Link');
  return p;
}

class Batch {
  readonly vao: WebGLVertexArrayObject;
  readonly instances: WebGLBuffer;
  readonly vertices: number;
  data = new Float32Array(stride*256);
  count = 0;
  constructor(gl: GL, shape: Shape) {
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const geometry = mesh(shape);
    this.vertices = geometry.length / 6;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,geometry,gl.STATIC_DRAW);
    this.instances = gl.createBuffer()!;
    for (let i=0;i<6;i++) {
      if (i===2) gl.bindBuffer(gl.ARRAY_BUFFER,this.instances);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===5?4:3,gl.FLOAT,false,i<2?24:stride*4,(i<2?i:i-2)*12);
      if (i>=2) gl.vertexAttribDivisor(i,1);
    }
    gl.bindVertexArray(null);
  }
}

const flood = {meadow:.52, marsh:.38, ruins:.61, peaks:.57};
const mirrorSize=384;

/** Одна поза на все проходы: тень, отражение и основной кадр. */
export class WorldGPU {
  readonly skins:SkinBuffer;
  private batches = {} as Record<Shape,Batch>;
  private color: WebGLProgram;
  private shadow: WebGLProgram;
  private mirror: WebGLProgram;
  private pool: WebGLFramebuffer;
  private map: WebGLTexture;
  private fb: WebGLFramebuffer;
  private resolution: number;
  private x = 0;
  private z = 0;
  private lamps = new Float32Array(6*4);
  private flameTint = new Float32Array(3);
  private lampCount = 0;
  private spells=new Float32Array(6*4);
  private spellCount=0;
  private uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  constructor(private gl: GL) {
    this.color = program(gl,fragment);
    this.shadow = program(gl,depth);
    this.mirror = program(gl,mirror);
    this.skins=new SkinBuffer(gl);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,gl.createTexture());
    gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,256,256,3,0,gl.RGBA,gl.UNSIGNED_BYTE,terrainPixels(256));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.activeTexture(gl.TEXTURE4);
    const water=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,water);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,mirrorSize,mirrorSize);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    this.pool=gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.pool);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,water,0);
    const depthBuffer=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,depthBuffer);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,mirrorSize,mirrorSize);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depthBuffer);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Reflection buffer unavailable');
    gl.activeTexture(gl.TEXTURE0);
    for (const program of [this.color, this.shadow,this.mirror]) {
      const names = ['shadowPass','extent','sunExtent','origin','time','lamps[0]','ground','mist','meadow','foliage','timber'];
      names.push('skinned','firstRow','poses','fabrics','avatarMap');
      names.push('spells[0]','spellCount','flameTint');
      names.push('trail','terrain','reflection','reflected','flood','ultra','detailed','shadowOffset','masonry');
      this.uniforms.set(program, new Map(names.map(name => [name, gl.getUniformLocation(program, name)])));
    }
    for (const shape of shapes) this.batches[shape]=new Batch(gl,shape);
    const size = this.resolution = matchMedia('(pointer: coarse)').matches ? 768 : 1536;
    this.map=gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D,this.map);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
    for (const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    this.fb=gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.map,0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Shadow buffer unavailable');
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  begin(x:number,z:number,w:number,h:number) {
    this.skins.begin();
    for (const shape of shapes) this.batches[shape].count=0;
    this.x=x; this.z=z;
    this.lamps.fill(0); this.lampCount=0;
    this.spellCount=0;
    this.emit('box',0,x,-2,z,w+200,2,h+200,0,0,0,-1);
  }

  spell(x:number,z:number,kind:'fire'|'ice'|'arc'|'danger'|'heal',strength:number,limit:number) {
    if(this.spellCount>=Math.min(limit,this.spells.length/4) || strength<=0) return;
    const i=4*this.spellCount++;
    this.spells[i]=x-this.x;
    this.spells[i+1]=z-this.z;
    this.spells[i+2]=kind==='fire'?0:kind==='ice'?1:kind==='arc'?2:kind==='danger'?3:4;
    this.spells[i+3]=strength;
  }

  emit = (shape:Shape,color:number,x:number,y:number,z:number,rx:number,ry:number,rz:number,
    yaw=0,pitch=0,roll=0,glow=0) => {
    const b=this.batches[shape];
    let i=b.count++*stride;
    if (i>=b.data.length) {
      const bigger=new Float32Array(b.data.length*2);
      bigger.set(b.data); b.data=bigger;
    }
    const a=b.data;
    a[i++]=x-this.x; a[i++]=y; a[i++]=z-this.z;
    a[i++]=rx; a[i++]=ry; a[i++]=rz;
    a[i++]=yaw; a[i++]=pitch; a[i++]=roll;
    a[i++]=(color>>16 & 255)/255; a[i++]=(color>>8 & 255)/255; a[i++]=(color & 255)/255; a[i]=glow;
    if (shape==='drum' && glow>.65 && (color>>16)>215 && (color&255)<155 && this.lampCount<6) {
      const j=this.lampCount++*4;
      this.lamps[j]=x-this.x; this.lamps[j+1]=z-this.z; this.lamps[j+2]=glow*Math.min(1,ry/4);
      this.lamps[j+3]=y;
    }
  };

  // В story-land пламя — светящийся кристалл радиусом 6. Берём уже видимые
  // экземпляры, включая факелы на стенах, и оставляем ближайшие к герою.
  private storyLamps(limit:number,time:number) {
    const {data:a,count}=this.batches.gem;
    const lamps=this.lamps;
    lamps.fill(0);
    for(let i=0;i<count*stride;i+=stride) {
      if(a[i+12]!==1 || a[i+3]!==6 || a[i+5]!==6) continue;
      const x=a[i]!, z=a[i+2]!, d=x*x+z*z;
      let j=0;
      while(j<limit*4 && lamps[j+2] && lamps[j]!**2+lamps[j+1]!**2<=d) j+=4;
      if(j>=limit*4) continue;
      if(j===0) {
        this.flameTint[0]=a[i+9]!;
        this.flameTint[1]=a[i+10]!;
        this.flameTint[2]=a[i+11]!;
      }
      lamps.copyWithin(j+4,j,(limit-1)*4);
      lamps[j]=x;
      lamps[j+1]=z;
      lamps[j+2]=1+.13*Math.sin(time*6+x+this.x+z+this.z);
      lamps[j+3]=a[i+1]!;
    }
  }

  render(chapter:ChapterId,time:number,width:number,height:number,setting:Quality | ReturnType<typeof renderBudget>='3d',
    level?:LevelId,zone?:Zone) {
    const budget=typeof setting==='string' ? renderBudget(setting,false,1) : setting;
    const {quality}=budget;
    const gl=this.gl, size=this.resolution;
    if(zone) this.storyLamps(budget.lights,time);
    this.skins.prepare();
    for (const shape of shapes) {
      const b=this.batches[shape];
      if (!b.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER,b.instances);
      gl.bufferData(gl.ARRAY_BUFFER,b.data,gl.STREAM_DRAW,0,b.count*stride);
    }
    for (const p of [this.shadow,this.mirror,this.color]) {
      const shadows=p===this.shadow, reflected=p===this.mirror;
      if(reflected && quality==='3d-lite') continue;
      gl.frontFace(shadows||reflected?gl.CW:gl.CCW);
      gl.bindFramebuffer(gl.FRAMEBUFFER,shadows?this.fb:reflected?this.pool:null);
      const side=shadows?size:reflected?mirrorSize:0;
      gl.viewport(0,0,side||gl.drawingBufferWidth,side||gl.drawingBufferHeight);
      if(!shadows) gl.clearColor(0,0,0,reflected?0:1);
      gl.clear(shadows?gl.DEPTH_BUFFER_BIT:gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(p);
      const uniforms=this.uniforms.get(p)!;
      const loc=(s:string)=>uniforms.get(s) ?? null;
      gl.uniform1i(loc('shadowPass'),shadows?1:0);
      gl.uniform1i(loc('reflected'),reflected?1:0);
      gl.uniform1i(loc('poses'),2);
      gl.uniform2f(loc('extent'),width,height);
      gl.uniform2f(loc('sunExtent'),width+130,height/.743145+130);
      // Привязка сетки карты теней к миру убирает дрожание при движении камеры.
      const dx=2*(width+130)/size, dz=2*(height/.743145+130)/size;
      gl.uniform2f(loc('shadowOffset'),this.x-Math.round(this.x/dx)*dx,this.z-Math.round(this.z/dz)*dz);
      gl.bindTexture(gl.TEXTURE_2D,shadows?null:this.map);
      gl.uniform1f(loc('time'),time);
      if (p===this.color) {
        gl.uniform1i(loc('trail'),zone==='forest' || zone==='village' ? 1 : 0);
        gl.uniform1i(loc('terrain'),3);
        gl.uniform1i(loc('reflection'),4);
        gl.uniform1i(loc('ultra'),quality==='3d-ultra'?1:0);
        gl.uniform1i(loc('detailed'),quality==='3d-lite'?0:1);
        gl.uniform1f(loc('flood'),zone ? (['crypt','temple','lair'].includes(zone)?-2:-1) : flood[chapter]);
        gl.uniform1i(loc('fabrics'),1);
        gl.uniform1i(loc('avatarMap'),5);
        gl.uniform2f(loc('origin'),this.x,this.z);
        gl.uniform1i(loc('meadow'),!zone && chapter==='meadow'?1:0);
        gl.uniform4fv(loc('lamps[0]'),this.lamps);
        gl.uniform1i(loc('spellCount'),this.spellCount);
        if(this.spellCount) gl.uniform4fv(loc('spells[0]'),this.spells);
        const [ground,mist]=zone ? storyPalette[zone] : level ? expeditionColors[level] : palettes[chapter];
        const tint=zone && chapter!=='meadow' ? palettes[chapter] : undefined;
        if(zone) gl.uniform3fv(loc('flameTint'),this.flameTint);
        for (const [name,c] of [['ground',ground],['mist',mist]] as const) {
          const target=tint?.[name==='ground'?0:1] ?? c;
          gl.uniform3f(loc(name),(.6*(c>>16)+.4*(target>>16))/255,
            (.6*(c>>8&255)+.4*(target>>8&255))/255,(.6*(c&255)+.4*(target&255))/255);
        }
      }
      for (const shape of shapes) {
        const b=this.batches[shape];
        if (!b.count) continue;
        gl.bindVertexArray(b.vao);
        gl.uniform1i(loc('foliage'),shape==='foliage'?1:0);
        if(!shadows) gl.uniform1i(loc('timber'),shape==='timber'?1:0);
        if(p===this.color) gl.uniform1i(loc('masonry'),shape==='box'||shape==='drum'||shape==='rock'?1:0);
        if (shape==='foliage') gl.disable(gl.CULL_FACE);
        gl.drawArraysInstanced(gl.TRIANGLES,0,b.vertices,b.count);
        if (shape==='foliage') gl.enable(gl.CULL_FACE);
      }
      if(!reflected || budget.reflectActors) this.skins.draw(loc,shadows||reflected);
    }
    gl.bindVertexArray(null);
  }
}
