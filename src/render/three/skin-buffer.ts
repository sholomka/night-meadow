/// <reference types="vite/client" />
import faceData from './sovereign.bin?url&inline';
import { materialLayers } from './materials';
import type { Motion } from './combat-motion';
import { skinMatrices, type Skin } from './skeleton';

type GL = WebGL2RenderingContext;
type Location = (key:string)=>WebGLUniformLocation|null;

function upload(gl:GL, model:Skin) {
  const vao=gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,model.vertices,gl.STATIC_DRAW);
  for(const [slot,count,offset] of [[0,3,0],[1,3,3],[6,3,6],[7,2,9],[8,3,11]] as const) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,count,gl.FLOAT,false,14*4,offset*4);
  }
  if(model.avatar) {
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,model.avatar.offsets,gl.STATIC_DRAW);
    for(const slot of [9,10]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot,3,gl.FLOAT,false,24,(slot-9)*12);
    }
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return vao;
}

interface Batch {
  vao:WebGLVertexArrayObject;
  count:number;
  mirror:number;
  instances:number;
  first:number;
  rows:Float32Array[];
}

// Три записи для положения, наклона и распада, затем до 30 матриц костей.
const width=3+30*4, stride=width*4;
export class SkinBuffer {
  private meshes=new Map<Skin,Batch>();
  private palette:WebGLTexture;
  private pixels=new Float32Array(stride*32);
  private used=0;
  private avatarReady=false;

  constructor(private gl:GL) {
    const size=128;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,gl.createTexture());
    const fabrics=materialLayers(size);
    const pixels=new Uint8Array(9*size*size*4);
    pixels.set(fabrics);
    // Девятый слой — RGB-развёртка головы, 128 × 128, без исходной фотографии.
    const face=atob(faceData.slice(faceData.indexOf(',')+1));
    for(let i=0,p=fabrics.length;i<face.length;i+=3,p+=4) {
      pixels[p]=face.charCodeAt(i);
      pixels[p+1]=face.charCodeAt(i+1);
      pixels[p+2]=face.charCodeAt(i+2);
      pixels[p+3]=240;
    }
    gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,size,size,9,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this.palette=gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,this.palette);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    this.allocate();
    gl.activeTexture(gl.TEXTURE0);
  }

  private allocate() {
    const gl=this.gl;
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,width,this.pixels.length/stride,0,gl.RGBA,gl.FLOAT,null);
  }

  begin() {
    this.used=0;
    for (const batch of this.meshes.values()) batch.instances=0;
  }

  add(model:Skin, angles:Float32Array, x:number,z:number,scale:number,yaw:number,mirror:number,flash:number,motion?:Motion) {
    if(model.avatar && !this.avatarReady) {
      const gl=this.gl;
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,model.avatar.texture);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
      this.avatarReady=true;
    }
    let b=this.meshes.get(model);
    if(!b) {
      b={vao:upload(this.gl,model),count:model.indices.length,instances:0,first:0,mirror,rows:[]};
      this.meshes.set(model,b);
    }
    // У повторяющихся моделей один знак масштаба. Отражается только герой.
    b.mirror=mirror;
    const row=b.rows[b.instances++]??=new Float32Array(stride);
    row[0]=x; row[1]=z; row[2]=scale; row[3]=flash;
    row[4]=mirror; row[5]=yaw;
    const channel=(model.avatar?.expression??0)*3;
    row[6]=model.avatar ? -angles[channel]!/.11 : 0;
    row[7]=model.avatar ? angles[channel+1]! : 0;
    row[8]=motion?.pitch??0; row[9]=motion?.roll??0;
    row[10]=motion?.lift??0; row[11]=motion?.dissolve??0;
    skinMatrices(model.bones,angles,row,12);
    this.used++;
    return row;
  }

  prepare() {
    if(!this.used) return;
    const gl=this.gl;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,this.palette);
    if(this.used*stride>this.pixels.length) {
      this.pixels=new Float32Array(stride*2**Math.ceil(Math.log2(this.used)));
      this.allocate();
    }
    let index=0;
    for(const b of this.meshes.values()) {
      b.first=index;
      for(let i=0;i<b.instances;i++) this.pixels.set(b.rows[i]!,stride*index++);
    }
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,this.used,gl.RGBA,gl.FLOAT,this.pixels);
    gl.activeTexture(gl.TEXTURE0);
  }

  draw(loc:Location, shadow:boolean) {
    const gl=this.gl;
    for(const m of this.meshes.values()) {
      if(!m.instances) continue;
      gl.bindVertexArray(m.vao);
      gl.frontFace(shadow !== (m.mirror<0) ? gl.CW : gl.CCW);
      gl.uniform1i(loc('skinned'),1);
      gl.uniform1i(loc('firstRow'),m.first);
      gl.drawElementsInstanced(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0,m.instances);
    }
    gl.uniform1i(loc('skinned'),0);
  }
}
