type Point = [number, number, number];
type Joint = { parent: number; x: number; y: number; z: number };
type Binding = number | [a: number, b: number, weight: number];
type Finish = [material: number, color: number, glow?: number];
type Section = [x: number, y: number, z: number, width: number, depth?: number];
type Sample = [Point, Binding];

const { sin, cos, PI, max, min } = Math;
const tau = PI * 2;
const diff = (a: Point, b: Point): Point => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
function normal([x,y,z]: Point, [a,b,c]: Point): Point {
  const i = y*c-z*b, j = z*a-x*c, k = x*b-y*a;
  const length = Math.hypot(i,j,k);
  return [i/length, j/length, k/length];
}

export function archmage(tier: number) {
  const data: number[] = [], faces: number[] = [];
  const bones: Joint[] = [];
  function bone(parent: number, x: number, y: number, z: number) {
    return bones.push({ parent, x, y, z }) - 1;
  }
  const root = bone(-1,0,27,0), spine = bone(root,0,28,0);
  const head = bone(spine,0,44,0), beard = bone(head,0,48,5);
  const tip = bone(head,-4,58,-7);
  const train = bone(spine,0,40,-4);
  const limbs = [-1,1].map(s => {
    const thigh = bone(root,s*3.4,26,0), knee = bone(thigh,s*3.4,14,1);
    const arm = bone(spine,s*7,40,0), elbow = bone(arm,s*11,32,1);
    return { s, thigh, knee, arm, elbow, skirt: bone(root,s*4,26,0) };
  });
  const staff = bone(limbs[1]!.elbow,16,32,9);
  const jewel = bone(staff,16,60,9);

  const night: Finish = [0,0x121939], blue: Finish = [0,0x344caa], silk: Finish = [0,0x607feb];
  const bronze: Finish = [1,0xcf8849], gold: Finish = [1,0xffca69], ink: Finish = [4,0x21172e];
  const cyan: Finish = [7,0x27ecff,.88], ice: Finish = [7,0xdfffff,1];
  const hair: Finish = [3,0x8592ae], silver: Finish = [3,0xbec9dc], skin: Finish = [2,0xc17a5d];
  const trim = tier >= 1 ? gold : bronze;

  function vertex([p,b]: Sample, n: Point, u: number, v: number, [m,c,g=0]: Finish) {
    const index = data.length/14;
    data.push(...p,...n,u,v,m,c,g,...(typeof b === 'number' ? [b,b,0] : b));
    return index;
  }

  // Копируем шов UV и границы материалов, сохраняя общую нормаль и веса.
  function surface(cols: number, rows: number, closed: boolean,
    sample: (u: number, j: number) => Sample, finish: Finish | ((j: number) => Finish)) {
    const grid = Array.from({length: rows+1}, (_,j) =>
      Array.from({length: cols+1}, (_,i) => sample(closed && i === cols ? 0 : i/cols,j)));
    function ring(j: number, paint: Finish) {
      return grid[j]!.map((point,i,line) => {
        const du = diff(line[i === cols ? (closed ? 1 : cols) : i+1]![0],
          line[i === 0 ? (closed ? cols-1 : 0) : i-1]![0]);
        const dv = diff(grid[min(rows,j+1)]![i]![0],grid[max(0,j-1)]![i]![0]);
        return vertex(point,normal(du,dv),i/cols,j/rows,paint);
      });
    }
    let previous: Finish | undefined, lower: number[] = [];
    for (let j=0; j<rows; j++) {
      const paint = typeof finish === 'function' ? finish(j) : finish;
      if (paint !== previous) lower = ring(j,paint);
      const upper = ring(j+1,paint);
      for (let i=0; i<cols; i++) {
        faces.push(lower[i]!,lower[i+1]!,upper[i]!, upper[i]!,lower[i+1]!,upper[i+1]!);
      }
      lower = upper;
      previous = paint;
    }
  }

  const identity = (p: Point) => p;
  // Профиль идёт по осевой линии. Перенос поперечной оси удерживает изгибы от скручивания.
  function sweep(bind: Binding | ((j: number) => Binding), paint: Finish | ((j: number) => Finish),
    path: Section[], sides = 8, transform = identity, reference: Point = [0,0,1],
    axis?: (j: number) => Point) {
    const centers = path.map(([x,y,z]): Point => [x,y,z]);
    let front = reference;
    const frames = centers.map((_,j) => {
      const tangent = axis?.(j) ?? diff(centers[min(j+1,path.length-1)]!,centers[max(0,j-1)]!);
      const right = normal(tangent,front);
      front = normal(right,tangent);
      return {right,front};
    });
    surface(sides,path.length-1,true,(u,j) => {
      const [x,y,z,w,d=w] = path[j]!, frame = frames[j]!;
      const a = w*sin(tau*u), b = d*cos(tau*u);
      const offset = (k: 0|1|2) => a*frame.right[k]+b*frame.front[k];
      return [transform([x+offset(0),y+offset(1),z+offset(2)]),typeof bind === 'function' ? bind(j) : bind];
    },paint);
  }

  // Непрерывный крой от подола до горловины. Передние складки следуют за коленями.
  const profile: [number,number,number][] = [
    [5,12,8.7],[5.6,12.1,8.8],[6.1,12,8.7],[8.6,11.6,8.4],[9,11.5,8.3],
    [13,10.6,7.8],[18,9.3,7],[23,7.8,5.9],[27,6.6,5],[27.5,6.8,5.2],
    [30,6.8,5.2],[30.5,6.6,5],[34,7,5.4],[38,8.2,5.6],[41,8,4.7],[43,5,3.8],[45,3,3],
  ];
  function robe(a: number, j: number, inset=0): Sample {
    const [y,w,d] = profile[j]!, x = sin(a), z = cos(a);
    const loose = max(0,(27-y)/22);
    const pleat = 10*a+.46*sin(y*.27+2*x)+.7*loose*x;
    const fold = inset + (.2+loose*.93)*(cos(pleat)-.21*cos(2*pleat))
      + .36*loose*cos(5*a+.6) + .24*sin(4*a+y*.8)*(1-loose);
    const lift = loose*loose*(3*z + .76*cos(8*a)+.8*x);
    const bind: Binding = y >= 27 ? [root,spine,min(1,(y-27)/6)] :
      [root,limbs[x<0 ? 0 : 1]!.skirt,min(1,loose*1.35)*min(1,Math.abs(x)*4)];
    return [[x*(w+fold),y+lift,z*(d+fold)-loose*1.2],bind];
  }
  surface(48,profile.length-1,true,(u,j) => robe(u*tau,j),
    j => [0,3,8,10].includes(j) ? trim : j===9 ? ink : j<3 || j>=14 ? night : blue);
  // Парные вышитые лозы и ромбы на кайме повторяют складки ткани.
  for (const s of [-1,1]) {
    // Золотая строчка на груди и ветви вдоль швов юбки.
    for (const offset of [0,.12]) {
      surface(1,5,false,(u,j) => robe(s*(.29+offset+j*.14)+(u-.5)*.045,10+j,.32),gold);
    }
    for (let k=0;k<3;k++) {
      const start = .46+k*.52;
      for(const sign of [-1,1]) {
        surface(1,6,false,(u,j) => {
          const arc = .13*sin(PI*j/6)*sign;
          return robe(s*(start+.2*j/6+arc)+(u-.5)*.031,j+2,.36);
        },k===0 ? gold : silk);
      }
    }
    for (const edge of [0,.16]) {
      surface(1,8,false,(u,j) => robe(s*(.19+edge+.09*sin(j*.47))+(u-.5)*.043,j,.33),trim);
    }
    surface(4,8,false,(u,j) => robe(s*(.27+.09*sin(j*.47))+(u-.5)*.16,j,.26),night);
  }
  for (let k=0;k<24;k++) {
    surface(6,1,false,(u,j) => {
      const a = (k+u)*tau/24;
      const [p,b] = robe(a,2,.29), [q] = robe(a,3,.29);
      const t = .4+.2*j+.32*(1-4*Math.abs(u-.5));
      return [[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t],b];
    },gold);
  }

  // Две косые драпировки сходятся под пряжкой. Гребни сходят на нет у боковых швов.
  for (const s of [-1,1]) {
    surface(14,7,false,(u,j) => {
      const t=j/7, a=(u-.5)*2.8;
      const y=30+6*t+(3.4+s*2.7*sin(a))*Math.abs(sin(a));
      const ridge=[.08,.42,.55,.13,.61,.76,.26,.04][j]!;
      const r=sin(PI*u)*(ridge+.44+s*.25);
      return [[(6.7+.13*(y-30)+r)*sin(a),y,(5.32+r)*cos(a)],
        [root,spine,min(1,(y-27)/6)]];
    },j => j===0 ? trim : j===3 ? night : s>0 ? [0,0x293979] : blue);
  }
  // Плащ с фестонами, более тяжёлый и медленный, чем полы мантии.
  for (const side of [-1,1]) surface(32,10,false,(u,j) => {
    const t=j/10, x=side*(u*2-1);
    const flute=7*PI*x+.65*sin(4*t+3*x);
    return [[x*(8+8*t)+1.4*t*t,42-34*t+t*t*(4*x*x-1.2*cos(flute)),
      -4-.08*side-9*t+3*x*x+(.8+1.2*t)*cos(flute)], [spine,train,t*t*(2-t)]];
  },j => j===9 ? trim : tier>=1 && j===8 ? silk : night);
  const buckle: Binding = [root,spine,.33];
  sweep(buckle,gold,[[0,26,5,.06],[0,29,5.25,2.7,.95],[0,32,5,.06]],4);
  sweep(buckle,cyan,[[0,27.3,6,.05],[0,29,6,1.35,.8],[0,30.7,6,.05]],4);

  for (const {s,thigh,knee,arm,elbow} of limbs) {
    const x = s*3.4;
    const boot: Section[] = [
      [x,0,1.6,2.2,4.2],[x,.8,1.6,2.4,4.5],[x,2,1.6,2.3,4.4],
      [x,3.3,.8,2.1,3.4],[x,5,0,1.95,2],[x,9,0,2.4],[x,10,0,2.55],
      [x,11,0,2.4],[x,14,1,2.1],[x,18,0,2.6],[x,27,0,3],
    ];
    surface(10,boot.length-1,true,(u,j) => {
      const [,y,z,w,d=w] = boot[j]!;
      return [[x+w*sin(tau*u),y,z+d*cos(tau*u)],[knee,thigh,min(1,max(0,(j-7)/2))]];
    },j => j===5 ? bronze : j>=7 ? night : j===0 ? ink : [4,0x563443]);

    const right = s>0;
    const sleeve: Section[] = [
      [s*5.8,42,0,1],[s*7,41,0,3.6],[s*8.6,38,0,3.7],[s*9,36,0,3.1],
      [s*10.4,33,0,3.2],[s*11,32,1,3.1],
      ...(right ? [[12,32,3,3.4],[13,32,4.7,4],[13.4,32,5.4,4.1],[14,32,6,3.8],[14,32,6.1,1.5]]
        : [[-11.4,30,2,3.4],[-11.8,27,3,4],[-12,26,3.4,4.1],[-12,25.3,3.6,3.8],[-12,25.2,3.6,1.5]]) as Section[],
    ];
    sweep(j => [arm,elbow,min(1,max(0,(j-3)/3))],
      j => j===7 ? trim : j===9 ? ink : j>=6 ? night : blue,sleeve,14,identity,[1,0,0],j => {
        const bend = right ? [0,0,.12,.43,.84,1.09,1.42,1.57,1.57,1.57,1.57][j]! : .33;
        return [s*.4,-cos(bend),sin(bend)];
      });
    const hand: Section[] = right ? [[13,32,5,1.55],[15,32,8,2,2.4],[16,32,9,1.8,2.25],[17,32,9.5,.4]] :
      [[-12,27,3,1.55],[-12,24,4,1.9],[-11.7,22,4.6,1.6],[-11,21,5,.5]];
    sweep(elbow,[4,0x70423c],hand,9,identity,[0,1,0]);
    for(let i=0;i<4;i++) {
      const h=30.7+i*.86, f=-13.2+i*.78;
      sweep(elbow,[4,0x966049],right ?
        [[17,h,9,.36],[17.4,h,10,.5],[16,h,10.6,.47],[15,h,10,.18]] :
        [[f,23,5,.39],[f,21,5.4,.46],[f+.4,20.4,4.8,.4],[f+.6,20.5,4,.17]],5);
    }
    sweep(elbow,[4,0x825448],right ? [[14,33,8,.6],[14.5,34,10,.7],[16,33.6,10.3,.36]] :
      [[-11,24,5,.65],[-10,23,6,.58],[-10,22,6,.24]],6);

    // Стёганая пелерина с фигурным наплечником.
    sweep([spine,arm,.4],j => j===1 ? trim : night,[
      [s*8,37,0,3.5,4.5],[s*8,38,0,4.4,5.1],[s*7.8,38.6,0,4.45,5.2],
      [s*7,41,0,4.7,5.3],[s*6,43,0,3.8,4],[s*5,44,0,.4],
    ],12,identity,[0,0,1],() => [0,1,0]);
    sweep([spine,arm,.4],gold,[[s*6,39,4.7,.06],[s*7.7,40.5,5.25,.95,.4],
      [s*8.6,42,4.8,.12]],4);
    if(tier>=2) {
      sweep(spine,gold,[[s*6,39,4,.3],[s*9,42,3,2,1.4],[s*11,45,2,1.2],[s*12,48,1,.05]],6);
      sweep(spine,cyan,[[s*8,41,4,.1],[s*10,44,3.6,1],[s*11,47,2,.05]],5);
    }
    if(tier>=3) for(let i=0;i<3;i++) {
      const y=42-3*i;
      sweep(train,i===1 ? gold : silk,[[s*7,y,-4,.4],[s*11,y-1,-6,2,.9],
        [s*15,y-i,-8,1.4,.7],[s*(17+i),y+3-i,-10,.06]],6);
    }
  }

  // Лицо, поля и тулья в одной наклонной системе координат.
  const tilt=.71;
  const mask = ([x,y,z]: Point): Point => [x,49+y*cos(tilt)+z*sin(tilt),1+z*cos(tilt)-y*sin(tilt)];
  sweep(spine,skin,[[0,41,0,3],[0,47,1,2.9]]);
  sweep(head,hair,[[0,-6,-1,2],[0,-3,-1,4.6],[0,1,-1,5],[0,5,-1,3]],14,mask);
  // Скулы, впадины глазниц и надбровные дуги сформированы на общей сетке.
  const face = [
    [-4.6,1.7,3.2,0],[-3.4,3,3.4,-.14],[-2,3.53,3.38,-.24],
    [-1.1,3.87,3.5,.19],[-.65,3.91,3.5,.26],[.12,3.82,3.44,-.38],
    [.78,3.97,3.6,.15],[1.45,3.98,3.56,.04],[3.9,3.65,3,0],
  ] as const;
  surface(24,face.length-1,true,(u,j) => {
    const [y,w,d,relief]=face[j]!, a=tau*u, x=w*sin(a);
    const cheek=max(0,cos(a))*sin(2*a)**2;
    return [mask([x,y,1+d*cos(a)+relief*cheek]),head];
  },skin);
  const shadow: Finish = [2,0x793f35], warm: Finish = [2,0xe29b73];
  sweep(head,warm,[[0,-1.93,4.36,.26],[0,-1.55,5.08,.61,.8],
    [0,-1.17,5.16,.65,.95],[0,.2,4.57,.43,.63],[0,1.16,4.2,.53]],10,mask,
    [0,0,1],() => [0,1,0]);
  sweep(head,shadow,[[0,-3.04,5,.06],[0,-2.83,5.17,1.24,.23],[0,-2.67,5,.06]],8,mask);
  const whiskers = (j: number): Binding => [head,beard,min(1,j/3)];
  sweep(whiskers,hair,[[0,-2,3,3.2,1.2],[0,-4,3.3,3.7,2],[0,-7,3,3,1.75],
    [-.4,-10,2.2,2,1],[-1,-13,1,.08]],14,mask);
  for(const s of [-1,1]) {
    const feature = (paint: Finish, path: Section[]) => sweep(head,paint,path,8,mask);
    feature(warm,[[s*.52,-1.86,4.65,.17],[s*.68,-1.61,4.84,.38],[s*.61,-1.29,4.67,.17]]);
    feature(shadow,[[s*.8,-.25,4.36,.035],[s*1.65,-.48,4.12,.12],[s*2.95,-.16,3.55,.03]]);
    feature(ink,[[s*.6,0,4.34,.06],[s*1.62,.1,4.08,.48,.41],[s*2.95,.32,3.44,.04]]);
    feature([2,0xe4d6bb,.14],[[s*.82,.02,4.48,.035],[s*1.62,.08,4.37,.28,.22],[s*2.6,.22,3.85,.03]]);
    feature([7,0x239ca8,.36],[[s*1.6,-.19,4.52,.04],[s*1.6,.08,4.55,.26,.14],[s*1.6,.34,4.5,.04]]);
    feature(ink,[[s*1.6,-.12,4.66,.025],[s*1.6,.08,4.69,.12,.06],[s*1.6,.28,4.65,.025]]);
    feature(ice,[[s*1.6-.08,.1,4.74,.02],[s*1.6-.08,.17,4.75,.066],[s*1.6-.08,.24,4.74,.02]]);
    feature(silver,[[s*.35,.46,4.6,.2],[s*1.4,.85,4.5,.51],[s*2.6,1.18,4,.44],[s*4,1.15,3,.04]]);
    feature(hair,[[s*3.8,2,1,1,2],[s*4,0,1,1.2,2.1],[s*4,-3,1.6,1,1.7],[s*3,-6,2,.07]]);
    feature(silver,[[s*.1,-1.9,4.7,.43],[s*1.3,-2.15,5,.84],[s*2.8,-3,4.6,.61],[s*3.4,-4.4,4,.06]]);
    for(let i=0;i<3;i++) {
      const x=s*(.55+i*1.1), y=-12.6+i*1.7+.43*s;
      sweep(whiskers,i===1 ? [3,0x98a5bf] : silver,[[x,-3.28,4.52,.55],[x,-5,4.6-i*.32,.94],
        [x*.9+.35,-7,4.2-i*.31,.72],[x*.5-.3,y+1,3,.46],[x*.5-.9,y,2.4,.04]],6,mask);
      sweep(whiskers,[3,0xdbe1e6],[[x,-3.6,5.16-i*.28,.03],[x+.19,-5,5.48-i*.32,.14],
        [x*.9+.35,-7,4.9-i*.31,.11],[x*.5-.32,y+.87,3.42,.02]],4,mask);
    }
  }

  const brim = [[4,3.3],[9,3.1],[12.8,3.25],[13,3.75],[12.6,4.1],[10,4.25],[6,4.6]] as const;
  surface(40,brim.length-1,true,(u,j) => {
    const [r,h] = brim[j]!, a = tau*u;
    const wave = (.85*sin(3*a+.6)-.65*sin(a)+.9*cos(a))*(r/13)**2;
    return [mask([r*sin(a),h+wave,.84*r*cos(a)]),head];
  },j => j===2 || j===3 ? trim : j<2 ? night : blue);
  sweep(j => [head,tip,min(1,max(0,(j-6)/3))],
    j => j===1 || j===3 || j>=11 ? trim : j===2 ? night : blue,[
      [0,3.6,0,7.8,7],[0,4.7,0,7.5,6.8],[0,5.1,0,7.35,6.65],
      [-.15,7,0,6.9,6.2],[-.2,7.4,0,6.85,6.15],[-.7,9,0,6.3,5.6],
      [-1.4,10,0,6.45,5.45],[-2.2,12,0,5.3,4.7],[-4.5,14.4,0,4.2,3.6],
      [-7.4,15.2,0,3.2,2.7],[-10,14.6,0,2.25],[-12.6,12.7,0,1.3],
      [-14,10.6,0,.8],[-14,9,0,.04],
    ],22,mask,[0,0,1],j => {
    const bend = [0,0,0,0,0,.08,.2,.48,.96,1.52,1.99,2.38,2.73,3][j]!;
    return [-sin(bend),cos(bend),0];
  });
  // Звёздная вышивка на околыше.
  for(const s of [-1,1]) for(let i=1;i<=5;i++) {
    const a=s*(.22+i*.34);
    const star = (y: number,r: number,w: number): Section =>
      [r*sin(a)-.1,y,(r-.65)*cos(a),w];
    sweep(head,i%2 ? gold : silk,[star(5.2,7.44,.035),star(6.1,7.35,.48),star(7,7.21,.035)],4,mask);
  }
  sweep(head,gold,[[0,3.7,7,.05],[0,6.2,6.75,2.5,1],[0,9,6,.05]],4,mask);
  sweep(head,cyan,[[0,4.5,7.7,.05],[0,6.2,7.55,1.45,.8],[0,8,7,.05]],4,mask);
  if(tier>=4) for(const s of [-1,1]) {
    sweep(head,gold,[[s*4,5,4,.3],[s*7,7,3,1.5],[s*9,10,2,1.15],[s*9,14,2,.08]],7,mask);
    sweep(head,cyan,[[s*9,11,2,.08],[s*9,14,2,1.3],[s*9,17,2,.06]],6,mask);
  }

  // Древко наклоняется вокруг хвата. Раздвоенная оправа охватывает светящийся камень.
  const grip = ([x,y,z]: Point): Point => [16+x,32+y,9+z];
  sweep(staff,j => [1,3,5,7,9,10].includes(j) ? bronze : j===6 ? ink : [4,0x714459],[
    [0,-27,0,.6],[0,-26,0,1.55],[0,-24,0,1.35],[0,-6,0,1],
    [0,-5,0,1.45],[0,-4,0,1],[0,-3,0,1],[0,4,0,1],[0,5,0,1.5],[0,15,0,1.15],
    [0,17,0,1.9],[0,19,0,2.1],[0,21,0,.4],
  ],10,grip);
  sweep(staff,cyan,[[0,-30,0,.05],[0,-27,0,1.7],[0,-25,0,.45]],6,grip);
  // Витая инкрустация сужается вместе с древком под оправой.
  for (const phase of [0,PI]) {
    surface(1,24,false,(u,j) => {
      const t=j/24, a=phase+tau*2*t+.28*u, r=1.57-.35*t;
      return [grip([r*sin(a),5+10*t,r*cos(a)]),staff];
    },trim);
  }
  for(const s of [-1,1]) {
    sweep(staff,j => j===1 ? bronze : trim,[[s*.6,18,1,.25],[s*3.3,20,1.6,.64],
      [s*4.8,22,1.65,.48],[s*4,24,1.3,.07]],6,grip);
    sweep(staff,cyan,[[s*3,19,2,.03],[s*3.4,20,2.1,.49],[s*4,21,2,.03]],5,grip);
    sweep(staff,j => j===2 ? night : gold,[[0,17,0,.65],[s*3,19,0,1.8,1.3],
      [s*6,22,0,1.55],[s*7.1,25,0,1.45],[s*7.4,28,0,1.05],[s*6.6,31,0,.6],[s*5,33,0,.04]],8,grip);
    sweep(staff,cyan,[[s*4,21,1,.04],[s*6.7,24,1.2,.82],[s*7.4,28,1,.04]],5,grip);
  }
  sweep(jewel,cyan,[[0,20,0,.05],[0,26,0,4.4],[0,29,0,4],[0,36,0,.05]],6,grip);
  sweep(jewel,ice,[[0,24,3,.04],[0,27,4.2,1.5,.7],[0,33,1.8,.04]],5,grip);
  sweep(jewel,ice,[[0,37,0,.04],[0,38.5,0,1.3],[0,40,0,.04]],6,grip);

  function pose(time: number, walk: number, run: number, action: number) {
    const angles = new Float32Array(3*bones.length);
    const turn = (id: number, x: number, y=0, z=0) => {
      angles[id*3]=x;
      angles[id*3+1]=y;
      angles[id*3+2]=z;
    };
    const breath = sin(time*2.7), step = sin(walk)*run, sway = cos(walk)*run;
    turn(root,0,.09*step,.045*sway);
    turn(spine,.025*breath+.16*run-.12*action,-.21*step-.28*action,-.07*sway);
    turn(head,-.03*breath-.11*run-.08*action,.11*step+.25*action,.035*sin(time*1.6));
    const lag=sin(walk-.65)*run;
    turn(beard,.043*sin(time*2.7-.5)+.12*run+.08*action,.08*sway,.1*lag);
    turn(tip,.09*sin(time*3),.1*step,.13*breath+.17*sway);
    turn(train,.16+.42*run+.05*sin(time*2.7-.9)+.06*step*sway,.13*sway,.08*lag);
    for(const {s,thigh,knee,arm,elbow,skirt} of limbs) {
      const lift=max(0,s*sway);
      turn(thigh,-s*step*.57-.34*lift);
      turn(knee,.76*lift);
      turn(skirt,-s*.34*step-.12*lift+.04*sin(time*3+s),.07*step,s*(.04+.11*run));
      if(s>0) {
        turn(arm,.16*step-.45*action,.38*action,.08+.27*action);
        turn(elbow,-.16*step-.31*action+.035*breath);
      } else {
        turn(arm,-.46*step-.52*action,0,-.08-.48*action);
        turn(elbow,-.12-.29*lift-.6*action);
      }
    }
    turn(staff,.12*step+1.12*action-.11*run,.12*breath,-.4-.04*breath-.74*action);
    turn(jewel,0,.35*sin(time*2)+action);
    return angles;
  }
  return { vertices: new Float32Array(data), indices: new Uint16Array(faces), bones, pose };
}
