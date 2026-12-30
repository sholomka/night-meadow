export const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 center;
layout(location=3) in vec3 radius;
layout(location=4) in vec3 angles;
layout(location=5) in vec4 tint;
layout(location=6) in vec3 uvLayer;
layout(location=7) in vec2 pigment;
layout(location=8) in vec3 joints;
layout(location=9) in vec3 smileOffset;
layout(location=10) in vec3 focusOffset;
uniform bool skinned;
uniform highp sampler2D poses;
uniform int firstRow;
vec4 entry(int column) {
  return texelFetch(poses,ivec2(column,firstRow+gl_InstanceID),0);
}
mat4 bone(float index) {
  int i=3+int(index)*4;
  return mat4(entry(i),entry(i+1),entry(i+2),entry(i+3));
}
out vec3 texCoord;
flat out float dissolve;
uniform vec2 extent;
uniform vec2 sunExtent;
uniform vec2 shadowOffset;
uniform bool shadowPass;
uniform bool reflected;
uniform bool foliage;
uniform float time;
out vec3 surface;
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
  vec3 p;
  // У статических мешей вместо координат ткани передаём полуразмеры.
  texCoord=skinned ? uvLayer : radius;
  dissolve=0.;
  if(skinned) {
    vec4 actor=entry(0);
    vec2 facing=entry(1).xy;
    mat4 skin=bone(joints.x);
    if(joints.z>0.) skin=skin*(1.-joints.z)+bone(joints.y)*joints.z;
    vec2 expression=entry(1).zw;
    vec3 point=position;
    if(uvLayer.z>8.5) point+=smileOffset*expression.x*(1.-expression.y)+focusOffset*expression.y;
    if(uvLayer.z==7.) point+=focusOffset*smoothstep(.48,1.,expression.y);
    p=(skin*vec4(point,1.)).xyz;
    vec3 n=mat3(skin)*normal;
    p.x*=facing.x;
    n.x*=facing.x;
    p.zx=rot(facing.y)*p.zx;
    n.zx=rot(facing.y)*n.zx;
    vec4 motion=entry(2);
    if(any(notEqual(motion.xy,vec2(0.)))) {
      mat2 pitch=rot(motion.x), roll=rot(motion.y);
      p.xy=roll*p.xy;
      n.xy=roll*n.xy;
      p.yz=pitch*p.yz;
      n.yz=pitch*n.yz;
    }
    p.y+=motion.z;
    dissolve=motion.w;
    p=p*actor.z+vec3(actor.x,0.,actor.y);
    worldNormal=normalize(n);
    surface=position;
    uint rgb=uint(pigment.x);
    vec3 base=vec3(rgb>>16u,(rgb>>8u)&255u,rgb&255u)/255.;
    material=vec4(mix(base,vec3(1.,.86,.75),actor.w),pigment.y);
  } else {
    p=center+orient(position*radius);
    surface=position*radius;
    if(foliage) {
      float wind=sin(time*1.65+p.y*.052+angles.x);
      p.x+=wind*(.5+.45*position.y)*radius.x*.07;
    }
    worldNormal=normalize(orient(normal/max(radius,vec3(.001))));
    material=tint;
  }
  localPos=p;
  vec3 sun=vec3((p.xz+shadowOffset+vec2(.65,.55)*p.y)/sunExtent, -p.y/512.);
  shadowCoord=sun*.5+.5;
  if(reflected) p.y=-p.y;
  gl_Position=shadowPass ? vec4(sun,1.) :
    vec4(p.x/extent.x,(p.y*.66913-p.z*.743145-14.)/extent.y, -(p.y*.743145+p.z*.66913)/4096.,1.);
}`;

// Шум в координатах модели одинаков для тени, отражения и основного прохода.
const erosion = `
flat in float dissolve;
in vec3 surface;
void erode() {
  if(dissolve>0.) {
    vec3 q=fract(floor(surface*1.6)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    if(fract((q.x+q.y)*q.z)<dissolve) discard;
  }
}`;

export const depth = `#version 300 es
precision highp float;
${erosion}
void main() { erode(); }`;

// В отражении достаточно силуэтов, цвета и свечения без повторного расчёта освещения.
export const mirror = `#version 300 es
precision highp float;
${erosion}
in vec3 localPos;
in vec3 worldNormal;
in vec4 material;
out vec4 pixel;
void main() {
  if(material.a<0. || localPos.y<0.) discard;
  erode();
  float light=max(0.,dot(normalize(worldNormal),normalize(vec3(-.65,1.,-.55))));
  pixel=vec4(material.rgb*(.46+.47*light+material.a),1.);
}`;

export const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 localPos;
${erosion}
uniform bool foliage;
in vec3 worldNormal;
in vec4 material;
in vec3 shadowCoord;
uniform sampler2DShadow sunMap;
uniform highp sampler2DArray fabrics;
uniform highp sampler2D avatarMap;
uniform highp sampler2DArray terrain;
uniform sampler2D reflection;
uniform bool detailed;
uniform bool ultra;
uniform float flood;
uniform bool skinned;
in vec3 texCoord;
uniform vec2 origin;
uniform vec2 extent;
uniform vec3 ground;
uniform vec3 mist;
uniform float time;
uniform vec4 lamps[6];
uniform vec3 flameTint;
uniform vec4 spells[6];
uniform int spellCount;
uniform bool meadow;
uniform bool trail;
uniform bool timber;
uniform bool masonry;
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
// Цвета из палитры story-land. Сравнение до освещения, с допуском на интерполяцию.
bool pigmentIs(vec3 rgb) {
  return all(lessThan(abs(material.rgb*255.-rgb),vec3(.5)));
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
  float leaves=noise(vec2(uv.x*.81+uv.y*.12,uv.y*.38)+vec2(moss*6.,wear));
  vec3 turf=mix(vec3(.084,.082,.08),vec3(.105,.235,.16),smoothstep(.08,.81,moss));
  turf+=vec3(.115,.104,.041)*smoothstep(.46,.93,leaves)*(.35+moss);
  turf*=.66+.6*grain+.21*leaves;

  float r=length(uv);
  float path=uv.x+sin(uv.y*.013)*47.+sin(uv.y*.031)*8.;
  float bank=abs(path)+(wear-.5)*12.+(moss-.5)*30.;
  if(bank<48.) {
    vec2 paving=(uv+vec2(moss*3.,sin(uv.x*.035)*3.)+wear*1.3)/vec2(24.,16.);
    paving.x+=hash(vec2(floor(paving.y),1.));
    paving.x*=.8+.46*hash(vec2(floor(paving.y),2.));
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
  return turf+rune*(ink*.6+halo*.24)*(.38+.7*wear);
}

float lightMask() {
  vec3 sc=shadowCoord;
  sc.z-=.002;
  vec2 d=(detailed?.87:.58)/vec2(textureSize(sunMap,0));
  float mask=.25*(texture(sunMap,sc+vec3(d,0)) + texture(sunMap,sc-vec3(d,0))
              +texture(sunMap,sc+vec3(d.x,-d.y,0))+texture(sunMap,sc+vec3(-d.x,d.y,0)));
  if(detailed && material.a<0.) {
    vec3 dx=vec3(d.x*2.,0.,0.), dy=vec3(0.,d.y*2.,0.);
    float fringe=texture(sunMap,sc+dx)+texture(sunMap,sc-dx)+texture(sunMap,sc+dy)+texture(sunMap,sc-dy);
    mask=mask*.6+fringe*.1;
  }
  return mask;
}
// Русло проходит сбоку от стартового круга. Шум берегов привязан к миру.
float shore(vec2 uv) {
  float bend=uv.x+sin(uv.y*.011)*44.+sin(uv.y*.028)*13.;
  float stream=abs(mod(bend+103.,590.)-295.)/116.;
  float bank=noise(uv*.017)*.32+noise(uv*.069)*.125+noise(uv*.23)*.04;
  float channel=stream+bank+flood-.57;
  return max(channel,(119.-length(uv))*.055);
}

// Несколько срезов вдоль луча камеры. Низкая дымка огибает верхушки и рассеивается у героя.
float valleyMist(vec2 uv,float height) {
  vec2 drift=time*vec2(.024,-.009);
  float density=0.;
  for(int i=0;i<3;i++) {
    float h=9.+float(i)*17.;
    vec2 sampleAt=uv+vec2(0.,(h-height)*.9004);
    float fog=noise(sampleAt*vec2(.008,.016)+drift+float(i)*4.37);
    density+=smoothstep(.38,.88,fog)*smoothstep(-9.,9.,h-height)*(1.-h*.014);
  }
  return density;
}

void main() {
  erode();
  vec3 p=localPos;
  vec2 uv=origin+p.xz;
  vec3 n=normalize(worldNormal);
  vec3 albedo=material.rgb;
  bool land=material.a<0.;
  bool story=flood<0.;
  float water=0.;
  vec2 ripple=vec2(0.);
  float damp=0.;
  float gloss=0.;
  float cloud=noise(uv*.008+time*vec2(.013,.006));
  if(skinned) {
    vec4 sampleValue=texCoord.z>8.5 ? texture(avatarMap,texCoord.xy) : texture(fabrics,texCoord);
    albedo*=sampleValue.rgb*1.16;
    gloss=1.-sampleValue.a;
  } else if(land && meadow) {
    albedo=clearing(uv,cloud);
    // Уклон поверхности камня меняет отражение лунного света в мокрых местах.
    float wet=noise(uv*.041);
    vec2 slope=vec2(noise(uv*.21),noise(uv.yx*.34))-.5;
    n=normalize(vec3(slope.x*.64,1.,slope.y*.43));
    gloss=smoothstep(.47,.78,wet)*.21;
  } else if(story && foliage) {
    float leaf=noise(surface.xz*.52+surface.y*.23);
    float tips=smoothstep(-.7,.85,surface.y/texCoord.y);
    albedo*=mix(vec3(.48,.62,.68),vec3(1.28,1.14,.79),tips)*(.76+.54*leaf);
    gloss=.15+.24*leaf;
  } else if(meadow && foliage) {
    float detail=noise(surface.xz*.58+surface.y*.16);
    albedo*=.77+.53*detail;
    gloss=.27;
  } else if(story && (timber || (masonry && (pigmentIs(vec3(89,54,56)) ||
             pigmentIs(vec3(152,72,44)) || pigmentIs(vec3(136,80,54)))))) {
    // Волокна идут вдоль длинной оси балки и поворачиваются с крышкой сундука.
    vec2 board=texCoord.x>texCoord.y ? vec2(surface.z+surface.y,surface.x)
                                     : vec2(surface.x+surface.z,surface.y);
    float warp=noise(board*vec2(.13,.043));
    float grain=noise(vec2(board.x*.83+warp*2.,board.y*.09));
    albedo*=.58+.42*warp+.52*grain;
    if(!timber) albedo*=.62+.38*smoothstep(0.,1.1,abs(fract(board.x/8.+.5)-.5)*8.);
    gloss=.09+.18*grain;
  } else if(story && masonry && material.a==0. && pigmentIs(vec3(231,164,70))) {
    float tarnish=noise(surface.xz*.38+surface.y*.21);
    albedo=mix(albedo,vec3(.17,.31,.24),.65*smoothstep(.64,.89,tarnish));
    gloss=.94-.46*tarnish;
  } else if(timber) {
    float grain=noise(vec2(surface.x+surface.z,surface.y*.14));
    albedo*=1.+(grain-.5)*.94;
  } else if(story && masonry && pigmentIs(vec3(24,84,108))) {
    // У берега дно виднее, а короткие волны ловят свет неба.
    vec2 inset=texCoord.xz-abs(surface.xz);
    float bank=min(inset.x,inset.y)+noise(uv*.088)*10.-4.;
    float depth=smoothstep(0.,37.,bank);
    vec2 waves=uv*vec2(.045,.15);
    waves.y+=.58*sin(waves.x*1.8+time*.74);
    ripple=vec2(noise(waves+time*.32),noise(waves*1.69-time*.43))-.5;
    if(detailed) {
      // Затухающие кольца от капель. Радиус не пересекает границы ячейки.
      vec2 cell=uv/38.;
      float seed=hash(floor(cell));
      vec2 delta=fract(cell)-.5+(vec2(seed,fract(seed*17.))-.5)*.24;
      float age=fract(time*.89+seed);
      float ring=length(delta)-age*.36;
      ripple+=delta*(1.-age)*3.*(1.-smoothstep(.0,.04,abs(ring)));
    }
    n=normalize(vec3(.48*ripple.x,1.,.51*ripple.y));
    float foam=1.-smoothstep(.4,2.7,abs(bank-4.+ripple.x*6.));
    vec3 gravel=texture(terrain,vec3(uv/85.,2.)).rgb;
    albedo=mix(vec3(.09,.37,.35)*(.44+gravel),vec3(.018,.09,.14),depth)*(.95+.4*ripple.x);
    albedo+=vec3(.29,.43,.42)*foam*(.46+ripple.y);
    water=.48+.42*depth;
    gloss=.72;
  } else if(trail && masonry && !land && material.a==0. && p.y>.4 && p.y<1.2) {
    vec4 dust=texture(terrain,vec3(uv/115.,1.));
    float grit=noise(uv*.12);
    albedo=mix(material.rgb,vec3(.39,.30,.21),.55)*(.42+dust.r*1.1+grit*.31);
    gloss=.06+.22*smoothstep(.57,.81,grit);
  } else if(story && masonry && !land && material.a==0. && n.y>.99 && p.y>.44 && p.y<1.) {
    // Доски моста привязаны к настилу, камни на стыках дорог — к миру.
    if(texCoord.x>35. && texCoord.z<9.) {
      float grain=noise(surface.xz*vec2(.048,.64)+material.r*17.);
      albedo*=.64+.47*grain;
      gloss=.12;
    } else {
      vec4 grit=texture(terrain,vec3(uv/97.,2.));
      float wear=noise(uv*.083);
      vec2 tile=(uv+vec2(wear,grit.a)*2.6+vec2(4.,-3.)*noise(uv*.032))/vec2(23.,16.);
      float row=hash(vec2(floor(tile.y),7.));
      tile.x=tile.x*(.81+.4*row)+row;
      vec3 slab=stone(tile,grit.r,wear);
      albedo=slab*(.54+material.rgb*1.32)+material.rgb*.09;
      gloss=.04+.17*smoothstep(.43,.78,wear);
    }
  } else if(masonry && !land && material.a==0.) {
    // Проекция по трём осям сохраняет рисунок трещин на своде и боковых гранях.
    vec3 weights=n*n;
    vec3 pos=vec3(uv.x,p.y,uv.y)/93.;
    vec4 stonework=texture(terrain,vec3(pos.zy,2.))*weights.x
                  +texture(terrain,vec3(pos.xz,2.))*weights.y
                  +texture(terrain,vec3(pos.xy,2.))*weights.z;
    float lichen=noise(uv*.12+p.y*.08);
    albedo*=clamp(.79+(stonework.r-.5)*1.95+.19*lichen,.38,1.32);
    albedo=mix(albedo,ground*.75,smoothstep(.57,.84,lichen)*.58*max(n.y,0.));
    gloss=.15;
  } else if(meadow && !land) {
    gloss=smoothstep(.45,.9,albedo.r)*smoothstep(.1,.45,albedo.r-albedo.b)*.52;
  } else if(story && land) {
    float soil=noise(uv*.017)*.68+noise(uv*.079)*.32;
    damp=smoothstep(.48,.75,soil);
    albedo=ground*(.71+.53*soil);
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
  if(land) {
    float bank=story ? 1. : shore(uv);
    water=1.-smoothstep(.447,.54,bank);
    float track=abs(uv.x+sin(uv.y*.013)*47.+sin(uv.y*.031)*8.);
    float paving=max(1.-smoothstep(19.,48.,track),1.-smoothstep(10.,15.,abs(length(uv)-91.)));
    if(flood<0.) paving=flood < -1.5 ? 1. : 0.;
    float grass=smoothstep(.29,.64,noise(uv*.029))*(1.-paving);
    vec2 st=uv/141.;
    vec4 texel=mix(texture(terrain,vec3(st,1.)),texture(terrain,vec3(st,0.)),grass);
    texel=mix(texel,texture(terrain,vec3(st*1.45,2.)),paving);
    albedo*=mix(vec3(1.),texel.rgb*2.,.84);
    vec2 slope=vec2(dFdx(texel.a),-dFdy(texel.a));
    n=normalize(n+vec3(slope.x,0.,slope.y)*1.5);
    float wet=story ? damp : 1.-smoothstep(.51,.68,bank);
    albedo*=1.-wet*.34;
    gloss+=wet*.37;
    if(ultra) {
      // Второй масштаб разбивает повтор плиток. По краям влажных впадин блестит роса.
      vec4 moss=texture(terrain,vec3(vec2(uv.x-uv.y,uv.x+uv.y)/83.,0.));
      float tuft=grass*smoothstep(.35,.76,moss.a+.28*(cloud-.5));
      albedo=mix(albedo,albedo*vec3(.85,1.34,.83)+vec3(.05,.06,.012),tuft);
      vec2 relief=vec2(dFdx(moss.a),-dFdy(moss.a));
      n=normalize(n+vec3(relief.x,0.,relief.y)*tuft*1.8);
      gloss+=.26*wet*smoothstep(.52,.75,texel.a);
    }
    if(water>0.) {
      vec2 wave=uv*vec2(.067,.18);
      wave.y+=.62*sin(uv.x*.082+time*.79)+.23*sin(uv.x*.23-time);
      ripple=vec2(noise(wave+time*.34),noise(wave*1.73-time*.47))-.5;
      n=normalize(mix(n,vec3(ripple.x*.27,1.,ripple.y*.36),water));
      albedo=mix(albedo,ground*vec3(.21,.41,.53),water);
      gloss=mix(gloss,.95,water);
      if(detailed) {
        float fringe=1.-smoothstep(.0,.027,abs(bank-.49+ripple.x*.034));
        albedo+=vec3(.17,.31,.32)*fringe*(.55+ripple.y);
      }
    }
  }
  vec3 sunDir=normalize(vec3(-.65,1.,-.55));
  float visibility=lightMask();
  float sun=visibility*max(0.,dot(n,sunDir));
  vec3 viewDir=vec3(0.,.743145,.66913);
  float edge=pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
  vec3 col=albedo*(vec3(.38,.41,.54)+vec3(.69,.85,1.05)*sun+.14*n.y);
  if(story) {
    // Холодный рассеянный свет в тени и мягкое заполнение со стороны камеры.
    vec3 fill=vec3(.29,.335,.445)+.12*n.y;
    if(skinned) fill+=vec3(.31,.245,.18)*max(0.,dot(n,viewDir));
    // Тени облаков движутся над открытыми зонами, сохраняя свет фонарей.
    float moon=flood> -1.5 ? .55+.61*smoothstep(.24,.74,cloud) : .78+.36*cloud;
    col=albedo*(fill+vec3(.91,1.04,1.19)*sun*moon);
    if(!land && !skinned && water==0.) col*=.78+.22*smoothstep(0.,9.,p.y);
  }
  if(meadow || skinned || land || story) {
    float highlight=max(0.,dot(n,normalize(sunDir+viewDir)));
    vec3 specular=vec3(.58,.8,1.);
    float exponent=42.;
    if(skinned && texCoord.z<2.5) {
      if(texCoord.z<.5) {
        // Мягкий ворс заметнее на скользящем свету.
        col+=(albedo+.14)*edge*(.16+.42*sun);
        gloss*=.48;
        exponent=12.;
      } else if(texCoord.z<1.5) {
        // Полированный металл отражает светлое небо и тёмную землю.
        float sky=smoothstep(-.14,.28,reflect(-viewDir,n).y);
        col*=.74+.23*sky;
        col+=albedo*gloss*(.31*sky+.43*edge);
        specular*=1.8*mix(albedo,vec3(1.),.38);
        exponent=24.+72.*gloss;
      } else {
        // Тёплое рассеяние кожи на границе света и тени.
        float wrap=max(0.,(dot(n,sunDir)+.42)/1.42);
        col+=albedo*vec3(.76,.29,.16)*(wrap*visibility-sun+.19*edge);
        gloss*=.38;
        exponent=18.;
      }
    }
    if(skinned && detailed) {
      // Холодный кант ткани, отражённая полоса горизонта на металле и свет внутри кристаллов.
      float layer=texCoord.z;
      float rim=1.-clamp(dot(viewDir,n),0.,1.);
      if(layer<.5) {
        col+=vec3(.13,.21,.35)*rim*rim*(.45+.55*visibility);
      } else if(layer<1.5) {
        float band=1.-smoothstep(.0,.22,abs(reflect(-viewDir,n).y-.21));
        col+=mix(albedo,vec3(1.,.92,.74),.38)*gloss*(.45*band+.23*rim);
      } else if(abs(layer-7.)<.5) {
        col+=albedo*(.38*rim+.26*highlight);
      }
    }
    col+=specular*gloss*visibility*pow(highlight,exponent);
    if(foliage) col+=albedo*vec3(.35,.52,.24)*visibility*(1.-sun);
    if(!land && (!story || skinned)) col*=.67+.33*smoothstep(0.,12.,p.y);
  }
  if(water>0.) {
    vec2 projected=vec2(p.x,-p.z*.743145-14.)+ripple*vec2(3.,7.);
    vec4 reflected=detailed?textureLod(reflection,.5+.5*projected/extent,0.):vec4(0.);
    vec3 sky=mist*(.34+.42*cloud)+vec3(.33,.56,.67)*smoothstep(.34,.49,ripple.y);
    vec3 lake=sky*(1.-reflected.a)+reflected.rgb;
    col+=lake*water*(.38+.28*visibility);
    col+=vec3(.24,.45,.48)*water*(1.-water)*(.8+ripple.x);
  }
  col+=mist*edge*(land ? .02 : .43);
  vec3 toHero=vec3(0.,65.,28.)-p;
  float warmth=1./(1.+dot(toHero,toHero)/9200.);
  col+=(albedo+vec3(.17,.11,.06))*vec3(1.,.72,.34)*warmth*(.32+.88*max(dot(n,normalize(toHero)),0.))*(land ? .6 : 1.);
  for (int i=0;i<6;i++) {
    if(lamps[i].z==0.) break;
    vec2 d=p.xz-lamps[i].xy;
    if(story) {
      vec3 l=vec3(-d.x,lamps[i].w-p.y,-d.y);
      float r2=dot(l,l);
      float reach=max(0.,1.-r2/19600.);
      if(reach>0.) {
        l*=inversesqrt(max(r2,.01));
        float diffuse=max(0.,dot(l,n));
        float shine=gloss*pow(max(0.,dot(reflect(-l,n),viewDir)),16.);
        float energy=lamps[i].z*reach*reach/(1.+r2/3800.);
        col+=flameTint*energy*((.17+1.35*diffuse)*(.19+albedo)+shine);
      }
      continue;
    }
    float pool=pow(max(0.,1.-dot(d,d)/5200.),3.);
    if(meadow && pool>0.) {
      vec3 l=vec3(-d.x,lamps[i].w-p.y,-d.y);
      l*=inversesqrt(max(dot(l,l),.01));
      pool*=.35+max(0.,dot(l,n))+gloss*pow(max(0.,dot(reflect(-l,n),viewDir)),12.)*4.;
    }
    col+=vec3(1.,.48,.13)*lamps[i].z*pool*.28;
    if(meadow) {
      d.y=d.y*.743145-(p.y-lamps[i].w)*.66913;
      col+=vec3(1.,.44,.08)*lamps[i].z*.64/(1.+dot(d,d)*.012);
    }
  }
  // Высота источника сохраняет рельеф, даже когда заклинание прямо над землёй.
  for(int i=0;i<spellCount;i++) {
    vec4 source=spells[i];
    vec3 d=vec3(source.x-p.x,20.-p.y,source.y-p.z);
    float d2=dot(d,d);
    int kind=int(source.z);
    float falloff=max(0.,1.-d2/(kind==1 ? 18000. : 4600.));
    if(falloff>0.) {
      vec3 hue=kind==0 ? vec3(1.,.32,.055) : kind==1 ? vec3(.12,.74,1.)
              : kind==2 ? vec3(.46,.51,1.) : kind==4 ? vec3(.19,1.,.53) : vec3(1.,.055,.15);
      vec3 l=d*inversesqrt(max(.01,d2));
      float diffuse=max(0.,dot(n,l));
      float shine=(story || ultra) && skinned ? gloss*pow(max(0.,dot(reflect(-l,n),viewDir)),12.) : 0.;
      if(ultra && land && kind!=3) {
        // Отблеск расходится от источника и затухает между гребнями.
        float radius=length(d.xz);
        float crest=fract(radius/24.-time*1.4);
        col+=hue*.26*source.w*falloff*falloff*smoothstep(.72,1.,crest);
      }
      col+=hue*source.w*falloff*falloff*((.1+.36*diffuse)*(.62+albedo)+shine);
    }
  }
  float glow=clamp(material.a,0.,1.);
  col=mix(col,albedo*1.22,glow);
  if(meadow && glow>.5) {
    float facet=.7+.45*max(0.,dot(n,sunDir))+.45*edge;
    col*=mix(1.,facet,glow);
  }
  if(land || meadow) {
    // Подсветка контура со стороны луны и мягкая тень у ног.
    float contact=exp(-dot(p.xz,p.xz*vec2(.004,.009)));
    if(land) col*=1.-.54*contact;
    else col+=vec3(.22,.48,.62)*edge*max(0.,dot(n,sunDir))*(1.-glow);
  }
  if(meadow || skinned || story) {
    // Переход на светах сохраняет оттенки лица и золотой отделки.
    vec3 hot=max(col-.62,vec3(0.));
    col+=hot/(1.+hot*2.5)-hot;
  }
  float horizon=smoothstep(.1,1.35,-p.z*.743145/extent.y);
  float fade=smoothstep(.24,1.55,length(p.xz*vec2(1.,.743145)/extent));
  float fogAmount=.08*cloud+(.18+.35*cloud)*horizon;
  col=mix(col,mist,fogAmount*(story ? (skinned ? .45 : .74) : 1.));
  if(detailed) {
    float haze=valleyMist(uv,p.y)*smoothstep(36.,205.,length(p.xz));
    col=mix(col,mist*(.85+.53*visibility),haze*(.13+.16*horizon)*(1.-glow));
  }
  if(meadow || detailed) {
    float ray=uv.x-(uv.y-p.y*.9)*.54;
    float shafts=noise(vec2(ray*.016,time*.022));
    col+=vec3(.22,.32,.38)*smoothstep(.46,.93,shafts)*(.13+.87*horizon)*cloud;
  }
  col*=1.-fade*(.46-.18*glow);
  col=pow(max(col,vec3(0.)),vec3(.94));
  pixel=vec4(col,1.);
}`;
