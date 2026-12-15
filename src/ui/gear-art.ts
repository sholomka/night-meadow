import type { GearId } from '../core/gear-config';
import type { Item } from '../core/equipment';



const gold = 'url(#gold)';
const silver = 'url(#silver)';
const enamel = 'url(#enamel)';
const ink = '#100f20';
const gilt = '#ffe4a0';
const rim = '#ddf6ff';

function path(d: string, fill: string, stroke = 'none', width = 1): string {
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
}

function line(d: string, stroke: string, width = 1): string {
  return path(d, 'none', stroke, width);
}

function pair(half: string): string {
  return half + `<g transform="translate(64 0) scale(-1 1)">${half}</g>`;
}

function jewel(x: number, y: number, size: number, metal = gold): string {
  return `<g transform="translate(${x} ${y}) scale(${size / 10})">
    ${path('M0-12 9 0 0 12-9 0Z', metal, ink, 1.5)}
    ${path('M0-9 6 0 0 9-6 0Z', enamel, ink)}
    ${path('M-6 0 0-9-1-2 6 0 0 2Z', '#fff9')}
    ${path('M0 9 0 2 6 0Z', '#190c4677')}
    ${path('M-4-2-1-6-2-2Z', '#fff')}
  </g>`;
}

function blade(edge: string, guard: string, metal = silver): string {
  return '<g transform="rotate(38 32 32)">' +
    path('M29 36H35V59H29Z', ink, metal, 2) +
    line('M29 43L35 46M29 48L35 51M29 53L35 56', gilt, 2) +
    path(edge, metal, rim, 1.4) +
    path('M32 6L35 36H31Z', enamel) +
    path(guard, gold, gilt) + jewel(32,38,7) + jewel(32,59,4) + '</g>';
}

function cuirass(shoulder: string, trim: string, metal = silver): string {
  return pair(
    path('M32 19 18 7 8 21 17 35 14 49 32 59Z', enamel, rim, 1.4) +
    path('M32 24 18 12 20 24 32 36Z M16 44 32 50V55L16 48Z', metal, ink) +
    path(shoulder, metal, rim) + line(trim, gilt, 2)
  ) + jewel(32,33,11,metal);
}

function ring(setting: string, metal = gold): string {
  return '<g transform="rotate(24 32 32)">' +
    line('M32 15a18 21 0 1 1-0.1 0', ink, 12) +
    line('M32 15a18 21 0 1 1-0.1 0', metal, 9) +
    line('M17 39Q20 53 33 53', gilt, 1.5) +
    pair(path(setting, enamel, rim)) + jewel(32,16,12,metal) + '</g>';
}

function pendant(frame: string, metal = gold): string {
  return pair(line('M7 5Q12 23 32 31', metal, 4) + jewel(15,19,5,metal) +
    path(frame, metal, gilt) + line('M22 37L31 51', ink, 2)) + jewel(32,39,14,metal);
}

