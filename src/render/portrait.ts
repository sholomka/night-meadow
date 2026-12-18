import type { GameState } from '../core/types';
import { drawAdornments, emitAdornments } from './adornments';
import { drawHero } from './hero';
import { BASE_GEAR } from './hero-tiers';
import { glbHero } from './three/glb';
import { archmage } from './three/archmage';
import { previewPose, type PreviewMotion } from './three/sovereign-rig';
import { sovereign } from './three/sovereign';
import { champion } from './three/champions';
import { mesh, type Shape } from './three/geometry';
import { vertex } from './three/shaders';
import type { Skin } from './three/skeleton';
import { SkinBuffer } from './three/skin-buffer';

const size = 576;
const time = 1.15;
type GL = WebGL2RenderingContext;
type Brush = CanvasRenderingContext2D;

// Сохраняем преобразования костей и украшений из игры, меняем только проекцию.
const portraitVertex = vertex.replace('void main()', 'void placeModel()') + `
uniform float span;
uniform float framing;
void main() {
  placeModel();
  vec3 p = localPos;
  p.yz = rot(.24) * p.yz;
  gl_Position = vec4(p.x * 2. / span, p.y * 2. / span - framing, -p.z / 120., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2DArray fabrics;
uniform highp sampler2D avatarMap;
uniform bool skinned;
uniform float blink;
in vec3 texCoord;
in vec3 localPos;
in vec3 worldNormal;
in vec4 material;
out vec4 pixel;
void main() {
  vec3 uv=texCoord;
  bool face=skinned && uv.z>7.5;
  float lid=0.;
  if(face && uv.z<8.5 && blink>0.) {
    vec2 d=vec2(abs(uv.x-.5)-.204,uv.y-.5433);
    lid=blink*(1.-smoothstep(.72,1.,length(d*vec2(8.7,22.))));
    uv.y=mix(uv.y,.584+.21*d.y,lid);
  }
  vec4 weave = uv.z>8.5 ? texture(avatarMap,uv.xy) : texture(fabrics, uv);
  vec3 base = material.rgb * (skinned ? weave.rgb * 1.16 : vec3(1.));
  float gloss = skinned ? 1. - weave.a : .72;
  vec3 n = normalize(worldNormal);
  vec3 eye = vec3(0., .238, .971);
  vec3 key = normalize(vec3(-.48, .82, .84));
  float diffuse = max(0., dot(n, key));
  float spec = pow(max(0., dot(n, normalize(eye + key))), 24.);
  float edge = pow(1. - clamp(dot(n, eye), 0., 1.), 2.);
  float amber = max(0., dot(n, vec3(.81, .53, -.25)));
  float teal = max(0., dot(n, vec3(-.92, .21, -.33)));
  vec3 light = base * (vec3(.32,.39,.52) + diffuse * vec3(1.,.88,.73));
  light += vec3(1.,.9,.7) * spec * gloss * .72;
  light += (vec3(1.,.56,.19) * amber + vec3(.18,.79,.84) * teal) * (.18 + 1.25 * edge);
  light *= .65 + .35 * smoothstep(0., 26., localPos.y);
  light += material.a * (base * .76 + vec3(.13));
  if(face) {
    light=mix(weave.rgb,light*.87,.43);
    light*=1.-.45*lid*(1.-smoothstep(.001,.005,abs(texCoord.y-.549+1.1*pow(abs(abs(texCoord.x-.5)-.204),2.))));
  }
  pixel = vec4(light, 1.);
}`;

function link(gl: GL) {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, portraitVertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw Error(gl.getProgramInfoLog(program) ?? 'Portrait shader');
  }
  gl.useProgram(program);
  return (name: string) => gl.getUniformLocation(program, name);
}

class Studio {
  private readonly models = new Map<string, Skin>();
  private readonly parts = new Map<Shape, { vao: WebGLVertexArrayObject; count: number }>();
  private readonly skins: SkinBuffer;
  private readonly loc: ReturnType<typeof link>;

