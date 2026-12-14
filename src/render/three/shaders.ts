export const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 center;
layout(location=3) in vec3 radius;
layout(location=4) in vec3 angles;
layout(location=5) in vec4 tint;
uniform vec2 extent;
uniform vec2 sunExtent;
uniform bool shadowPass;
out vec3 localPos;
out vec3 worldNormal;
out vec4 material;
out vec3 shadowCoord;
mat2 rot(float a) { float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
vec3 orient(vec3 v) {
  v.xy=rot(angles.z)*v.xy;
  v.yz=rot(angles.y)*v.yz;
  v.zx=rot(angles.x)*v.zx;
  return v;
}
void main() {
  vec3 p=center+orient(position*radius);
  localPos=p;
  worldNormal=normalize(orient(normal/max(radius,vec3(.001))));
  material=tint;
  vec3 sun=vec3((p.xz+vec2(.65,.55)*p.y)/sunExtent, -p.y/512.);
  shadowCoord=sun*.5+.5;
  gl_Position=shadowPass ? vec4(sun,1.) :
    vec4(p.x/extent.x,(p.y*.66913-p.z*.743145-14.)/extent.y, -(p.y*.743145+p.z*.66913)/4096.,1.);
}`;

export const depth = `#version 300 es
precision highp float;
void main() {}`;

export const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 localPos;
in vec3 worldNormal;
in vec4 material;
in vec3 shadowCoord;
uniform sampler2DShadow sunMap;
uniform vec2 origin;
uniform vec2 extent;
uniform vec3 ground;
uniform vec3 mist;
uniform float time;
uniform vec4 lamps[6];
uniform bool meadow;
out vec4 pixel;

float hash(vec2 p) {
  vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Сколы по краям плит, тёмные швы и светлая фаска с лунной стороны.
vec3 stone(vec2 tile, float grain, float wear) {
  float id=hash(floor(tile));
  vec2 q=fract(tile)-.5;
  vec2 border=(.5-abs(q))*vec2(24.,16.);
  float seam=min(min(border.x,border.y),.69*(border.x+border.y)-.92);
  seam+=wear*2.1-.98;
  float bevel=1.-smoothstep(.6,2.,seam);
  float side=border.x<border.y?q.x:q.y;
  vec3 slab=mix(vec3(.145,.185,.24),vec3(.31,.325,.34),id);
  slab*=.73+.54*grain-.38*sign(side)*bevel;
  return mix(vec3(.052,.09,.107),slab,smoothstep(-.12,.88,seam));
}

vec3 clearing(vec2 uv, float cloud) {
  float moss=noise(uv*.029);
  float wear=noise(uv*.17);
  float flecks=hash(floor(uv*.9));
  float grain=wear*.63+flecks*.37;
  float leaves=noise(vec2(uv.x*.59+uv.y*.12,uv.y*.245)+vec2(moss*8.,wear));
  vec3 turf=mix(vec3(.047,.088,.135),vec3(.097,.254,.215),smoothstep(.12,.86,moss));
  turf+=vec3(.14,.14,.053)*smoothstep(.54,.94,leaves)*(.35+moss);
  turf*=.66+.6*grain+.21*leaves;

  float r=length(uv);
  float path=uv.x+sin(uv.y*.013)*47.+sin(uv.y*.031)*8.;
  float bank=abs(path)+(wear-.5)*8.+(moss-.5)*24.;
  if(bank<48.) {
    vec2 paving=vec2(uv.x,uv.y+sin(uv.x*.035)*3.)/vec2(24.,16.);
    paving.x+=hash(vec2(floor(paving.y),1.));
    vec3 road=stone(paving,grain,wear)*vec3(.93,.88,.86);
    turf=mix(turf,road,(1.-smoothstep(20.,48.,bank))*(1.-.7*smoothstep(.57,.84,moss)));
  }
  turf*=.73+.46*smoothstep(.27,.72,cloud);
  if(r>110.) return turf;

  // Кольцо из клинчатых камней и восемь инкрустированных звёзд.
  float a=atan(uv.y,uv.x+.0001)/6.2831853;
  float band=abs(r-91.);
  vec3 rim=stone(vec2(a*32.,(r-79.)/24.),grain,wear);
  turf=mix(turf,rim,1.-smoothstep(11.,13.,band+wear));
  float arc=abs(fract(a*8.+.5)-.5)*71.;
  float diamond=abs(arc*.86+band-7.);
  float line=min(abs(band-8.),diamond);
  float marks=abs(fract(a*64.+.5)-.5)*8.;
  float etch=min(line,max(abs(marks-1.6),band-2.7)+(1.-step(15.,arc))*4.);
  float ink=1.-smoothstep(.22,1.04,etch);
  float halo=1./(1.+etch*etch*.29);
  vec3 rune=mix(vec3(.12,.67,.73),vec3(1.,.61,.21),1.-smoothstep(5.,9.,arc));
  return turf+rune*(ink*.66+halo*.32)*(.64+.55*wear);
}

float lightMask() {
  vec3 sc=shadowCoord;
  sc.z-=.002;
  vec2 d=.58/vec2(textureSize(sunMap,0));
  return .25*(texture(sunMap,sc+vec3(d,0)) + texture(sunMap,sc-vec3(d,0))
              +texture(sunMap,sc+vec3(d.x,-d.y,0))+texture(sunMap,sc+vec3(-d.x,d.y,0)));
}
void main() {
  vec3 p=localPos;
  vec2 uv=origin+p.xz;
  vec3 n=normalize(worldNormal);
  vec3 albedo=material.rgb;
  bool land=material.a<0.;
  float cloud=noise(uv*.008+time*vec2(.013,.006));
  if(land && meadow) {
    albedo=clearing(uv,cloud);
  } else if(land) {
    float patchiness=noise(uv*.017)*.52+noise(uv*.055)*.29+noise(uv*.29)*.19;
    float gravel=hash(floor(uv*.7));
    albedo=ground*(.52+patchiness*.93+.17*gravel);
    albedo+=vec3(.074,.042,.022)*smoothstep(.48,.75,patchiness);
    albedo*=1.-.2*smoothstep(.57,.74,cloud);
    float lane=abs(uv.x+sin(uv.y*.013)*47.+sin(uv.y*.031)*8.);
    float dirt=1.-smoothstep(24.,62.,lane+patchiness*31.);
    albedo=mix(albedo,albedo*.56+vec3(.135,.083,.061)*(.6+gravel),dirt);
    float r=length(uv);
    float angle=atan(uv.y,uv.x);
    float runes=step(.24,sin(angle*36.))*step(.5,sin(angle*12.));
    float cut=min(abs(r-86.),abs(r-98.));
    float seal=max(1.-smoothstep(.3,1.4,cut),runes*(1.-smoothstep(2.,3.,abs(r-92.))));
    albedo+=vec3(.14,.28,.29)*seal*smoothstep(.25,.55,patchiness);
  }
  vec3 sunDir=normalize(vec3(-.65,1.,-.55));
  float sun=lightMask()*max(0.,dot(n,sunDir));
  vec3 viewDir=vec3(0.,.743145,.66913);
  float edge=pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
  vec3 col=albedo*(vec3(.38,.41,.54)+vec3(.69,.85,1.05)*sun+.14*n.y);
  col+=mist*edge*(land ? .02 : .43);
  vec3 toHero=vec3(0.,65.,28.)-p;
  float warmth=1./(1.+dot(toHero,toHero)/9200.);
  col+=(albedo+vec3(.17,.11,.06))*vec3(1.,.72,.34)*warmth*(.32+.88*max(dot(n,normalize(toHero)),0.))*(land ? .6 : 1.);
  for (int i=0;i<6;i++) {
    if(lamps[i].z==0.) break;
    vec2 d=p.xz-lamps[i].xy;
    col+=vec3(1.,.48,.13)*lamps[i].z*pow(max(0.,1.-dot(d,d)/5200.),3.)*.28;
    if(meadow) {
      d.y=d.y*.743145-(p.y-lamps[i].w)*.66913;
      col+=vec3(1.,.44,.08)*lamps[i].z*.64/(1.+dot(d,d)*.012);
    }
  }
  float glow=clamp(material.a,0.,1.);
  col=mix(col,albedo*1.22,glow);
  if(meadow) {
    // Подсветка контура со стороны луны и мягкая тень у ног.
    float contact=exp(-dot(p.xz,p.xz*vec2(.004,.009)));
    if(land) col*=1.-.54*contact;
    else col+=vec3(.22,.48,.62)*edge*max(0.,dot(n,sunDir))*(1.-glow);
    // Переход на светах сохраняет оттенки лица и золотой отделки.
    vec3 hot=max(col-.62,vec3(0.));
    col+=hot/(1.+hot*2.5)-hot;
  }
  float horizon=smoothstep(.1,1.35,-p.z*.743145/extent.y);
  float fade=smoothstep(.24,1.55,length(p.xz*vec2(1.,.743145)/extent));
  col=mix(col,mist,.08*cloud+(.18+.35*cloud)*horizon);
  if(meadow) {
    float ray=uv.x-(uv.y-p.y*.9)*.54;
    float shafts=noise(vec2(ray*.016,time*.022));
    col+=vec3(.12,.21,.27)*smoothstep(.46,.93,shafts)*(.13+.87*horizon)*cloud;
  }
  col*=1.-fade*(.46-.18*glow);
  col=pow(max(col,vec3(0.)),vec3(.94));
  pixel=vec4(col,1.);
}`;
