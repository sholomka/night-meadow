import { mesh, shapes, type Shape } from './geometry';
import { vertex, depth, fragment } from './shaders';
import { SkinBuffer } from './skin-buffer';
import type { ChapterId } from '../../core/campaign';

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

/** Два прохода с одними буферами экземпляров: карта глубины луны и цветной кадр. */
export class WorldGPU {
  readonly skins:SkinBuffer;
  private batches = {} as Record<Shape,Batch>;
  private color: WebGLProgram;
  private shadow: WebGLProgram;
  private map: WebGLTexture;
  private fb: WebGLFramebuffer;
  private resolution: number;
  private x = 0;
  private z = 0;
  private lamps = new Float32Array(6*4);
  private lampCount = 0;
  private spells=new Float32Array(5*4);
  private spellCount=0;
  private uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  constructor(private gl: GL) {
    this.color = program(gl,fragment);
    this.shadow = program(gl,depth);
    this.skins=new SkinBuffer(gl);
    for (const program of [this.color, this.shadow]) {
      const names = ['shadowPass','extent','sunExtent','origin','time','lamps[0]','ground','mist','meadow','foliage','timber'];
      names.push('skinned','firstRow','poses','fabrics');
      names.push('spells[0]','spellCount');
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

  spell(x:number,z:number,kind:'fire'|'ice'|'arc'|'danger',strength:number,limit:number) {
    if(this.spellCount>=limit || strength<=0) return;
    const i=4*this.spellCount++;
    this.spells[i]=x-this.x;
    this.spells[i+1]=z-this.z;
    this.spells[i+2]=kind==='fire'?0:kind==='ice'?1:kind==='arc'?2:3;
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

  render(chapter:ChapterId,time:number,width:number,height:number) {
    const gl=this.gl, size=this.resolution;
    this.skins.prepare();
    for (const shape of shapes) {
      const b=this.batches[shape];
      if (!b.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER,b.instances);
      gl.bufferData(gl.ARRAY_BUFFER,b.data,gl.STREAM_DRAW,0,b.count*stride);
    }
    for (const shadows of [true,false]) {
      const p=shadows?this.shadow:this.color;
      gl.frontFace(shadows?gl.CW:gl.CCW);
      gl.bindFramebuffer(gl.FRAMEBUFFER,shadows?this.fb:null);
      gl.viewport(0,0,shadows?size:gl.drawingBufferWidth,shadows?size:gl.drawingBufferHeight);
      gl.clear(shadows?gl.DEPTH_BUFFER_BIT:gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(p);
      const uniforms=this.uniforms.get(p)!;
      const loc=(s:string)=>uniforms.get(s) ?? null;
      gl.uniform1i(loc('shadowPass'),shadows?1:0);
      gl.uniform1i(loc('poses'),2);
      gl.uniform2f(loc('extent'),width,height);
      gl.uniform2f(loc('sunExtent'),width+130,height/.743145+130);
      gl.bindTexture(gl.TEXTURE_2D,shadows?null:this.map);
      gl.uniform1f(loc('time'),time);
      if (!shadows) {
        gl.uniform1i(loc('fabrics'),1);
        gl.uniform2f(loc('origin'),this.x,this.z);
        gl.uniform1i(loc('meadow'),chapter==='meadow'?1:0);
        gl.uniform4fv(loc('lamps[0]'),this.lamps);
        gl.uniform1i(loc('spellCount'),this.spellCount);
        if(this.spellCount) gl.uniform4fv(loc('spells[0]'),this.spells);
        const [ground,mist]=palettes[chapter];
        for (const [name,c] of [['ground',ground],['mist',mist]] as const) {
          gl.uniform3f(loc(name),(c>>16)/255,(c>>8&255)/255,(c&255)/255);
        }
      }
      for (const shape of shapes) {
        const b=this.batches[shape];
        if (!b.count) continue;
        gl.bindVertexArray(b.vao);
        gl.uniform1i(loc('foliage'),shape==='foliage'?1:0);
        if(!shadows) gl.uniform1i(loc('timber'),shape==='timber'?1:0);
        if (shape==='foliage') gl.disable(gl.CULL_FACE);
        gl.drawArraysInstanced(gl.TRIANGLES,0,b.vertices,b.count);
        if (shape==='foliage') gl.enable(gl.CULL_FACE);
      }
      this.skins.draw(loc,shadows);
    }
    gl.bindVertexArray(null);
  }
}