  constructor(private readonly gl: GL) {
    this.loc = link(gl);
    this.skins = new SkinBuffer(gl);
    gl.uniform1i(this.loc('poses'), 2);
    gl.uniform1i(this.loc('fabrics'), 1);
    gl.uniform1i(this.loc('avatarMap'), 5);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  private part(shape: Shape) {
    const gl = this.gl;
    let part = this.parts.get(shape);
    if (!part) {
      const vertices = mesh(shape);
      part = { vao: gl.createVertexArray()!, count: vertices.length / 6 };
      gl.bindVertexArray(part.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      for (const index of [0, 1]) {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 24, index * 12);
      }
      this.parts.set(shape, part);
    }
    return part;
  }

  paint(g: Brush, state: GameState, tier: number, turn:number, clock:number, closeUp:boolean, motion:PreviewMotion, elapsed:number) {
    const { gl, skins, loc } = this;
    const { heroId, equipment } = state;
    const mage = heroId === 'mage';
    const key = heroId + tier;
    let model = glbHero(heroId,tier) ?? this.models.get(key);
    if (!model) {
      model = heroId === 'sovereign' ? sovereign(tier) : mage ? archmage(tier) : champion(heroId, tier);
      this.models.set(key, model);
    }
    const {walk,run,cast,guard}=previewPose(motion,clock,elapsed);
    const pose = model.pose(clock,walk,run,cast,guard).slice();
    // В бою голова запрокинута к верхней камере. Здесь взгляд направлен к зрителю.
    pose[6] = pose[6]! + (mage ? .43 : .29);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const relic = equipment.some(item => item.slot === 'relic');
    const span=closeUp ? (model.avatar ? 12 : 18.5) : mage || heroId === 'sovereign' ? 84 : relic ? 81 : 74;
    gl.uniform1f(loc('span'),span);
    gl.uniform1f(loc('framing'),closeUp ? 2*(model.avatar ? 48.8 : 46.6)/span : .76);
    const phase=(clock+1.5)%4.7;
    gl.uniform1f(loc('blink'),phase<.22 ? Math.sin(Math.PI*phase/.22)**2 : 0);
    skins.begin();
    const row = skins.add(model, pose, 0, 0, 1, turn, 1, 0);
    skins.prepare();
    skins.draw(loc, false);
    const player = { ...state.player, facing: 1 as const, x: 0, y: 0 };
    emitAdornments((shape, color, x,y,z, rx,ry,rz, yaw=0,pitch=0,roll=0,glow=0) => {
      const part = this.part(shape);
      gl.bindVertexArray(part.vao);
      gl.vertexAttrib3f(2, x,y,z);
      gl.vertexAttrib3f(3, rx,ry,rz);
      gl.vertexAttrib3f(4, yaw,pitch,roll);
      gl.vertexAttrib4f(5, (color>>16)/255, (color>>8&255)/255, (color&255)/255, glow);
      gl.drawArrays(gl.TRIANGLES, 0, part.count);
    }, equipment, { ...state, player, time:clock }, 1, row.subarray(12), turn);
    if (gl.isContextLost()) throw Error('Portrait context lost');
    g.drawImage(gl.canvas, 0, 0, 192, 192);
  }
}

function backdrop(g: Brush) {
  const halo = g.createRadialGradient(91, 73, 4, 96, 81, 117);
  halo.addColorStop(0, '#428887');
  halo.addColorStop(.52, '#163940');
  halo.addColorStop(1, '#080d18');
  g.fillStyle = halo;
  g.fillRect(0, 0, 192, 192);
  g.save();
  g.translate(96, 82);
  g.strokeStyle = '#d7bc784f';
  g.lineWidth = .65;
  for (const radius of [59, 64]) {
    g.beginPath();
    g.arc(0, 0, radius, 0, 2*Math.PI);
    g.stroke();
  }
  for (let i = 0; i < 48; i++) {
    g.rotate(Math.PI/24);
    g.fillStyle = i%6 ? '#deb67d66' : '#fcd799bc';
    g.fillRect(-.5, 61, 1, i%6 ? 2 : 6);
  }
  g.restore();
  for (let i = 1; i < 42; i++) {
    g.fillStyle = i%3 ? '#ffcd787d' : '#a9fff5a8';
    g.beginPath();
    g.arc(i*73%192, i*i*31%158, .3 + (i%5)*.16, 0, Math.PI*2);
    g.fill();
  }

  // Каменные уступы с золочёной кромкой и мягкая контактная тень под ногами.
  const stone = g.createLinearGradient(10, 0, 182, 0);
  for (const [offset, color] of [[0,'#101722'], [.3,'#33444d'], [.7,'#192831'], [1,'#65503f']] as const) {
    stone.addColorStop(offset, color);
  }
  function disk(y: number, radius: number, fill: string | CanvasGradient) {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(96, y, radius, radius*.22, 0, 0, Math.PI*2);
    g.fill();
  }
  disk(182, 89, stone);
  disk(178, 85, '#0b111c');
  disk(175, 81, stone);
  disk(170, 81, '#bd9258');
  disk(169, 81, stone);
  disk(169, 70, '#83cfbc');
  disk(169, 68, stone);
  g.save();
  g.translate(96, 170);
  g.scale(1, .25);
  const shadow = g.createRadialGradient(0, 0, 3, 0, 0, 52);
  shadow.addColorStop(0, '#030512');
  shadow.addColorStop(1, '#03051200');
  g.fillStyle = shadow;
  g.fillRect(-52, -52, 104, 104);
  g.restore();
}

export class HeroPortrait {
  readonly canvas = document.createElement('canvas');
  private studio?: Studio | null;
  private last = '';

  constructor() {
    this.canvas.width = this.canvas.height = size;
  }

  get canRotate() { return !!this.studio; }

  show(state: GameState, tier: number, turn=.21, clock=time, closeUp=false, motion:PreviewMotion='idle', elapsed=0): void {
    closeUp=closeUp && state.heroId==='sovereign';
    const key = (state.heroId==='sovereign' && glbHero(state.heroId,tier) ? 'v6' : '') + state.heroId + tier + JSON.stringify(state.equipment) + ':' + turn + ':' + clock + ':' + closeUp + ':' + motion + ':' + elapsed;
    if (key === this.last) return;
    const g = this.canvas.getContext('2d');
    if (!g) return;
    g.setTransform(size/192, 0, 0, size/192, 0, 0);
    backdrop(g);
    try {
      if (this.studio === undefined) {
        const layer = document.createElement('canvas');
        layer.width = layer.height = size;
        const gl = layer.getContext('webgl2', { alpha: true, antialias: true });
        this.studio = gl ? new Studio(gl) : null;
      }
      this.studio?.paint(g, state, tier, turn, clock, closeUp, motion, elapsed);
    } catch {
      this.studio = null;
    }
    if (!this.studio) {
      g.save();
      g.translate(96, closeUp ? 96 : 117);
      const scale=closeUp ? 9.6 : 3.55;
      g.scale(scale,scale);
      if(closeUp) g.translate(-.25,16.3);
      drawHero(g, 0, 0, { time:clock, facing: 1, walk: 0, run: 0 }, state.heroId, { ...BASE_GEAR, tier });
      drawAdornments(g, state.equipment, state.heroId, clock, 1);
      g.restore();
    }
    this.last = key;
  }

  stop(): void {
    // Статичный кадр не требует таймера. Сохраняем контекст и модели для открытия лагеря.
    this.last = '';
  }
}
