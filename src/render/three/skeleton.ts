export interface Bone {
  parent: number;
  x: number;
  y: number;
  z: number;
}

export interface Skin {
  avatar?:{ texture:HTMLImageElement; offsets:Float32Array; expression:number; globe:number; center:readonly number[] };
  // Положение, нормаль, UV, слой, цвет, свечение, две кости и вес второй.
  vertices: Float32Array;
  indices: Uint16Array;
  bones: readonly Bone[];
  pose(time:number, walk:number, run:number, action:number, guard?:number): Float32Array;
}

// Матрицы в порядке столбцов WebGL. Поворот каждой кости происходит вокруг
// её исходного центра, поэтому в исходной позе все матрицы единичные.
export function skinMatrices(bones: readonly Bone[], angles: Float32Array, out: Float32Array, start=0) {
  for (let i=0;i<bones.length;i++) {
    const {parent,x,y,z}=bones[i]!;
    const a=angles[3*i]!, b=angles[3*i+1]!, c=angles[3*i+2]!;
    const sx=Math.sin(a), cx=Math.cos(a), sy=Math.sin(b), cy=Math.cos(b), sz=Math.sin(c), cz=Math.cos(c);
    const offset=start+i*16;
    const p=start+parent*16;
    function column(j:number,u:number,v:number,w:number) {
      const k=offset+j*4;
      out[k]=parent<0 ? u : out[p]!*u+out[p+4]!*v+out[p+8]!*w;
      out[k+1]=parent<0 ? v : out[p+1]!*u+out[p+5]!*v+out[p+9]!*w;
      out[k+2]=parent<0 ? w : out[p+2]!*u+out[p+6]!*v+out[p+10]!*w;
      out[k+3]=0;
    }
    column(0,cz*cy,sz*cy,-sy);
    column(1,cz*sy*sx-sz*cx,sz*sy*sx+cz*cx,cy*sx);
    column(2,cz*sy*cx+sz*sx,sz*sy*cx-cz*sx,cy*cx);
    column(3,x,y,z);
    for(let j=0;j<3;j++) {
      const k=offset+j;
      out[k+12]=out[k+12]!+(parent<0?0:out[p+12+j]!)-out[k]!*x-out[k+4]!*y-out[k+8]!*z;
    }
    out[offset+15]=1;
  }
  return out;
}