const designs = {
  thorn: blade('M32 4 44 20 39 19 42 27 36 36H28L20 16 26 19Z','M12 30 32 37 52 30 43 41H21Z'),
  rapier: blade('M32 1 36 32 32 40 28 32Z','M16 36Q52 29 44 47L36 54Q46 36 16 40Z'),
  scythe: blade('M29 39 29 10Q50 2 58 26L44 18 46 23 35 19 35 39Z','M21 31 32 36 43 31 39 41H25Z'),
  dawn: blade('M32 0 42 16 38 29 46 24 38 40H26L18 24 26 29 22 16Z','M11 24 25 36H39L53 24 48 40 32 44 16 40Z',gold),
  mail: cuirass('M21 11 11 10 4 24 17 28Z','M16 32L32 42M16 38L32 48'),
  scale: cuirass('M20 6Q6 10 3 30L15 25 13 32 22 22Z','M7 22L17 14M19 30Q17 41 30 39'),
  bone: cuirass('M24 13 15 3 13 15 4 9 10 28 22 21Z','M15 27L27 35M17 34L29 41M17 40L28 46'),
  forge: cuirass('M23 10 8 5 2 24 13 21 18 30 22 20Z','M9 15L17 17M16 32L25 47 32 44',gold),
  band: ring('M29 22Q7 30 10 13Q23 11 29 22Z'),
  coil: ring('M32 23Q12 2 11 33L21 23 21 32Z',silver),
  signet: ring('M32 6 16 12 19 25 32 30Z'),
  sun: ring('M32 23 11 32 16 20 5 10 23 14 19 2Z'),
  seed: pendant('M32 23Q8 38 32 59Z'),
  floe: pendant('M32 19 14 37 32 61Z',silver),
  moth: pendant('M32 34Q-3 10 9 40L19 42 11 54 32 50Z',silver),
  comet: pendant('M32 16 25 31 8 32 21 43 17 59 32 51Z'),

  briar: [
    path('M7 29Q32 8 57 29L54 35Q32 19 10 35Z', '#57432b', '#d2ae66'),
    pair(
      path('M32 46Q8 41 4 19L13 27 11 12 23 32 27 26 28 36 32 39Z', gold, gilt) +
      path('M12 15 18 34 31 42Q15 39 9 28L16 32Z', '#64442e') +
      path('M24 37Q14 23 23 13Q23 19 28 24Q31 30 24 37Z', enamel, '#d6f4a8') +
      path('M23 18 24 34 27 28Z', '#30472d') +
      path('M25 42Q14 35 4 40L14 44 10 49Q21 49 25 42Z', enamel, '#d6f4a8') +
      line('M10 41 23 42 15 47', '#43512c', 1.4) +
      path('M26 44 21 54 32 47Z', gold, gilt)
    ),
    jewel(32, 39, 12),
  ].join(''),

  shroud: [
    path('M31 5Q15 8 14 24L3 41 11 40 7 53 21 48 19 56 33 51 46 58 45 49 59 53 54 40 61 42 50 23 47 12Z', enamel, rim, 1.4),
    path('M30 7 19 22 17 31 7 38 16 34 11 49 24 40 22 52 34 43 43 54 42 44 55 50 46 29 44 16Z', '#283048'),
    path('M31 6 44 13 49 29 38 24 27 27 14 33 18 18Z', silver, rim),
    path('M18 29Q33 2 46 27L39 37 25 37Z', ink, '#565975', 2),
    path('M19 26 29 12 37 13 31 14Z', '#fff'),
    path('M10 32Q28 40 50 26L44 39 24 46Z', enamel, rim),
    path('M15 35 29 38 41 34 24 43Z', '#42455b'),
    line('M14 43 11 49M29 46 26 50M45 42 53 48M34 16 39 18', rim),
    jewel(44, 34, 7, silver),
  ].join(''),

  bell: `<g transform="rotate(15 32 32)">${[
    path('M25 12a7 7 0 1 1 14 0 7 7 0 1 1-14 0M29 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0', gold, gilt),
    path('M7 47C21 37 9 16 32 15S43 37 57 47Q32 58 7 47Z', gold, gilt, 1.4),
    path('M32 17Q45 18 44 33L50 44 37 43 40 34Z', '#743b27'),
    path('M26 19Q20 24 20 34L15 43 23 41Z', '#fff4bd'),
    line('M18 29Q32 24 46 29M14 39Q32 34 50 39', '#603323', 2),
    line('M18 30Q32 25 46 30M14 40Q32 35 50 40', gilt),
    path('M6 48C6 39 58 39 58 48S6 57 6 48Z', '#412033', gold, 3),
    path('M26 50a6 6 0 1 0 12 0L35 46H29Z', gold, gilt),
    jewel(32, 32, 7),
    line('M24 17H40', gilt, 2),
  ].join('')}</g>`,

  veil: [
    path('M9 55 15 20Q32 6 49 20L55 55 43 49 32 58 21 49Z', '#243060', '#82b9ff'),
    pair(
      path('M31 12Q12 10 10 32L4 48 14 44 11 57 22 49 27 26Z', enamel, rim) +
      path('M21 19 14 40 8 45 15 32Z M24 26 16 52 21 47Z', '#233466') +
      line('M23 29 40 46M21 37 35 51M22 44 31 53', '#719ddd') +
      path('M32 28Q10 25 9 7Q18 19 26 12L32 16Z', silver, rim) +
      path('M13 14Q20 23 30 17L29 23Z', '#37476c') +
      path('M15 23 18 29 15 34 12 29Z', silver, rim)
    ),
    jewel(32, 19, 11, silver),
    path('M32 33Q22 46 32 46Q42 46 32 33Z', enamel, rim),
  ].join(''),

  pelt: [
    pair(
      path('M32 13 21 16 9 5 11 23 4 36 11 34 4 50 16 45 15 57 26 50 32 60Z', enamel, rim, 1.3) +
      path('M12 11 15 25 20 19Z M16 31 9 45 19 39 18 52 29 43Z', '#133047') +
      path('M13 24 23 16 32 19 32 46 21 41 11 30 20 32Z', silver, rim) +
      path('M14 23 24 23 32 33 28 41 22 33Z', '#172039') +
      path('M19 27 26 29 28 33 23 32Z', '#7bfff8', '#42dce6') +
      path('M21 37 26 41 23 48Z', '#fffde2', ink)
    ),
    path('M32 26 40 40 32 47 24 40Z', silver),
    path('M26 39Q32 36 38 39L32 45Z', ink, rim),
    jewel(32, 19, 7, silver),
  ].join(''),

  hourglass: `<g transform="rotate(-13 32 32)">${[
    pair(
      path('M10 11 16 12 18 31 16 52 10 53 13 32Z', silver, rim) +
      jewel(14, 32, 5, silver)
    ),
    path('M19 12H45C45 28 35 28 35 32S45 36 45 52H19C19 36 29 36 29 32S19 28 19 12Z', '#202350', rim, 1.6),
    path('M22 20Q30 24 42 20L32 32Z M20 51Q24 45 32 42Q40 45 44 51Z', enamel, '#b8dbff'),
    line('M32 30V39M22 17 23 21M23 43 27 38', '#fff', 1.6),
    path('M8 6H56L51 13H13Z M13 51H51L56 58H8Z', silver, rim),
    line('M14 10H50M14 54H50', '#3e4168', 2),
    jewel(32, 10, 6, silver), jewel(32, 54, 6, silver),
  ].join('')}</g>`,

  halo: [
    pair(
      path('M26 10 18 4 19 13 5 10 12 21 3 26 12 30 6 41 16 38 14 51 24 45Z', silver, rim) +
      path('M10 14 17 18 14 23Z M8 26 15 25 14 29Z M11 37 15 32 19 36Z', '#50347b') +
      path('M28 8C1 12 5 48 28 51L24 40C12 28 22 17 29 16Z', enamel, '#ffdcff', 1.5) +
      line('M24 13Q9 23 19 39', '#fff') +
      path('M22 43 28 45 26 56Z', silver, rim)
    ),
    jewel(32, 11, 7, silver),
    jewel(32, 49, 10, silver),
    path('M32 20 34 27 40 29 34 31 32 38 30 31 24 29 30 27Z', '#ffeaff'),
  ].join(''),

  stole: [
    pair(
      path('M31 19Q20 21 16 5Q3 16 11 30L4 28Q5 40 15 43L9 57 21 52 27 60 32 36Z', enamel, '#f3d9ff', 1.3) +
      path('M14 11Q10 25 29 29L22 54 20 45 14 52 21 34Q8 23 14 11Z', '#352059') +
      path('M6 32 16 37 14 41Z M16 13Q17 23 30 25L27 29Z', '#eddcff') +
      line('M15 45 24 49M13 48 23 53', gilt, 1.4) +
      path('M10 18 20 26 32 26 32 36Q16 36 10 18Z', gold, gilt)
    ),
    path('M22 31C20 16 44 16 42 31L38 35 37 41H27L26 35Z', silver, gilt),
    pair(path('M24 28 31 31Q25 37 24 28Z', ink)),
    path('M32 32 34 36H30Z M29 38H30V41H29Z M34 38H35V41H34Z', ink),
    jewel(32, 48, 5),
  ].join(''),

  fang: [
    path('M8 58Q34 42 22 23L48 15C57 39 35 57 8 58Z', silver, '#fff3da', 1.5),
    path('M10 57Q41 48 39 26L49 23Q48 50 10 57Z', '#644779'),
    path('M11 57Q32 47 28 30L36 28Q37 43 11 57Z', '#fffce9'),
    path('M16 24 14 12 26 15 32 4 40 11 54 7 50 21 56 24 36 32Z', gold, gilt, 1.3),
    path('M18 17 29 21 33 9 39 17 50 11 46 21 36 28Z', '#53203f'),
    line('M21 27 36 35 51 27', '#461c44', 2),
    jewel(35, 21, 11),
    path('M49 38C51 44 59 50 52 54S42 48 49 38Z', enamel, '#ffd5f5'),
    line('M48 46 48 49', '#fff', 1.6),
  ].join(''),

  eclipse: [
    pair(
      path('M32 47 13 50 3 17 17 30 15 9 30 29Z', gold, gilt, 1.3) +
      path('M7 24 19 36 18 19 29 35 16 45Z', '#6f291d') +
      path('M11 33 19 39 15 43Z M21 30 26 35 22 39Z', '#fff2a1') +
      path('M19 11 27 15 23 5Z', enamel, gilt)
    ),
    path('M32 3 38 16 32 24 26 16Z', gold, gilt),
    path('M18 25a14 14 0 1 1 28 0 14 14 0 1 1-28 0', ink, gold, 3),
    path('M22 20A11 11 0 0 0 43 27Q35 36 22 20Z', '#ffbc40'),
    path('M12 43 32 37 52 43 49 53 32 58 15 53Z', gold, gilt, 1.4),
    path('M15 45 32 41 49 45 47 50 32 55 17 50Z', '#61233b'),
    pair(path('M17 46 24 44 21 50Z', enamel, gilt)),
    jewel(32, 46, 11),
  ].join(''),

  pall: [
    path('M32 12 16 11 7 32 3 55 19 51 32 60 45 51 61 55 57 32 48 11Z', '#611934', gilt, 1.5),
    pair(
      path('M25 25 14 47 8 51 13 30Z M31 35 30 56 22 50Z', '#c34437') +
      path('M17 33 8 52 16 49Z M30 39 27 50 30 54Z', '#ff8751') +
      path('M5 31 8 17 20 8 32 26 24 35 15 28Z', gold, gilt, 1.4) +
      path('M8 27 11 18 21 14 23 28 16 24Z', '#8e3c28') +
      path('M13 8 23 5Q24 20 32 24L28 32 21 27 20 30 15 20 11 22Z', silver, '#fff6db') +
      path('M15 12 19 16 16 17Z M20 19 23 23 20 24Z', ink) +
      line('M14 37 11 36 7 50M18 48 31 56', gilt, 1.5)
    ),
    path('M23 7H41L32 23Z', ink, gold, 2),
    path('M22 28 32 35 42 28 32 46Z', gold, gilt),
    jewel(32, 29, 11),
  ].join(''),

  eye: [
    pair(
      path('M31 16Q17 17 19 5Q6 10 14 24L3 20 9 32 3 44 14 40Q7 53 21 57Q17 47 31 48Z', gold, gilt, 1.3) +
      path('M15 11Q11 19 22 22L17 24Z M14 41 22 43Q14 46 17 52Z', '#812a31')
    ),
    path('M4 32Q32 1 60 32Q32 63 4 32Z', ink, gold, 3),
    path('M9 32Q32 10 55 32Q32 54 9 32Z', '#ffb680'),
    path('M19 32a13 13 0 1 0 26 0 13 13 0 1 0-26 0', enamel, '#6d1825', 2),
    pair(path('M29 22 28 30 22 27 26 32 22 36 29 34 28 42 32 34Z', '#ffcc5d')),
    path('M32 19Q43 32 32 45Q21 32 32 19Z', ink),
    path('M25 24 29 26 27 30 23 28Z', '#fff'),
    jewel(32, 11, 7), jewel(32, 53, 7),
  ].join(''),
} satisfies Record<GearId, string>;

const gradients = {
  gold: ['#fff8bf', '#ffc25e', '#995121', '#ffe894', '#ad5b28'],
  silver: ['#ffffff', '#b9d5eb', '#647293', '#eefaff', '#7782a3'],
  enamel: ['#fff9f0', 'currentColor', 'currentColor', '#482d60', '#20152e'],
};

let instance = 0;

export function gearArt(item: Item): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('color', item.color);

  // Ссылки на градиенты разрешаются во всём документе, включая соседние копии.
  const prefix = `gear-${++instance}-`;
  const art = Object.hasOwn(designs, item.id) ? designs[item.id as GearId] : jewel(32, 32, 20);
  const defs = Object.entries(gradients).map(([name, colors]) => {
    if (!art.includes(`url(#${name})`)) return '';
    const stops = colors.map((color, i) =>
      `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`
    ).join('');
    return `<linearGradient id="${prefix}${name}" x2="35%" y2="100%">${stops}</linearGradient>`;
  }).join('');
  svg.innerHTML = `<defs>${defs}</defs>${art.replaceAll('url(#', 'url(#' + prefix)}`;
  return svg;
}
