import type { Avatar } from './sovereign-v6';
import { sculptHead } from './sovereign-head';
import type { Skin } from './skeleton';
import { skinMesh, type Paint, type Point } from './skin-mesh';

const { sin, cos, PI } = Math;
const tau=2*PI;
const velvet:Paint=[0,0x101944], blue:Paint=[0,0x23408b], gold:Paint=[1,0xffc15c,.18];
const light:Paint=[7,0xffda73,.75], cyan:Paint=[7,0x99ffff,1], azure:Paint=[7,0x209aff,.8];
const skin:Paint=[2,0xecaa81], ink:Paint=[4,0x090e1b], white:Paint=[1,0xeaf7ff];

export function sovereign(tier:number,avatar?:Avatar):Skin {
  const mesh=skinMesh();
  const { data, indices, bones, bone, loft, shape, oval, leaf, band }=mesh;
  const root=bone(-1,0,25,0), chest=bone(root,0,28,0), head=bone(chest,0,47,1);
  const cape=bone(avatar?root:chest,0,avatar?25:39,-4), hem=bone(cape,0,22,-9);
  const halo=bone(head,0,48,-2);
  const sides=[-1,1];

  function ring(b:number,p:Paint,[x,y,z]:Point,r:number,w:number,tilt:number) {
    // Замкнутый профиль без крышек, плоскость орбиты наклонена вокруг X.
    loft(b,p,24,5,(u,j)=>{
      const a=tau*u, h=w*sin(j*PI/2), radius=r+w*cos(j*PI/2), depth=radius*cos(a);
      return [x+radius*sin(a),y+h*cos(tilt)-depth*sin(tilt),z+h*sin(tilt)+depth*cos(tilt)];
    },false);
  }

  if(!avatar) {
    loft(j=>j<3?hem:j<6?[cape,hem,(6-j)/4]:[chest,cape,(8-j)/2],
      j=>j===0||j===2&&tier>=1?gold:j===1?blue:velvet,24,9,(u,j)=>{
        const t=[1,.97,.92,.9,.72,.54,.32,.13,0][j]!, a=u*tau;
        return [(10+6*t)*sin(a),40-35*t,-4-10*t+.65*cos(a)+(j===0||j===8?0:cos(7*sin(a)))];
      });
    shape(root,j=>j===0||j===2?gold:j===1?blue:velvet,[0,0,0],
      [[10,10,7],[11,10,7],[13,9.7,7],[13.5,9.6,7],[23,7,5],[28,6,5]],16);
    shape(chest,j=>j===1?gold:velvet,[0,0,0],
      [[25,7,5.5],[27,7,5.6],[28,7,5.6],[32,6.6,5],[38,9,5.7],[41,4,3]],16);
    band(chest,skin,[0,42,0],2.9,2.5);
    loft(chest,j=>j===2?gold:j===3?velvet:blue,20,5,(u,j)=>{
      const a=tau*u, r=[5,6.4,6.9,7,6.5][j]!, rise=[0,2,5.9,6.35,6.35][j]!;
      return [r*sin(a),39+rise*(1-.74*Math.max(0,cos(a))),r*cos(a)-1];
    });
    for(const s of sides) {
      leaf(chest,gold,[0,26,5.7],[s*6,40,4],.65,.42);
      leaf(root,blue,[s*3,10,7],[0,27,5.4],2,.65);
      for(let i=0;i<3+tier;i++) {
        const t=i/(3+tier);
        leaf(chest,gold,[s*(.6+4*t),29+10*t,5.6-t],[s*(3+4*t),30+10*t,5-t],.45,.32,4);
      }
  }
  leaf(chest,gold,[0,31,5.7],[0,40,5.7],2.3,.8);
  leaf(chest,cyan,[0,33,6.4],[0,38,6.4],1.2,.56);

  }
  const smile=avatar ? bone(head,0,44,2) : sculptHead(mesh,head);

  ring(halo,gold,[0,48,-2],10,.43,PI/2);
  ring(halo,light,[0,48,-2],9,.15,PI/2);
  for(let i=0;i<8+4*tier;i++) {
    const a=tau*i/(8+4*tier), r=i%2?10.6:12;
    leaf(halo,i%2?gold:light,[8*cos(a),48+8*sin(a),-2],[r*cos(a),48+r*sin(a),-2],.64,.35,4);
  }

  const limbs=sides.map(s=>{
    const thigh=bone(root,s*3.5,25,0), knee=bone(thigh,s*4,14,0);
    const arm=bone(chest,s*7,39,0), elbow=bone(arm,s*(avatar?8.6:12),avatar?32:29,1);
    const wrist=bone(elbow,s*8.6,27,2), ankle=bone(knee,s*4,4,0);
    if(!avatar) {
      shape([root,thigh,.8],velvet,[s*4,0,0],[[12,2.4],[24,3.2]]);
      shape(knee,j=>j===1?gold:ink,[s*4,0,0],[[2,2],[10,2.6],[11,2.6],[15,2.4]]);
      oval(knee,ink,[s*4,2,1.3],2.65,2,4.2);
      shape([chest,arm,.85],blue,[s*8,39,0],[[0,3.5],[10.9,2.65]],8,[s*4,-10,1]);
      oval(arm,velvet,[s*8.6,38,0],4.6,3.4,5);
      band(arm,gold,[s*8.6,37.4,0],4.66,.47,5.1);
      leaf(arm,gold,[s*6,39,4],[s*13,36,2],1.2,.7);
      const palm:Point=s<0?[-16,32,12]:[14,22,6];
      shape(elbow,j=>j===1?gold:velvet,[s*12,29,1],[[0,2.6],[7,2.45],[8,2.69],[9,2.6]],
        8,[palm[0]-s*12,palm[1]-29,palm[2]-1]);
      oval(elbow,skin,palm,2.53,s<0?1.32:2.56,2.34);
      if(s<0) for(let i=-2;i<=2;i++)
        leaf(elbow,skin,[-16+i*.87,31.7,13],[-16+i*1.35,34,15-.35*i*i],.61);

    }
    // Длинный рычаг даёт вертикальное парение, обратный поворот держит корпус прямо.
    const x=s*24, hover=bone(root,0,36,-6), guard=bone(hover,x,36,-6);
    const visor=bone(guard,x,41,-6);
    shape(guard,j=>j===1?white:ink,[x,0,-6],[[30,2],[33,2.2],[38,3.9,2.7],[40,1.5]],8);
    oval(guard,cyan,[x,36,-3.36],.74,.81,.41,5);
    shape(visor,j=>j===1?ink:white,[x,0,-6],
      [[39,1.8],[41,3,3.2],[42.8,3.2,3.3],[44.5,2.8],[45.5,1.4]],10);
    for(const d of sides) {
      oval(visor,cyan,[x+d*1.12,41.9,-2.98],.81,.33,.32,5);
      shape(guard,j=>j===1?ink:white,[x+d*3.7,38,-6],
        [[0,1.38],[3,1.1],[4,1],[7,1.15]],6,[d*.18,-1,.29]);
      shape(guard,j=>j===1?ink:white,[x+d*1.3,31,-6],
        [[0,1.25],[3,1.1],[4,.96],[7,.87]],6,[d*.1,-1,-.28]);
      leaf(guard,cyan,[x+d*2,24.5,-8],[x+d*2,21,-9],.69,.55,4);
    }
    return {s,thigh,knee,ankle,arm,elbow,wrist,hover,guard,visor};
  });

  // Подвес сферы качается независимо от руки, не смещая кисть.
  const center:Point=avatar?[-11,25,10]:[-16,40,12];
  const [gx,gy,gz]=center;
  const liftOrb=bone(limbs[0]!.elbow,gx+10,gy,gz);
  const globe=bone(liftOrb,...center), orbit=bone(globe,...center);
  oval(globe,azure,center,4.35,4.35,4.35,16);
  for(const s of sides) {
    ring(globe,cyan,[gx,gy+s*2,gz],3.98,.19,0);
    ring(orbit,cyan,center,6.2+s*.6,.22,s*.58);
    oval(orbit,light,[gx+s*(6.2+s*.6),gy,gz],.75,.75,.75,6);
  }
  ring(globe,cyan,center,4.55,.18,PI/2);
  const satellites=data.length/14;
  for(let i=0;i<8;i++) {
    const a=tau*i/8;
    oval(orbit,i%2?light:cyan,[gx+7*cos(a),gy+1.6*sin(a*2),gz+7*sin(a)],.36,.42,.36,4);
  }

  function pose(time:number,walk:number,run:number,action:number,guard=0) {
    const angles=new Float32Array(3*bones.length);
    function turn(b:number,x:number,y=0,z=0) {
      angles[3*b]=x; angles[3*b+1]=y; angles[3*b+2]=z;
    }
    const breath=sin(time*2.35), stride=sin(walk)*run, sway=cos(walk)*run;
    const cast=action*action*(3-2*action);
    const ready=Math.max(guard,cast);
    const recoil=4*cast*(1-cast);
    turn(root,.021*cos(2*walk)*run-.052*cast,.065*stride,.025*sway);
    turn(chest,.07*run+.034*breath+.055*ready-.08*cast,
      -.13*stride-.08*ready-.14*cast,-.046*sway+.04*recoil);
    turn(head,(avatar?-.36:-.54)-.065*run-.03*breath+.05*ready,
      .1*stride+.065*ready+.13*cast+.042*sin(time*1.3));
    turn(smile,-.11*(.5+.5*sin(time*1.6)),.48*ready+.52*cast);
    turn(cape,.07*run+.016*breath,.065*sway,.028*stride);
    turn(hem,.043*sin(3*time-1)+.09*run+.07*cast,.08*stride,.025*sway);
    turn(halo,0,0,time*.44+cast*.42);
    const bob=.14*sin(time*2.9)+.11*cast;
    turn(liftOrb,0,0,bob);
    turn(globe,.14*breath,time*.81,-bob);
    turn(orbit,cast*.84,time*1.4+cast*PI,.31*breath);
    for(const {s,thigh,knee,ankle,arm,elbow,wrist,hover,guard:robot,visor} of limbs) {
      const lift=Math.max(0,s*sway);
      const bend=.09+.16*ready;
      turn(thigh,-s*.38*stride-.32*lift-bend/2+s*.086*ready,0,s*.044*ready);
      turn(knee,.61*lift+bend);
      turn(ankle,s*.21*stride-.18*lift-bend/2);
      if(avatar && s<0) {
        turn(arm,-.29-.07*stride-.22*ready-.62*cast,-.07,-.15-.04*breath-.12*cast);
        turn(elbow,-1.03+.04*breath+.08*stride+.59*cast);
        turn(wrist,-.16-.24*cast,0,-.11);
      } else {
        turn(arm,s<0?-.11*stride-.42*cast:.32*stride-.22*ready+.18*cast,0,s*(.055+.16*ready));
        turn(elbow,s<0?.08*stride-.07*breath+.28*cast:-.12-.14*lift-.44*ready);
        turn(wrist,-.1*ready);
      }
      const hoverAngle=.09*sin(time*2+s)+s*(.045*ready+.09*cast);
      turn(hover,0,0,hoverAngle);
      turn(robot,.14*run-.21*cast,-s*.15*ready,-hoverAngle+.038*sin(time*3+s));
      turn(visor,-.42+.13*cast,-s*(.22+.12*sin(time*1.4)));
    }
    return angles;
  }
  if(!avatar) return {vertices:new Float32Array(data),indices:new Uint16Array(indices),bones,pose};

  // Вершины V6 за деталями экипировки. Высота в игровых единицах — 55.
  const start=data.length/14, count=start+avatar.data.length/14;
  if(count>65535) throw Error('Avatar exceeds index budget');
  const vertices=new Float32Array(count*14), offsets=new Float32Array(count*6);
  const triangles=new Uint16Array(indices.length+avatar.faces.length);
  vertices.set(data); triangles.set(indices);
  // При выбросе магии искры разлетаются от центра по своим орбитам.
  for(let v=satellites;v<start;v++) {
    for(let d=0;d<3;d++) offsets[v*6+3+d]=1.05*(data[v*14+d]!-center[d]!);
  }
  avatar.faces.forEach((value,i)=>triangles[indices.length+i]=start+value);
  const blend=(v:number)=>Math.min(1,Math.max(0,v));
  const src=avatar.data;
  for(let i=0;i<src.length;i+=14) {
    const j=data.length+i;
    const x=src[i]!*55/60000, y=src[i+1]!*55/60000+27.5, z=src[i+2]!*55/60000;
    let a=root,b=chest,w=blend((y-24)/7);
    const side=limbs[x<0?0:1]!;
    const region=avatar.regions[i/14];
    if(y>44) {
      a=chest; b=head; w=blend((y-44)/3);
    } else if(region===1) {
      a=side.arm; b=side.elbow; w=blend((34-y)/4);
      if(y<29) { a=side.elbow; b=side.wrist; w=blend((29-y)/3); }
    } else if(y>=36 && y<44) {
      a=chest; b=side.arm; w=blend((Math.abs(x)-5.2)/1.8)*blend((44-y)/5);
    } else if(region===2) {
      a=side.thigh; b=side.knee; w=blend((16-y)/5);
      if(y>16) { a=root; b=side.thigh; w=blend((20-y)/4); }
      if(y<6) { a=side.knee; b=side.ankle; w=blend((6-y)/3); }
    } else if(y<25 && z>0 && Math.abs(x)<7.4) {
      // Передние полы идут вместе с коленями, задние свободно колышутся.
      a=root; b=side.thigh;
      w=blend((25-y)/7)*blend(z/2)*blend((7.4-Math.abs(x))/1.4);
    } else if(y<25) {
      a=root; b=cape; w=blend((25-y)/9);
      if(y<16) { a=cape; b=hem; w=blend((16-y)/10); }
    }
    vertices.set([x,y,z,src[i+3]!/32767,src[i+4]!/32767,src[i+5]!/32767,
      src[i+6]!/32767,src[i+7]!/32767,9,0xffffff,0,a,b,w],j);
    for(let d=0;d<6;d++) offsets[j/14*6+d]=src[i+8+d]!*55/1e6;
  }
  return {vertices,indices:triangles,bones,pose,avatar:{texture:avatar.texture,offsets,expression:smile,globe,center}};
}
