import { materialLayers } from './materials';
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
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return vao;
}

interface Instance {
  vao:WebGLVertexArrayObject;
  count:number;
  transforms:Float32Array;
  x:number; z:number; scale:number; yaw:number; mirror:number; flash:number;
}

export class SkinBuffer {
  private meshes=new Map<Skin,WebGLVertexArrayObject>();
  private frames:Instance[]=[];
  private active=0;
  private texture:WebGLTexture;

  constructor(private gl:GL) {
    const size=128;
    this.texture=gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.texture);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,size,size,8,0,gl.RGBA,gl.UNSIGNED_BYTE,materialLayers(size));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.activeTexture(gl.TEXTURE0);
  }

  begin() { this.active=0; }

  add(model:Skin, angles:Float32Array, x:number,z:number,scale:number,yaw:number,mirror:number,flash:number) {
    let vao=this.meshes.get(model);
    if(!vao) {
      vao=upload(this.gl,model);
      this.meshes.set(model,vao);
    }
    const index=this.active++;
    const transforms=this.frames[index]?.transforms ?? new Float32Array(30*16);
    skinMatrices(model.bones,angles,transforms);
    this.frames[index]={vao,transforms,count:model.indices.length,x,z,scale,yaw,mirror,flash};
  }

  // И тень, и цвет используют одну вычисленную позу.
  draw(loc:Location, shadow:boolean) {
    const gl=this.gl;
    for(let i=0;i<this.active;i++) {
      const m=this.frames[i]!;
      gl.bindVertexArray(m.vao);
      gl.frontFace(shadow !== (m.mirror<0) ? gl.CW : gl.CCW);
      gl.uniform1i(loc('skinned'),1);
      gl.uniform4f(loc('actor'),m.x,m.z,m.scale,m.flash);
      gl.uniform2f(loc('facing'),m.mirror,m.yaw);
      gl.uniformMatrix4fv(loc('bones[0]'),false,m.transforms);
      gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);
    }
    gl.uniform1i(loc('skinned'),0);
  }
}
