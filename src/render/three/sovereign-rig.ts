// Два горизонтальных сечения V6 отделяют рукава и сапоги от пол плаща.
// Сварка координат нужна только здесь: на UV-швах вершины дублируются.
export function rigRegions(data:Int16Array, faces:Uint16Array) {
  const count=data.length/14;
  const welded=new Uint32Array(count);
  const positions=new Map<number,number>();
  const height=new Float32Array(count);
  for(let i=0;i<count;i++) {
    const n=i*14;
    const key=(data[n]!*65536+data[n+1]!)*65536+data[n+2]!;
    if(!positions.has(key)) positions.set(key,i);
    welded[i]=positions.get(key)!;
    height[i]=data[n+1]!*55/60000+27.5;
  }
  const regions=new Uint8Array(count);
  for(const cut of [36,20]) {
    const parent=welded.slice();
    function root(v:number) {
      while(parent[v]!==v) {
        parent[v]=parent[parent[v]!]!;
        v=parent[v]!;
      }
      return v;
    }
    for(let i=0;i<faces.length;i+=3) {
      const a=faces[i]!, b=faces[i+1]!, c=faces[i+2]!;
      if(Math.max(height[a]!,height[b]!,height[c]!)>=cut) continue;
      const r=root(a);
      parent[root(b)]=r;
      parent[root(c)]=r;
    }
    const min=new Float32Array(count).fill(Infinity);
    for(let i=0;i<count;i++) {
      const r=root(i);
      min[r]=Math.min(min[r]!,height[i]!);
    }
    for(let i=0;i<count;i++) {
      if(height[i]!>=cut) continue;
      const low=min[root(i)]!;
      if(cut===36 && low>22 && low<24) regions[i]=1;
      if(cut===20 && low<1) regions[i]=2;
    }
  }
  return regions;
}

export type PreviewMotion = 'idle'|'walk'|'guard'|'cast';

export function previewPose(mode:PreviewMotion, clock:number, elapsed:number) {
  const phase=elapsed%2.1;
  const cast=mode==='cast' ? Math.max(0,Math.min(1,(phase-.25)/.28,1-(phase-.53)/.48)) : 0;
  return {walk:clock*7.5,run:mode==='walk'?1:0, guard:mode==='guard'||mode==='cast'?1:0,cast};
}
