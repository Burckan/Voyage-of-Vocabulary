// 29.12.2026 — Keep the vault on the game's clock. Only the active encounter
// owns GPU resources, and each rigid assembly shares one vertex-coloured mesh.
import * as T from './three.js';

const PI = Math.PI, TAU = 2 * PI, HALF = PI / 2, SIDES = [-1, 1];
const GOLD = 0xedb449, LIGHT = 0xffe29a, BRONZE = 0x925131, IVORY = 0xfff2cf;
const NAVY = 0x192d4a, INK = 0x0e1225, OAK = 0x814127, RED = 0xcd2941, CYAN = 0x70fffa;
const HERO = -2.24, FOE = 2.12, FRONT = 1.04, BACK = -0.35;
const ACTS = [
  { fog: 0x0b3643, deep: 0x052438, tide: 0x13baab, rune: 0x67ffe2, rim: 0x41ffdc },
  { fog: 0x32365d, deep: 0x111734, tide: 0x5364de, rune: 0x91dfff, rim: 0x969aff },
  { fog: 0x511b34, deep: 0x220e29, tide: 0xe03a42, rune: 0xffcf62, rim: 0xff563c },
];
const STORM = { fog: 0x411e62, deep: 0x190e37, tide: 0x9242ce, rune: 0xffda75, rim: 0xc769ff };
const BOSSES = ['reef_kraken', 'mist_admiral', 'leviathan_lord'];

function place(parent, object, x = 0, y = 0, z = 0) {
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
const group = (parent, x, y, z) => place(parent, new T.Group(), x, y, z);
const mesh = (parent, geo, mat, x, y, z) => place(parent, new T.Mesh(geo, mat), x, y, z);
const additive = (color, opacity = 1) => new T.MeshBasicMaterial({
  color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity, fog: false,
});

function release(root) {
  const resources = new Set();
  root.traverse(o => {
    if (o.isInstancedMesh) resources.add(o);
    if (o.geometry) resources.add(o.geometry);
    if (o.material) resources.add(o.material);
  });
  for (const resource of resources) resource.dispose();
  root.removeFromParent();
  root.clear();
}

// Bake the primitives at build time. The same technique is used for small
// brass fittings at the shipyard. No per-part scene nodes or texture atlas.
class Carving {
  constructor() {
    this.xyz = []; this.rgb = []; this.index = [];
    this.point = new T.Vector3(); this.color = new T.Color();
    this.up = new T.Vector3(0, 1, 0); this.q = new T.Quaternion();
  }
  put(geo, color, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const p = geo.attributes.position, base = this.xyz.length / 3;
    const c = this.color.set(color);
    if (rx !== null) this.q.setFromEuler(new T.Euler(rx, ry, rz));
    for (let i = 0; i < p.count; i++) {
      const v = this.point.set(p.getX(i)*sx, p.getY(i)*sy, p.getZ(i)*sz).applyQuaternion(this.q);
      this.xyz.push(x + v.x, y + v.y, z + v.z);
      this.rgb.push(c.r, c.g, c.b);
    }
    const idx = geo.index;
    for (let i = 0; i < (idx ? idx.count : p.count); i++) this.index.push(base + (idx ? idx.getX(i) : i));
    geo.dispose();
  }
  box(c, x, y, z, w, h, d, rx, ry, rz) {
    this.put(new T.BoxGeometry(w, h, d), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  cyl(c, x, y, z, top, bottom, h, n = 10, rx, ry, rz) {
    this.put(new T.CylinderGeometry(top, bottom, h, n), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  ball(c, x, y, z, w, h = w, d = w, tilt = 0) {
    this.put(new T.SphereGeometry(1, 12, 8), c, x, y, z, w, h, d, 0, 0, tilt);
  }
  gem(c, x, y, z, w, h = w, d = w, tilt = 0) {
    this.put(new T.IcosahedronGeometry(1, 0), c, x, y, z, w, h, d, 0, 0, tilt);
  }
  ring(c, x, y, z, r, tube, rx = 0, ry = 0, rz = 0, arc = TAU) {
    this.put(new T.TorusGeometry(r, tube, 5, r > 2 ? 72 : 24, arc), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  rod(c, a, b, r, tip = r, n = 7) {
    const d = this.point.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]), length = d.length();
    this.q.setFromUnitVectors(this.up, d.normalize());
    this.put(new T.CylinderGeometry(tip, r, length, n), c, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, 1, 1, 1, null);
  }
  face(color, a, b, c, d) {
    const start = this.xyz.length / 3, tint = this.color.set(color);
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.xyz.push(...p); this.rgb.push(tint.r, tint.g, tint.b);
    }
    this.index.push(start, start+1, start+2);
    if (d) this.index.push(start, start+2, start+3);
  }
  build(parent, unlit = false) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    const mat = unlit ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
      : new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
    return mesh(parent, geo, mat);
  }
}

// Soft light volumes and contact shadows use analytic falloff, no image files.
function glow(parent, x, y, z, w, h, color, strength, ground = false) {
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { tint: { value: new T.Color(color) }, strength: { value: strength } },
    vertexShader: `varying vec2 v;
      void main() { v = 2.0*uv-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 v; uniform vec3 tint; uniform float strength;
      void main() {
        float edge = max(1.0 - length(v), 0.0);
        gl_FragColor = vec4(tint, strength * edge * edge);
        #include <colorspace_fragment>
      }`,
  });
  if (color !== INK) mat.blending = T.AdditiveBlending;
  const plane = mesh(parent, new T.PlaneGeometry(w, h), mat, x, y, z);
  if (ground) plane.rotation.x = -HALF;
  return mat.uniforms;
}

function flame(parent, x, y, z, size) {
  const pivot = group(parent, x, y, z);
  const fire = new Carving();
  fire.ball(0xff691b, 0, 0.18, 0, 0.19, 0.23, 0.19);
  fire.put(new T.ConeGeometry(0.185, 0.62, 7), 0xff951d, 0.046, 0.46, 0, 1, 1, 1, 0, 0, -0.16);
  fire.put(new T.ConeGeometry(0.125, 0.43, 7), 0xfff2a1, -0.025, 0.27, 0.095, 1, 1, 1, 0, 0, 0.15);
  fire.ball(0xfff5c3, 0, 0.145, 0.1, 0.115, 0.14, 0.115);
  fire.build(pivot, true).scale.setScalar(size);
  const light = glow(pivot, 0, 0.32*size, size*0.23, 2.65*size, 2.9*size, 0xff8326, 0.8);
  return { pivot, light };
}
function flicker(f, t) {
  const intensity = Math.sin(t*8.3)*0.09 + Math.sin(t*16.7)*0.055 + Math.sin(t*23)*0.035;
  f.pivot.scale.y = 1 + intensity;
  f.pivot.rotation.z = 0.09*Math.sin(t*6.4);
  f.light.strength.value = 0.87 + intensity;
}

function tidewater(scene) {
  const mat = new T.ShaderMaterial({
    uniforms: { deep: { value: new T.Color() }, tide: { value: new T.Color() }, time: { value: 0 } },
    vertexShader: `varying vec2 p;
      void main() {
        vec4 world = modelMatrix * vec4(position,1.0);
        p = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `varying vec2 p; uniform float time; uniform vec3 deep, tide;
      void main() {
        float ripples = sin(p.y*13.0 + sin(p.x*4.5 + time) + 1.7*time)
                      + sin(p.y*24.0 + p.x*2.8 - 1.2*time) * 0.67;
        float r = length(p) + ripples*0.042;
        float foam = 1.0 - smoothstep(4.68, 4.84, r);
        float pool = exp(-abs(r-4.7)*0.82);
        float sparkle = smoothstep(1.32, 1.67, ripples);
        vec3 c = mix(deep, tide, 0.07 + pool*0.24 + sparkle*0.17);
        c += tide * (foam*0.56 + sparkle*pool*0.52);
        float lane = abs(mod(p.x + ripples*0.11, 4.0) - 2.0);
        c += vec3(1.0,0.36,0.06) * exp(-lane*3.8) * (0.035 + sparkle*0.57);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const water = mesh(scene, new T.PlaneGeometry(64, 64), mat, 0, -0.42, 0);
  water.rotation.x = -HALF;
  return mat.uniforms;
}

function buildVault(scene) {
  const stone = new Carving(), inlay = new Carving(), torches = [];
  const slate = 0x334257, edge = 0x526278, base = 0x19263d;
  // Two rows of recessed arches, flutes, alternating voussoirs and keystones.
  for (const rear of [false, true]) {
    const z = rear ? -10.6 : -5.8;
    for (let i = -4; i <= 3; i++) {
      const x = 4*i+2;
      stone.cyl(base, x, 1.08, z, 0.38, 0.49, 3.1);
      if (!rear) for (let k = 0; k < 10; k++) {
        const a = k*TAU/10;
        stone.cyl(slate, x+0.39*Math.cos(a), 1.2, z+0.39*Math.sin(a), 0.082, 0.115, 2.8, 6);
      }
      for (const y of [0, 2.55]) {
        stone.cyl(slate, x, y, z, 0.57, 0.64, 0.28);
        stone.cyl(BRONZE, x, y+0.14, z, 0.54, 0.54, 0.07);
      }
      if (i === 3) continue;
      for (let k = 0; k < 13; k++) {
        const a = PI*(k+0.5)/13;
        stone.box(k === 6 ? edge : k%2 ? slate : 0x3f5066, x+2+2*Math.cos(a), 2.63+2*Math.sin(a), z,
          k === 6 ? 1.03 : 0.72, 0.47, k === 6 ? 1.2 : 0.86, 0, 0, a);
      }
      stone.ring(base, x+2, 2.63, z, 2, 0.34, 0, 0, 0, PI);
      stone.ring(BRONZE, x+2, 2.63, z+0.39, 1.68, 0.049, 0, 0, 0, PI);
      stone.gem(GOLD, x+2, 4.61, z+0.64, 0.18, 0.31, 0.1);
      stone.box(base, x+2, 6.6, z, 4.01, 3.45, 0.82);
      if (!rear) inlay.ring(IVORY, x+2, 2.63, z+0.41, 1.61, 0.016, 0, 0, 0, PI);
    }
  }
  for (const x of [-6, -2, 2, 6]) {
    stone.rod(BRONZE, [x, 1.25, -5.32], [x, 1.83, -4.85], 0.08, 0.115);
    stone.cyl(GOLD, x, 1.86, -4.85, 0.26, 0.11, 0.25);
    stone.ring(LIGHT, x, 2, -4.85, 0.24, 0.04, HALF);
    torches.push(flame(scene, x, 2, -4.85, 1.05));
    glow(scene, x, 2.23, -5.19, 3.55, 3.85, 0xff7422, 0.56);
    glow(scene, x, -0.4, -4.8, 2, 4.6, 0xff8726, 0.58, true);
  }
  // Suspended armillary compass, visible through the central arch.
  stone.rod(GOLD, [0, 3.38, -5.4], [0, 4.6, -5.4], 0.025);
  stone.ring(GOLD, 0, 2.65, -5.4, 0.75, 0.053);
  stone.ring(BRONZE, 0, 2.65, -5.4, 0.61, 0.04, 0, 0.85);
  inlay.gem(IVORY, 0, 2.65, -5.4, 0.15, 0.18, 0.14);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, r = i%2 ? 0.49 : 0.92;
    stone.rod(GOLD, [0,2.65,-5.4], [r*Math.sin(a),2.65+r*Math.cos(a),-5.4], 0.11, 0.005, 4);
  }
  const mist = glow(scene, 0, 2, -9, 18, 10, CYAN, 0.38);
  // A raised compass rose above the tide. The radial seams break up the slate.
  stone.cyl(base, 0, -0.42, 0, 4.64, 4.82, 0.64, 72);
  stone.cyl(slate, 0, -0.06, 0, 4.54, 4.64, 0.12, 72);
  stone.cyl(0x233856, 0, 0.004, 0, 3.64, 3.64, 0.01, 72);
  for (const r of [0.49, 2.88, 3.55, 4.44]) stone.ring(GOLD, 0, 0.015, 0, r, 0.031, HALF);
  for (const r of [0.62, 3.43, 4.32]) inlay.ring(IVORY, 0, 0.026, 0, r, 0.027, HALF);
  inlay.ring(IVORY, 0, -0.23, 0, 4.72, 0.041, HALF);
  for (let i = 0; i < 48; i++) {
    const a = i*TAU/48, s = Math.sin(a), c = Math.cos(a);
    const point = (r, side = 0) => [s*r+c*side, 0.025, c*r-s*side];
    stone.box(i%3 ? GOLD : base, s*4, 0.016, c*4, 0.046, 0.02, i%3 ? 0.26 : 0.78, 0, a);
    if (i%3 === 0) {
      inlay.rod(IVORY, point(3.04,-0.11), point(3.29), 0.026);
      inlay.rod(IVORY, point(3.29), point(3.04,0.11), 0.026);
      if (i%2) inlay.rod(IVORY, point(3.14,-0.13), point(3.14,0.13), 0.023);
    }
    if (i%6) continue;
    const tip = point(i%12 ? 1.9 : 2.78);
    stone.face(GOLD, point(0.58), point(0.61,-0.24), tip);
    stone.face(0xffde91, point(0.58), point(0.61,0.24), tip);
    inlay.gem(IVORY, s*3.94, 0.045, c*3.94, 0.12, 0.05, 0.12);
  }
  stone.build(scene);
  const runes = inlay.build(scene, true).material;
  return { runes, torches, mist, water: tidewater(scene) };
}

// Local +Z is the face. Both crews share the same curved, bevelled cutlass.
function cutlass(b, hand, side) {
  const at = (u, w) => [hand[0]+side*(0.64*u+0.12*Math.sin(PI*u)+w), hand[1]+0.98*u, hand[2]+0.57*u];
  b.rod(OAK, at(-0.19,0), at(0.18,0), 0.045);
  b.gem(GOLD, ...at(-0.2,0), 0.085);
  b.rod(GOLD, at(0.16,-0.21), at(0.12,0.19), 0.044);
  b.ring(GOLD, ...at(-0.01,0.05), 0.175, 0.035, 0, 0, -side*0.65);
  for (let i = 0; i < 6; i++) {
    const a = 0.15+i*0.17, d = a+0.17, w = i === 5 ? 0.002 : 0.077;
    b.face(0xb1d6ed, at(a,-0.077), at(a,0.045), at(d,w*0.58), at(d,-w));
    b.face(IVORY, at(a,0.045), at(a,0.09), at(d,w*1.17), at(d,w*0.58));
  }
}
function lantern(b, lit, x, y, z, r) {
  lit.cyl(0xffe98a, x, y, z, r*0.81, r*0.9, r*1.65, 6);
  b.cyl(GOLD, x, y+r, z, r*0.38, r*1.16, r*0.53, 6);
  b.cyl(BRONZE, x, y-r, z, r*1.08, r*0.76, r*0.43, 6);
  b.ring(GOLD, x, y+1.49*r, z, r*0.33, r*0.1);
  for (let i = 0; i < 6; i++) {
    const a = i*PI/3;
    b.cyl(GOLD, x+r*0.91*Math.sin(a), y, z+r*0.91*Math.cos(a), r*0.077, r*0.077, r*1.72, 5);
  }
}

function navigator(root) {
  const b = new Carving(), lit = new Carving(), skin = 0xdd9364, coat = 0x245989;
  for (const s of SIDES) {
    const x = s*0.235, z = s*0.14;
    b.rod(NAVY, [s*0.14,1.02,0], [x,0.34,z], 0.18, 0.115);
    b.cyl(OAK, x, 0.31, z, 0.148, 0.122, 0.42);
    b.cyl(GOLD, x, 0.5, z, 0.16, 0.16, 0.055);
    b.ball(INK, x, 0.15, z+0.07, 0.159, 0.133, 0.24);
    b.face(coat, [s*0.04,1.18,0.17], [s*0.33,1.16,0.12], [s*0.6,0.53,-0.28], [s*0.28,0.42,-0.51]);
    b.rod(GOLD, [s*0.33,1.16,0.12], [s*0.6,0.53,-0.28], 0.022);
    const hand = s < 0 ? [-0.63,1.28,0.26] : [0.58,1.28,0.49];
    b.rod(coat, [s*0.31,1.65,0], [s*0.51,1.29,0.06], 0.17, 0.123);
    b.rod(NAVY, [s*0.51,1.29,0.06], hand, 0.135, 0.096);
    b.ball(GOLD, s*0.37, 1.64, 0, 0.22, 0.102, 0.23);
    b.ball(skin, ...hand, 0.109);
    if (s > 0) cutlass(b, hand, 1);
    b.gem(INK, s*0.14, 2.106, 0.302, 0.033, 0.056, 0.029);
    b.rod(GOLD, [s*0.23,1.67,0.21], [0,1.25,0.31], 0.025);
    for (let k = 0; k < 3; k++) b.ball(LIGHT, s*0.125, 1.24+k*0.12, 0.291, 0.033);
  }
  b.cyl(coat, 0, 1.34, 0, 0.4, 0.29, 0.73);
  b.cyl(NAVY, 0, 0.89, -0.07, 0.32, 0.47, 0.4);
  b.cyl(RED, 0, 1.09, 0, 0.35, 0.35, 0.135);
  b.box(GOLD, 0, 1.09, 0.346, 0.21, 0.16, 0.055);
  b.ball(0x462635, 0, 2.12, -0.064, 0.389, 0.416, 0.39);
  b.ball(skin, 0, 2.1, 0.046, 0.341, 0.36, 0.313);
  b.gem(skin, 0, 2.04, 0.361, 0.065, 0.059, 0.067);
  b.ring(RED, 0, 1.83, 0, 0.316, 0.103, HALF);
  b.face(RED, [-0.16,1.92,-0.14], [-0.38,1.77,-0.18], [-0.83,1.54,-0.79], [-0.7,1.78,-0.85]);
  b.face(RED, [-0.43,1.72,-0.24], [-0.44,1.63,-0.27], [-0.94,1.37,-0.48]);
  b.cyl(IVORY, 0, 2.46, 0, 0.47, 0.39, 0.251, 12);
  b.cyl(NAVY, 0, 2.34, 0, 0.412, 0.39, 0.105, 12);
  b.ball(NAVY, 0, 2.298, 0.232, 0.385, 0.055, 0.311);
  b.ring(GOLD, 0, 2.37, 0, 0.412, 0.019, HALF);
  b.gem(GOLD, 0, 2.45, 0.435, 0.096, 0.136, 0.05);
  b.rod(OAK, [-0.63,0.17,0.26], [-0.63,1.85,0.26], 0.037);
  lantern(b, lit, -0.63, 1.97, 0.26, 0.155);
  glow(root, -0.63, 1.97, 0.45, 1.33, 1.5, 0xffb339, 0.57);
  lit.build(root, true);
  return b.build(root).material;
}

function buccaneer(b, lit, id) {
  const admiral = id === 'mist_admiral', ghost = id === 'corsair' || admiral;
  const coat = admiral ? 0x432968 : ghost ? 0x0a6972 : 0x92223b;
  const eye = ghost ? CYAN : 0xffac30;
  b.cyl(coat, 0, 1.32, 0, 0.46, 0.3, 0.87);
  b.cyl(INK, 0, 1, 0, 0.36, 0.36, 0.15);
  b.box(GOLD, 0, 1, 0.35, 0.22, 0.16, 0.05);
  b.cyl(INK, 0, 1.91, 0, 0.18, 0.15, 0.45);
  b.ball(IVORY, 0, 2.16, 0, 0.415, 0.412, 0.36);
  b.box(0xe5c99b, 0, 1.937, 0.116, 0.48, 0.236, 0.414);
  b.gem(INK, 0, 2, 0.344, 0.053, 0.076, 0.034);
  for (let i = -2; i <= 2; i++) b.box(INK, i*0.08, 1.88, 0.33, 0.021, 0.11, 0.026);
  for (const s of SIDES) {
    const hand = [s*0.68,1.16,0.43];
    b.rod(NAVY, [s*0.19,1,0], [s*0.259,0.45,s*0.12], 0.184, 0.115);
    b.cyl(INK, s*0.259, 0.319, s*0.12, 0.163, 0.128, 0.48);
    b.ball(OAK, s*0.259, 0.14, s*0.12+0.07, 0.18, 0.118, 0.26);
    b.rod(coat, [s*0.37,1.64,0], [s*0.63,1.29,0.04], 0.198, 0.14);
    b.rod(IVORY, [s*0.63,1.29,0.04], hand, 0.088);
    b.ball(IVORY, ...hand, 0.12);
    b.ball(GOLD, s*0.44, 1.687, 0, 0.265, 0.17, 0.31);
    b.ball(NAVY, s*0.44, 1.738, 0, 0.252, 0.144, 0.293);
    b.face(coat, [s*0.44,1.75,-0.1], [0,1.7,-0.1], [0,0.43,-0.48], [s*0.81,0.22,-0.69]);
    b.rod(GOLD, [s*0.44,1.75,-0.1], [s*0.81,0.22,-0.69], 0.023);
    b.ball(INK, s*0.166, 2.151, 0.312, 0.144, 0.121, 0.063, s*0.33);
    if (ghost || s < 0) lit.ball(eye, s*0.166, 2.14, 0.37, 0.078, 0.051, 0.04, s*0.33);
    if (s < 0) b.ring(GOLD, -0.17, 2.145, 0.358, 0.142, 0.025);
    b.face(NAVY, [0,2.32,0.42], [s*0.82,2.5,0], [s*0.47,2.71,0.12], [0,2.88,0.29]);
    b.rod(GOLD, [s*0.82,2.5,0], [0,2.88,0.29], 0.039);
    b.rod(BRONZE, [s*0.82,2.5,0], [0,2.32,0.42], 0.033);
    for (let j = 0; j < 3; j++) b.rod(GOLD, [s*0.04,1.24+j*0.14,0.38], [s*0.28,1.26+j*0.14,0.28], 0.025);
    if (admiral) {
      // Twin broadside guns with recessed barrels and a spectral charge.
      const x = s*0.91;
      b.box(OAK, x, 1, 0.13, 0.53, 0.24, 0.93);
      b.cyl(NAVY, x, 1.32, 0.3, 0.245, 0.33, 1.2, 12, HALF);
      for (const z of [-0.18,0.34,0.87]) b.ring(GOLD, x, 1.32, z, z < 0 ? 0.33 : 0.27, 0.052);
      b.ball(INK, x, 1.32, 0.93, 0.218, 0.218, 0.05);
      lit.ring(CYAN, x, 1.32, 0.97, 0.15, 0.023);
      lit.rod(CYAN, [s*0.33,2.69,0], [s*0.73,3.07,-0.13], 0.113, 0);
    } else if (s < 0) cutlass(b, hand, -1);
    else b.ring(GOLD, ...hand, 0.19, 0.043, 0, 0, -1.6, 1.53*PI);
  }
  b.ball(NAVY, 0, 2.48, -0.07, 0.59, 0.297, 0.41);
  b.gem(LIGHT, 0, 2.59, 0.394, 0.112, 0.157, 0.062);
  lit.gem(eye, 0, 1.68, 0.458, 0.099, 0.149, 0.057);
}

function spellRings(root, radius, y, armor) {
  const rings = [];
  for (let i = 0; i < 2; i++) {
    const pivot = group(root, 0, y + (i ? 0.25 : -0.25), 0);
    pivot.rotation.set(HALF+(i ? 0.23 : -0.22), i ? -0.37 : 0.37, 0);
    const b = new Carving(), r = radius+i*0.13;
    b.ring(i ? CYAN : GOLD, 0, 0, 0, r, armor ? 0.034 : 0.019);
    for (let k = 0; k < 9; k++) {
      const a = k*TAU/9;
      b.gem(i ? GOLD : CYAN, r*Math.cos(a), r*Math.sin(a), 0, 0.069, armor ? 0.186 : 0.088, 0.06, a);
      if (armor) b.ring(k%2 ? 0x78619f : 0x444889, 0, 0, 0, r, 0.078, 0, 0, a+0.07, 0.49);
    }
    rings.push(b.build(pivot, true));
  }
  return rings;
}

function spectre(b, lit, id) {
  const veil = id === 'siren' ? 0x009e99 : id === 'phantom' ? 0x4b62b4 : 0x623590;
  b.ball(veil, 0, 2.28, -0.023, 0.507, 0.61, 0.451);
  b.ball(INK, 0, 2.24, 0.184, 0.374, 0.429, 0.329);
  b.cyl(veil, 0, 1.52, 0, 0.43, 0.229, 0.8);
  for (let i = 0; i < 14; i++) {
    const a = i*TAU/14, edge = a+TAU/14;
    const point = (s,r,y) => [Math.sin(s)*r, y, Math.cos(s)*r];
    const hem = point(a+0.47, 0.58+0.13*Math.cos(i), 0.23+(i%3)*0.135);
    b.face(i%2 ? veil : NAVY, point(a,0.491,1.78), point(edge,0.491,1.78), point(edge+0.19,0.386,0.95), hem);
    lit.rod(CYAN, point(edge+0.19,0.386,0.95), hem, 0.018, 0.003);
  }
  for (const s of SIDES) {
    b.rod(veil, [s*0.34,1.76,0], [s*0.709,1.41,0.03], 0.19, 0.114);
    b.rod(veil, [s*0.709,1.41,0.03], [s*0.92,1.81,0.36], 0.109, 0.207);
    lit.gem(CYAN, s*0.963, 1.932, 0.44, 0.125, 0.183, 0.13, -s*0.4);
    lit.ball(CYAN, s*0.131, 2.29, 0.486, 0.097, 0.035, 0.033, s*0.31);
    b.rod(GOLD, [s*0.316,2.39,0.33], [0,2.64,0.398], 0.037);
    for (let i = 0; i < (id === 'siren' ? 4 : 2); i++) {
      b.rod(i%2 ? GOLD : veil, [s*0.346,2.36-i*0.133,0], [s*(0.75+i*0.081),2.96-i*0.37,-0.33], 0.116, 0);
    }
  }
  b.ring(GOLD, 0, 1.641, 0.48, 0.197, 0.036);
  lit.gem(CYAN, 0, 1.641, 0.504, 0.141, 0.204, 0.106);
}

function colossus(b, lit, id) {
  const mimic = id === 'mimic', elite = id === 'warden_elite';
  const shell = mimic ? OAK : elite ? 0x304772 : 0x457a7c, core = elite ? 0xff8098 : CYAN;
  b.box(shell, 0, 1.624, 0, 1.39, 1.175, 0.818);
  for (const y of [1.08,2.14]) b.box(GOLD, 0, y, 0, 1.44, 0.109, 0.857);
  for (const s of SIDES) {
    b.box(NAVY, s*0.37, 0.774, 0, 0.45, 0.843, 0.524);
    b.box(shell, s*0.404, 0.289, 0.08, 0.583, 0.466, 0.817);
    b.box(GOLD, s*0.4, 0.45, 0.08, 0.614, 0.104, 0.835);
    b.gem(shell, s*0.826, 1.99, 0, 0.575, 0.541, 0.561);
    b.rod(NAVY, [s*0.951,1.86,0], [s*1.125,1.071,0.352], 0.244);
    b.box(shell, s*1.125, 1.016, 0.376, 0.629, 0.784, 0.711, -0.2, 0, s*0.115);
    b.box(GOLD, s*1.131, 1.311, 0.29, 0.71, 0.176, 0.805);
    for (let j = -1; j <= 1; j++) {
      b.box(BRONZE, s*1.125+j*0.203, 0.93, 0.734, 0.162, 0.34, 0.171);
      if (!mimic) b.rod(elite ? GOLD : 0xfa6356, [s*(0.94+j*0.17),2.15,0], [s*(1.29+j*0.29),2.89-j*0.136,-0.16], 0.124, 0.011);
    }
    b.box(GOLD, s*0.525, 1.644, 0.422, 0.107, 1.091, 0.052);
  }
  b.ring(BRONZE, 0, 1.618, 0.472, 0.348, 0.094);
  lit.ring(LIGHT, 0, 1.618, 0.55, 0.302, 0.024);
  lit.gem(core, 0, 1.618, 0.57, 0.228, 0.31, 0.177);
  if (mimic) {
    b.box(INK, 0, 2.386, 0, 1.31, 0.414, 0.817);
    b.box(OAK, 0, 2.72, -0.105, 1.51, 0.44, 0.99, -0.21);
    for (const x of [-0.56,0,0.56]) b.box(GOLD, x, 2.72, -0.105, 0.119, 0.476, 1.021, -0.21);
    for (let i = -3; i <= 3; i++) b.cyl(IVORY, i*0.182, 2.486, 0.416, 0.089, 0, 0.246, 5);
  } else b.gem(shell, 0, 2.506, 0, 0.595, 0.538, 0.538);
  for (const s of SIDES) lit.ball(core, s*0.211, mimic ? 2.791 : 2.529, mimic ? 0.421 : 0.41, 0.131, 0.046, 0.063, s*0.265);
}

// Scratch objects for the moving parts, so that no frame has to allocate anything.
const UP = new T.Vector3(0, 1, 0), DIR = new T.Vector3(), SPOT = new T.Vector3(), SIZE = new T.Vector3();
const TURN = new T.Quaternion(), POSE = new T.Matrix4(), TINT = new T.Color();
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const between = (a, b) => a + Math.random()*(b-a);
const ease = u => 1-(1-u)*(1-u)*(1-u);

// Limbs that bend are instances of one joint: a whole kraken costs two draw calls.
function limb(s, geo, count, paint) {
  const mat = new T.MeshLambertMaterial({ flatShading: true });
  const joints = new T.InstancedMesh(geo, mat, count);
  joints.instanceMatrix.setUsage(T.DynamicDrawUsage);
  joints.frustumCulled = false;
  for (let i = 0; i < count; i++) joints.setColorAt(i, TINT.set(paint(i)));
  s.body.add(joints); s.skins.push(mat);
  return joints;
}
function seat(joints, i, x, y, z, dx, dy, dz, w, h, d = w) {
  TURN.setFromUnitVectors(UP, DIR.set(dx, dy, dz));
  joints.setMatrixAt(i, POSE.compose(SPOT.set(x, y, z), TURN, SIZE.set(w, h, d)));
}

// An arm starts at (x, y, z), heads for `turn` and rolls up from `lean` by `curl`. Lean 0 is straight up, PI is down.
function tentacles(s, arms, n, skin, cup) {
  const hide = limb(s, new T.CylinderGeometry(0.84, 1, 1, 8), arms.length*n, i => skin[i%n%skin.length]);
  const cups = limb(s, new T.SphereGeometry(1, 7, 5), arms.length*n, () => cup);
  s.ticks.push(t => {
    for (let k = 0; k < arms.length; k++) {
      const arm = arms[k]; let x = arm.x, y = arm.y, z = arm.z;
      const sx = Math.sin(arm.turn), cz = Math.cos(arm.turn), ds = arm.long/n, side = Math.sign(arm.curl);
      for (let i = 0; i < n; i++) {
        const u = i/(n-1), sway = 0.34*(0.12+u)*Math.sin(1.7*t + 1.9*k - 3.4*u);
        const lean = arm.lean + arm.curl*u*Math.sqrt(u) + sway, out = Math.sin(lean), up = Math.cos(lean);
        const r = arm.thick*(1-0.86*u), dx = out*sx, dz = out*cz, mx = x+dx*ds/2, my = y+up*ds/2, mz = z+dz*ds/2;
        seat(hide, k*n+i, mx, my, mz, dx, up, dz, r, ds*1.32);
        const nx = up*sx*side, ny = -out*side, nz = up*cz*side;
        seat(cups, k*n+i, mx+nx*r*0.8, my+ny*r*0.8, mz+nz*r*0.8, nx, ny, nz, r*0.46, r*0.3);
        x += dx*ds; y += up*ds; z += dz*ds;
      }
    }
    hide.instanceMatrix.needsUpdate = cups.instanceMatrix.needsUpdate = true;
  });
}

function reefKraken(b, lit, s) {
  const hide = 0x12777f, dark = 0x0c4f5e, coral = 0xff7a5e;
  b.ball(hide, 0, 1.92, -0.1, 0.98, 1.02, 0.86);
  b.ball(hide, 0, 2.74, -0.38, 0.78, 0.86, 0.72);
  b.ball(dark, 0, 1.2, 0, 1.1, 0.52, 0.98);
  b.ball(INK, 0, 1.31, 0.72, 0.36, 0.27, 0.24);
  b.rod(IVORY, [0,1.47,0.86], [0,1.2,1.12], 0.15, 0.01, 5);
  b.rod(IVORY, [0,1.12,0.84], [0,1.3,1.03], 0.12, 0.01, 5);
  for (const x of SIDES) {
    b.ball(INK, x*0.42, 1.94, 0.62, 0.3, 0.25, 0.2, x*0.34);
    lit.ball(0xffd44a, x*0.42, 1.94, 0.72, 0.225, 0.165, 0.135, x*0.34);
    lit.ball(0xfff6c0, x*0.47, 2, 0.83, 0.07, 0.05, 0.04);
    b.box(INK, x*0.41, 1.94, 0.86, 0.05, 0.25, 0.03, 0, 0, x*0.2);
    b.rod(GOLD, [x*0.86,2.27,0.44], [x*0.12,2.02,0.88], 0.1, 0.075);
    // Reef horns: every branch forks once and ends in a lit polyp.
    for (let i = 0; i < 4; i++) {
      const foot = [x*(0.3+0.17*i), 3.24-0.34*i, -0.36+0.05*i], elbow = [x*(0.52+0.27*i), 3.72-0.32*i, -0.42];
      const tip = [x*(0.5+0.38*i), 4.12-0.37*i, -0.5], twig = [x*(0.9+0.29*i), 3.86-0.36*i, -0.28];
      b.rod(coral, foot, elbow, 0.13, 0.09); b.rod(coral, elbow, tip, 0.09, 0.035); b.rod(coral, elbow, twig, 0.07, 0.03);
      lit.ball(0xffe2a0, ...tip, 0.055); lit.ball(0xffe2a0, ...twig, 0.045);
    }
    b.gem(GOLD, x*0.98, 1.5, 0.26, 0.22, 0.32, 0.26, x*0.4);
  }
  for (let i = 0; i < 5; i++) b.gem(i%2 ? GOLD : dark, 0, 2.42+i*0.24, 0.6-i*0.13, 0.2-i*0.018, 0.19, 0.13);
  for (let i = 0; i < 15; i++) {
    const a = i*2.4, y = 1.5+0.115*i, r = 0.9-0.028*i;
    b.cyl(i%3 ? IVORY : 0xffb59a, r*Math.sin(a), y, -0.24+r*Math.cos(a)*(Math.cos(a) > 0.2 ? 0.55 : 0.9), 0.05, 0.1, 0.13, 6, HALF*Math.cos(a), 0, -HALF*Math.sin(a));
  }
  lit.gem(CYAN, 0, 2.36, 0.77, 0.13, 0.2, 0.09);
  tentacles(s, [
    { x: 0.55, y: 0.95, z: 0.5, turn: 0.78, lean: 1.75, curl: -3.3, long: 2.9, thick: 0.29 },
    { x: -0.55, y: 0.95, z: 0.5, turn: -0.78, lean: 1.75, curl: -3.3, long: 2.9, thick: 0.29 },
    { x: 0.85, y: 1, z: 0, turn: 1.62, lean: 1.45, curl: -3.7, long: 3.3, thick: 0.31 },
    { x: -0.85, y: 1, z: 0, turn: -1.62, lean: 1.45, curl: -3.7, long: 3.3, thick: 0.31 },
    { x: 0.6, y: 1.15, z: -0.55, turn: 2.2, lean: 0.95, curl: 3.1, long: 4, thick: 0.33 },
    { x: -0.6, y: 1.15, z: -0.55, turn: -2.2, lean: 0.95, curl: 3.1, long: 4, thick: 0.33 },
  ], 13, [hide, 0x0f6a75], 0xffa08a);
}

function trenchSerpent(b, lit, s) {
  const back = 0x4b2f8f, belly = 0xe8b25a, n = 30;
  // Tail, one and a half coils on the floor, then the neck. Read once: the frames only add the sway.
  const path = [[1.75,0.1,-0.35],[1.2,0.2,-0.98],[0.1,0.25,-1.16],[-0.98,0.27,-0.55],[-0.95,0.29,0.45],[0,0.3,0.95],[0.95,0.34,0.42],[0.8,0.52,-0.42],
    [0.05,0.88,-0.68],[-0.32,1.36,-0.5],[-0.22,1.85,-0.38],[0.02,2.24,-0.18],[0.02,2.44,0.2]];
  const rest = Array.from({ length: n+1 }, (_, i) => {
    const f = i/n*(path.length-1), j = Math.min(path.length-2, Math.floor(f)), t = f-j;
    const [p, q, r, o] = [path[Math.max(0, j-1)], path[j], path[j+1], path[Math.min(path.length-1, j+2)]];
    return q.map((_, k) => 0.5*(2*q[k]+(r[k]-p[k])*t+(2*p[k]-5*q[k]+4*r[k]-o[k])*t*t+(3*q[k]-p[k]-3*r[k]+o[k])*t*t*t));
  });
  const hide = limb(s, new T.CylinderGeometry(0.93, 1, 1, 10), n, i => (i%2 ? back : 0x5f3fae));
  const plates = limb(s, new T.SphereGeometry(1, 8, 5), n, () => belly);
  const fins = limb(s, new T.ConeGeometry(1, 1, 4), n, i => (i%2 ? 0xff6a7d : 0xff9a5c));
  const head = group(s.body, 0, 0, 0), h = new Carving(), glare = new Carving();
  h.ball(back, 0, 0.06, 0.05, 0.36, 0.29, 0.4);
  h.box(back, 0, 0.02, 0.5, 0.42, 0.2, 0.62, 0.1);
  h.box(0x36206b, 0, -0.22, 0.38, 0.36, 0.1, 0.68, 0.36);
  h.box(RED, 0, -0.12, 0.36, 0.28, 0.05, 0.5, 0.2);
  for (const x of SIDES) {
    glare.ball(0xffe04a, x*0.25, 0.15, 0.3, 0.085, 0.07, 0.1);
    h.rod(GOLD, [x*0.34,0.25,0.12], [x*0.13,0.17,0.64], 0.055, 0.03);
    h.rod(IVORY, [x*0.2,0.24,-0.06], [x*0.4,0.62,-0.42], 0.09, 0.05); h.rod(IVORY, [x*0.4,0.62,-0.42], [x*0.36,0.98,-0.5], 0.05, 0.005);
    for (let i = 0; i < 3; i++) h.rod(IVORY, [x*0.17,-0.06,0.76-i*0.17], [x*0.17,-0.26+i*0.03,0.79-i*0.17], 0.038, 0.004, 5);
    for (let i = 0; i < 3; i++) {
      const a = [x*0.3,0.1-i*0.13,-0.02], c = [x*(0.86-i*0.12),0.42-i*0.36,-0.32], d = [x*(0.72-i*0.1),0.14-i*0.3,-0.3];
      h.face(i%2 ? 0xff9a5c : 0xff6a7d, a, c, d); h.rod(GOLD, a, c, 0.025, 0.01, 5);
    }
  }
  s.skins.push(h.build(head).material); glare.build(head, true);
  s.ticks.push(t => {
    let ax = 0, ay = 0, az = 0;
    for (let i = 0; i <= n; i++) {
      const u = i/n, lift = clamp((u-0.55)/0.45), wave = 1.3*t-5*u;
      const x = rest[i][0]+0.2*lift*Math.sin(wave)+0.05*(1-lift)*Math.sin(2.2*t+9*u), y = rest[i][1]+0.06*lift*Math.sin(2*wave), z = rest[i][2]+0.15*lift*Math.cos(0.8*wave);
      if (i) {
        let dx = x-ax, dy = y-ay, dz = z-az; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        const j = i-1, r = 0.33*Math.min(1, 0.16+u*3)*(1-0.24*lift), mx = (x+ax)/2, my = (y+ay)/2, mz = (z+az)/2;
        // The crest stays on the back: up on the coils, behind on the neck.
        const k = dy*0.74-dz*0.67; let nx = -dx*k, ny = 0.74-dy*k, nz = -0.67-dz*k; const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m;
        seat(hide, j, mx, my, mz, dx, dy, dz, r, l*1.4);
        seat(plates, j, mx-nx*r*0.42, my-ny*r*0.42, mz-nz*r*0.42, dx, dy, dz, r*0.76, l*0.62);
        seat(fins, j, mx+nx*r*1.35, my+ny*r*1.35, mz+nz*r*1.35, nx, ny, nz, r*0.3, r*1.15);
      }
      ax = x; ay = y; az = z;
    }
    hide.instanceMatrix.needsUpdate = plates.instanceMatrix.needsUpdate = fins.instanceMatrix.needsUpdate = true;
    head.position.set(ax, ay+0.07, az+0.1); head.rotation.set(0.12+0.06*Math.sin(1.9*t), 0.14*Math.sin(1.3*t-5), 0.05*Math.sin(1.1*t));
  });
}

function leviathanLord(b, lit, s) {
  const hide = 0x7a1836, scale = 0x4c1030, plate = 0xe9b64c;
  b.cyl(hide, 0, 0.62, -0.08, 0.72, 1.08, 1.26, 12); b.cyl(scale, 0, 1.5, -0.04, 0.8, 0.7, 0.66, 12);
  b.ball(hide, 0, 2.08, -0.06, 0.94, 0.66, 0.66); b.ball(scale, 0, 2.5, -0.1, 0.5, 0.44, 0.46);
  for (let i = 0; i < 6; i++) b.box(i%2 ? IVORY : 0xf2cf7e, 0, 0.24+i*0.255, 0.98-i*0.062-(i > 4 ? 0.03 : 0), 0.9-i*0.055, 0.215, 0.12, -0.24);
  for (const y of [0.1,0.95]) b.ring(plate, 0, y, -0.07, y < 0.5 ? 1.1 : 0.94, 0.075, HALF);
  b.gem(plate, 0, 2.06, 0.5, 0.62, 0.52, 0.2); b.ring(IVORY, 0, 2.06, 0.66, 0.29, 0.045); lit.gem(0xffd65a, 0, 2.06, 0.68, 0.2, 0.28, 0.15);
  // The head: long muzzle, hinged jaw, swept horns and the warden's crown.
  b.ball(hide, 0, 3.02, 0.12, 0.43, 0.37, 0.46); b.box(hide, 0, 2.95, 0.62, 0.46, 0.26, 0.62, 0.12); b.box(scale, 0, 2.7, 0.5, 0.4, 0.11, 0.66, 0.34);
  b.box(0xff9a3c, 0, 2.82, 0.5, 0.3, 0.05, 0.5, 0.22); b.cyl(plate, 0, 3.36, 0.02, 0.42, 0.36, 0.17, 10);
  for (let i = 0; i < 7; i++) {
    const a = (i-3)*0.52; b.rod(plate, [0.39*Math.sin(a),3.4,0.02+0.39*Math.cos(a)], [0.47*Math.sin(a),i%2 ? 3.62 : 3.82,0.02+0.47*Math.cos(a)], 0.085, 0.008, 5);
  }
  lit.gem(CYAN, 0, 3.4, 0.43, 0.09, 0.13, 0.06);
  for (const x of SIDES) {
    lit.ball(0xffe45c, x*0.3, 3.06, 0.44, 0.105, 0.06, 0.09, x*0.35); b.rod(plate, [x*0.42,3.24,0.24], [x*0.15,3.1,0.78], 0.075, 0.04);
    b.rod(IVORY, [x*0.3,3.24,-0.1], [x*0.78,3.52,-0.42], 0.135, 0.1); b.rod(IVORY, [x*0.78,3.52,-0.42], [x*0.98,3.98,-0.38], 0.1, 0.055); b.rod(IVORY, [x*0.98,3.98,-0.38], [x*0.84,4.36,-0.16], 0.055, 0.004);
    for (let i = 0; i < 4; i++) b.rod(IVORY, [x*0.19,2.84,0.87-i*0.13], [x*0.2,2.67+i*0.015,0.89-i*0.13], 0.038, 0.004, 5);
    b.gem(plate, x*0.98, 2.38, -0.06, 0.5, 0.36, 0.48, x*0.24); b.gem(scale, x*0.96, 2.2, -0.04, 0.44, 0.34, 0.44);
    for (let i = 0; i < 3; i++) b.rod(IVORY, [x*(0.8+i*0.2),2.62-i*0.09,-0.1], [x*(0.94+i*0.3),3.08-i*0.18,-0.22], 0.1, 0.006, 5);
    const hand = x < 0 ? [-1.24,1.42,0.72] : [1.3,1.3,0.62];
    b.rod(hide, [x*0.98,2.14,0], [x*1.3,1.62,0.14], 0.26, 0.19); b.rod(scale, [x*1.3,1.62,0.14], hand, 0.2, 0.15); b.ring(plate, x*1.29, 1.55, 0.32, 0.21, 0.05, 0.5);
    b.ball(hide, ...hand, 0.19);
    for (let i = -1; i <= 1; i++) b.rod(IVORY, [hand[0]+i*0.11,hand[1]-0.03,hand[2]+0.12], [hand[0]+i*0.17,hand[1]-0.23,hand[2]+0.34], 0.055, 0.004, 5);
    // Wings are fins on gold bones; each one beats on its own hinge.
    const wing = group(s.body, x*0.46, 2.3, -0.5), w = new Carving(), root = [0,0,0], elbow = [x*0.66,0.98,-0.3];
    const tips = [[x*1.55,1.62,-0.46],[x*1.94,0.72,-0.5],[x*1.74,-0.2,-0.44],[x*1.05,-0.86,-0.3],[x*0.1,-0.8,-0.08]];
    w.rod(plate, root, elbow, 0.1, 0.075);
    tips.forEach((tip, i) => {
      if (i < 4) w.rod(plate, i < 3 ? elbow : root, tip, 0.06, 0.012);
      const next = tips[i+1]; if (next) w.face(i%2 ? 0xc2314a : 0x9d2147, i < 3 ? elbow : root, tip, [(tip[0]+next[0])/2*0.9,(tip[1]+next[1])/2+0.06,(tip[2]+next[2])/2], next);
    });
    w.face(0x9d2147, root, elbow, tips[3]);
    s.skins.push(w.build(wing).material);
    s.ticks.push(t => { wing.rotation.y = x*(0.12+0.13*Math.sin(1.5*t)); wing.rotation.z = x*0.07*Math.sin(1.5*t+0.7); });
  }
  // The sceptre is a vault key as tall as its keeper.
  b.rod(plate, [-1.24,0.06,0.72], [-1.24,3.02,0.72], 0.055); b.ring(plate, -1.24, 3.3, 0.72, 0.29, 0.065); lit.gem(CYAN, -1.24, 3.3, 0.72, 0.15, 0.21, 0.15);
  for (const y of [0.24,0.52]) b.box(plate, -1.42, y, 0.72, 0.34, 0.13, 0.08);
  tentacles(s, [
    { x: 0.6, y: 0.42, z: -0.5, turn: 1.9, lean: 1.7, curl: -3.6, long: 3.1, thick: 0.31 }, { x: -0.6, y: 0.42, z: -0.5, turn: -1.9, lean: 1.7, curl: -3.6, long: 3.1, thick: 0.31 },
    { x: 0.62, y: 0.36, z: 0.4, turn: 0.95, lean: 1.72, curl: -3, long: 2, thick: 0.24 }, { x: -0.62, y: 0.36, z: 0.4, turn: -0.95, lean: 1.72, curl: -3, long: 2, thick: 0.24 },
  ], 12, [hide, scale], 0xf2cf7e);
}

// What tells the three cloaked spirits apart: the phantom reads, the wraith reaps, the siren sings.
function relicsOf(id, s) {
  const pivot = group(s.body, 0, 0, 0), b = new Carving(), lit = new Carving();
  if (id === 'phantom') {
    for (const x of SIDES) {
      b.box(0x6b2742, x*0.33, 0, 0, 0.66, 0.05, 0.84, 0, 0, x*0.3); b.box(IVORY, x*0.31, 0.06, 0, 0.58, 0.07, 0.75, 0, 0, x*0.24);
      for (let i = 0; i < 4; i++) lit.box(CYAN, x*0.31, 0.112, -0.23+i*0.15, i%2 ? 0.3 : 0.42, 0.014, 0.036, 0, 0, x*0.24);
      for (let i = 0; i < 4; i++) b.rod(IVORY, [x*(0.12+i*0.16),0.05+i*0.04,0.41], [x*(0.12+i*0.16),0.13+i*0.04,0.57], 0.05, 0.004, 5);
    }
    s.ticks.push(t => { pivot.position.set(0, 1.2+0.07*Math.sin(2.3*t), 0.86); pivot.rotation.set(0.62+0.05*Math.sin(1.4*t), 0, 0.05*Math.sin(1.9*t)); });
  } else if (id === 'wraith') {
    b.rod(OAK, [-0.98,0.12,0.5], [-0.98,2.95,0.38], 0.05); b.ring(GOLD, -0.98, 2.66, 0.39, 0.09, 0.035, HALF);
    for (let i = 0; i < 6; i++) {
      const p = u => [-0.98+1.24*u, 2.95+0.34*Math.sin(2.7*u)-0.46*u*u, 0.42], q = u => [-0.98+1.24*u, 2.95+0.34*Math.sin(2.7*u)-0.46*u*u-0.27*(1-u), 0.42];
      b.face(0xb9c6ee, p(i/6), p((i+1)/6), q((i+1)/6), q(i/6)); lit.rod(CYAN, q(i/6), q((i+1)/6), 0.02, 0.015, 4);
    }
    // Torn lines of text circle the hood.
    const ring = group(s.body, 0, 1.36, 0), torn = new Carving();
    for (let i = 0; i < 9; i++) { const a = i*TAU/9; torn.box(i%3 ? 0xffd98c : CYAN, 1.12*Math.sin(a), 0.2*Math.sin(3*a), 1.12*Math.cos(a), 0.2+0.09*(i%3), 0.055, 0.02, 0, a, 0.2*Math.sin(5*a)); }
    torn.build(ring, true);
    s.ticks.push(t => { ring.rotation.y = 0.75*t; pivot.rotation.z = 0.05*Math.sin(1.6*t); });
  } else {
    for (const x of SIDES) {
      b.rod(GOLD, [x*0.05,0.72,0.74], [x*0.36,1.02,0.76], 0.055, 0.045); b.rod(GOLD, [x*0.36,1.02,0.76], [x*0.3,1.56,0.72], 0.045, 0.04);
      b.ball(GOLD, x*0.3, 1.6, 0.72, 0.075);
      for (let i = 0; i < 2; i++) lit.rod(LIGHT, [x*(0.06+i*0.11),0.86+i*0.06,0.75], [x*(0.06+i*0.11),1.42,0.74], 0.012, 0.012, 4);
    }
    b.rod(GOLD, [-0.33,1.43,0.74], [0.33,1.43,0.74], 0.034);
    for (let i = 0; i < 5; i++) b.gem(i%2 ? 0xff8f84 : 0xffc2a4, (i-2)*0.17, 2.72-Math.abs(i-2)*0.09, 0.27, 0.075, 0.2, 0.07, (2-i)*0.24);
    s.ticks.push(t => { pivot.position.y = 0.04*Math.sin(2.1*t+1); });
  }
  if (b.index.length) s.skins.push(b.build(pivot).material);
  if (lit.index.length) lit.build(pivot, true);
}

function treasureChest(b, lit, s) {
  b.cyl(0x26364f, 0, 0.12, 0, 1.24, 1.36, 0.26, 10); b.ring(GOLD, 0, 0.26, 0, 1.24, 0.04, HALF);
  b.box(OAK, 0, 0.62, 0, 1.6, 0.7, 1.02); b.box(0x5f2b1c, 0, 0.93, 0, 1.44, 0.1, 0.86);
  for (const x of [-0.66,0,0.66]) b.box(GOLD, x, 0.62, 0, 0.15, 0.74, 1.08);
  for (const y of [0.3,0.93]) b.box(BRONZE, 0, y, 0, 1.66, 0.09, 1.07);
  b.gem(LIGHT, 0, 0.78, 0.57, 0.17, 0.21, 0.07); b.box(INK, 0, 0.76, 0.635, 0.045, 0.12, 0.02);
  // The hoard: coins that lie as they fell, then the stones.
  for (let i = 0; i < 46; i++) {
    const a = i*2.4, r = 0.092*Math.sqrt(i), out = i > 37;
    b.cyl(i%3 ? GOLD : LIGHT, out ? (i%2 ? 1 : -1)*(0.5+0.07*(i-37)) : r*Math.sin(a)*1.02, out ? 0.29 : 1.2-r*0.38, out ? 0.72+0.03*(i%4) : r*Math.cos(a)*0.56, 0.1, 0.1, 0.03, 9, 0.4*Math.sin(3*a), 0, 0.4*Math.cos(2*a));
  }
  [[-0.42,1.16,0.2,0xff4f6d],[0.38,1.18,0.16,CYAN],[0.03,1.3,0.12,0x7dffb0],[0.7,0.35,0.86,0xc79bff],[-0.82,0.35,0.74,CYAN]].forEach(([x,y,z,c], i) => lit.gem(c, x, y, z, 0.105, 0.14, 0.105, i));
  const hinge = group(s.body, 0, 0.98, -0.5), lid = new Carving();
  lid.cyl(OAK, 0, 0.02, 0.5, 0.51, 0.51, 1.6, 14, 0, 0, HALF);
  for (const x of [-0.66,0,0.66]) lid.cyl(GOLD, x, 0.02, 0.5, 0.545, 0.545, 0.15, 14, 0, 0, HALF);
  s.skins.push(lid.build(hinge).material);
  glow(s.root, 0, 1.55, 0.1, 3.6, 3.4, 0xffc94d, 0.62); glow(s.root, 0, 0.05, 0.2, 5, 4, 0xffb13d, 0.4, true);
  s.ticks.push(t => { hinge.rotation.x = -1.16+0.03*Math.sin(1.3*t); });
}

function campfireRest(b, lit, s) {
  for (let i = 0; i < 11; i++) { const a = i*TAU/11; b.gem(i%2 ? 0x55657f : 0x3d4a63, 0.72*Math.sin(a), 0.13, 0.72*Math.cos(a), 0.23, 0.19, 0.2, a); }
  for (let i = 0; i < 6; i++) { const a = i*TAU/6+0.2; b.rod(i%2 ? OAK : 0x5f2b1c, [0.6*Math.sin(a),0.1,0.6*Math.cos(a)], [-0.05*Math.sin(a),0.62,-0.05*Math.cos(a)], 0.095, 0.075); }
  for (let i = 0; i < 9; i++) lit.gem(i%2 ? 0xff7a22 : 0xffc04a, 0.36*Math.sin(2.4*i)*Math.sqrt(i/9), 0.12, 0.36*Math.cos(2.4*i)*Math.sqrt(i/9), 0.075);
  // Tripod and pot, a driftwood seat, a bedroll and a lantern for the watch.
  const top = [0,2.06,-0.02];
  for (const p of [[-0.98,0,-0.55],[0.98,0,-0.55],[0,0,0.98]]) b.rod(OAK, p, top, 0.05, 0.04);
  b.rod(BRONZE, top, [0,1.62,-0.02], 0.018); b.ball(NAVY, 0, 1.38, -0.02, 0.29, 0.24, 0.29); b.ring(BRONZE, 0, 1.51, -0.02, 0.25, 0.035, HALF);
  b.cyl(OAK, 1.5, 0.24, 0.24, 0.24, 0.27, 1.5, 9, HALF, 0, 0.3); b.cyl(0xd3a26c, 1.74, 0.24, 0.98, 0.2, 0.2, 0.03, 9, HALF, 0, 0.3);
  b.box(RED, -1.42, 0.09, -0.35, 0.72, 0.13, 1.5, 0, 0.3); b.cyl(IVORY, -1.65, 0.24, -1.02, 0.17, 0.17, 0.74, 9, 0, 0.3, HALF);
  b.rod(OAK, [1.42,0,-0.86], [1.42,1.72,-0.86], 0.05); b.rod(OAK, [1.42,1.66,-0.86], [1.02,1.66,-0.76], 0.035); lantern(b, lit, 1.03, 1.38, -0.76, 0.14);
  s.flames.push(flame(s.body, 0, 0.18, 0, 1.75));
  glow(s.root, 0, 0.05, 0.3, 6.6, 5.4, 0xff7a26, 0.74, true); glow(s.root, 0, 1.2, 0.2, 5.2, 4.6, 0xff8b33, 0.4);
}

function merchantStall(b, lit, s) {
  const cloak = 0x2d5d6b;
  b.box(OAK, 0, 0.5, 0.42, 2.5, 0.86, 0.74); b.box(0xa85a35, 0, 0.98, 0.42, 2.72, 0.12, 0.92); b.box(GOLD, 0, 0.9, 0.86, 2.74, 0.05, 0.05);
  for (let i = -2; i <= 2; i++) b.box(i%2 ? 0x5f2b1c : BRONZE, i*0.5, 0.5, 0.81, 0.42, 0.7, 0.03);
  b.gem(GOLD, 0, 0.52, 0.84, 0.17, 0.22, 0.05);
  for (const x of SIDES) { for (const z of [0.72,-0.62]) b.rod(OAK, [x*1.26,0,z], [x*1.26,z > 0 ? 2.42 : 2.86,z], 0.06); b.ball(GOLD, x*1.26, 2.5, 0.78, 0.08); lantern(b, lit, x*1.12, 2.06, 0.92, 0.135); b.rod(BRONZE, [x*1.12,2.44,0.92], [x*1.12,2.26,0.92], 0.015); }
  // The awning: seven stripes with a scalloped hem.
  for (let i = 0; i < 7; i++) {
    const l = -1.5+i*3/7, r = l+3/7, m = (l+r)/2, c = i%2 ? IVORY : RED;
    b.face(c, [l,2.94,-0.78], [r,2.94,-0.78], [r,2.44,1.06], [l,2.44,1.06]); b.face(c, [l,2.44,1.06], [r,2.44,1.06], [r-0.06,2.24,1.1], [l+0.06,2.24,1.1]); b.face(c, [l+0.06,2.24,1.1], [r-0.06,2.24,1.1], [m,2.13,1.11]);
  }
  // The keeper of the shop: hood, brass spectacles and a white beard.
  b.cyl(cloak, 0, 1.18, -0.26, 0.3, 0.5, 1.2); b.ball(cloak, 0, 1.94, -0.3, 0.36, 0.42, 0.36); b.ball(0xc98a5e, 0, 1.9, -0.13, 0.26, 0.28, 0.23); b.gem(0xb87650, 0, 1.87, 0.12, 0.05, 0.07, 0.07);
  b.gem(IVORY, 0, 1.64, 0.02, 0.2, 0.28, 0.13); b.rod(cloak, [0,2.28,-0.36], [0.1,2.5,-0.62], 0.14, 0.02);
  for (const x of SIDES) { b.ring(GOLD, x*0.105, 1.95, 0.115, 0.075, 0.014); lit.ball(0xfff0b0, x*0.105, 1.95, 0.1, 0.035); b.rod(cloak, [x*0.3,1.6,-0.24], [x*0.5,1.14,0.24], 0.15, 0.13); b.ball(0xc98a5e, x*0.5, 1.12, 0.32, 0.09); }
  // On the counter: tonics, a balance and a globe.
  [[-1.08,0x5ee6a8],[-0.86,0xff6278],[-0.64,0x7ef6ff]].forEach(([x,c]) => { lit.ball(c, x, 1.16, 0.5, 0.095, 0.115, 0.095); b.cyl(IVORY, x, 1.31, 0.5, 0.035, 0.045, 0.1, 7); b.cyl(OAK, x, 1.38, 0.5, 0.042, 0.036, 0.06, 7); });
  b.rod(GOLD, [0.02,1.04,0.64], [0.02,1.56,0.64], 0.03); b.cyl(GOLD, 0.02, 1.06, 0.64, 0.1, 0.16, 0.05); b.rod(GOLD, [-0.24,1.5,0.64], [0.28,1.56,0.64], 0.02);
  for (const [x,y] of [[-0.24,1.27],[0.28,1.33]]) { b.cyl(LIGHT, x, y, 0.64, 0.12, 0.05, 0.05, 10); b.rod(BRONZE, [x,y,0.64], [x,y+0.23,0.64], 0.009); }
  b.cyl(BRONZE, 0.86, 1.08, 0.5, 0.06, 0.14, 0.08); b.ball(0x2f78b0, 0.86, 1.3, 0.5, 0.18); b.ring(GOLD, 0.86, 1.3, 0.5, 0.215, 0.018, 0, 0.5, 0.35); b.gem(0x5fcf80, 0.9, 1.35, 0.6, 0.1, 0.09, 0.09);
  glow(s.root, 0, 1.75, 0.9, 5, 3.8, 0xffb84a, 0.34); glow(s.root, 0, 0.05, 0.9, 5, 3.6, 0xffa03a, 0.38, true);
}

const SPIRITS = ['siren', 'phantom', 'wraith'], CREWS = ['reaver', 'corsair', 'mist_admiral'], GIANTS = ['mimic', 'golem', 'warden_elite'];
const PLACES = { treasure: treasureChest, campfire: campfireRest, merchant: merchantStall };

// Whoever or whatever stands on the right. `root` keeps its place, `body` breathes, lunges and is thrown back.
function buildSubject(parent, roomType, id, boss) {
  const root = group(parent, 0, 0, 0), body = group(root, 0, 0, 0), b = new Carving(), lit = new Carving();
  const place = PLACES[roomType], s = { root, body, skins: [], flames: [], ticks: [], rings: [], aura: null, foe: !place, boss, grow: 1, float: 0, aim: 1.6 };
  if (place) place(b, lit, s);
  else {
    glow(root, 0, 0.032, 0, boss ? 4.6 : 3, boss ? 3.9 : 2.5, INK, 1.25, true);
    if (SPIRITS.includes(id)) { s.float = 0.16; spectre(b, lit, id); relicsOf(id, s); }
    else if (GIANTS.includes(id)) colossus(b, lit, id);
    else if (id === 'serpent') trenchSerpent(b, lit, s);
    else if (id === 'reef_kraken') { s.float = -0.52; reefKraken(b, lit, s); }
    else if (id === 'leviathan_lord') leviathanLord(b, lit, s);
    else buccaneer(b, lit, CREWS.includes(id) ? id : 'reaver');
    if (boss) {
      // Horns and wings stay under the strip at the top; the admiral is a man, so he is the one who grows.
      s.grow = id === 'mist_admiral' ? 1.16 : id === 'reef_kraken' ? 0.94 : 0.84; s.aim = 1.8; s.rings = spellRings(body, id === 'mist_admiral' ? 1.42 : 1.72, id === 'mist_admiral' ? 1.25 : 1.05, id === 'leviathan_lord');
      s.aura = glow(root, 0, 1.9, -1.15, 7.4, 6.6, 0xb14dff, 0);
    }
  }
  if (b.index.length) s.skins.push(b.build(body).material);
  if (lit.index.length) lit.build(body, true);
  return s;
}

// ---------- the effects: every pool is made once and used again ----------
const HOT = { gold: new T.Color(0xffc247), light: new T.Color(0xfff0bd), cyan: new T.Color(0x59eaff), red: new T.Color(0xff4a3d), violet: new T.Color(0xc06bff), ember: new T.Color(0xff8a2e) };

function sparkPool(scene, count) {
  const at = new T.BufferAttribute(new Float32Array(count*3), 3), tint = new T.BufferAttribute(new Float32Array(count*3), 3), power = new T.BufferAttribute(new Float32Array(count), 1);
  const speed = new Float32Array(count*3), life = new Float32Array(count), span = new Float32Array(count), big = new Float32Array(count), fall = new Float32Array(count);
  const geo = new T.BufferGeometry();
  for (const [name, a] of [['position', at], ['tint', tint], ['power', power]]) { a.setUsage(T.DynamicDrawUsage); geo.setAttribute(name, a); }
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { lens: { value: 900 } },
    vertexShader: `attribute vec3 tint; attribute float power; uniform float lens; varying vec3 c;
      void main() { c = tint*min(power*9.0,1.0); vec4 eye = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*eye; gl_PointSize = power*lens/max(-eye.z,0.1); }`,
    fragmentShader: `varying vec3 c;
      void main() {
        float d = 1.0-min(length(2.0*gl_PointCoord-1.0),1.0);
        gl_FragColor = vec4(c+vec3(0.6)*d*d*d, d*d*1.7);
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, mat); points.frustumCulled = false; points.visible = false; scene.add(points);
  let next = 0;
  return {
    lens: mat.uniforms.lens,
    emit(x, y, z, vx, vy, vz, color, size, seconds, drop) {
      const i = next; next = (next+1)%count;
      at.setXYZ(i, x, y, z); tint.setXYZ(i, color.r, color.g, color.b); speed[3*i] = vx; speed[3*i+1] = vy; speed[3*i+2] = vz;
      life[i] = span[i] = seconds; big[i] = size; fall[i] = drop; power.setX(i, size); points.visible = true;
    },
    update(dt) {
      if (!points.visible) return;
      const drag = Math.exp(-1.9*dt); let any = false;
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt; any = any || life[i] > 0;
        const j = 3*i; speed[j] *= drag; speed[j+1] = speed[j+1]*drag-fall[i]*dt; speed[j+2] *= drag;
        at.setXYZ(i, at.getX(i)+speed[j]*dt, Math.max(0.03, at.getY(i)+speed[j+1]*dt), at.getZ(i)+speed[j+2]*dt);
        power.setX(i, big[i]*Math.sqrt(Math.max(0, life[i]/span[i])));
      }
      at.needsUpdate = tint.needsUpdate = power.needsUpdate = true; points.visible = any;
    },
    clear() { life.fill(0); power.array.fill(0); power.needsUpdate = true; points.visible = false; },
  };
}

// The golden pieces of a fallen enemy. They start on its own surface, in its own colours.
function shardPool(scene, count) {
  const mat = new T.MeshLambertMaterial({ flatShading: true, emissive: 0x6b4312 });
  const pieces = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), mat, count);
  pieces.instanceMatrix.setUsage(T.DynamicDrawUsage); pieces.frustumCulled = false; pieces.visible = false;
  for (let i = 0; i < count; i++) pieces.setColorAt(i, HOT.gold);
  scene.add(pieces);
  const part = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 0, life: 0, span: 1 }));
  const from = new T.Vector3(), edge = new T.Vector3(), side = new T.Vector3(), lean = new T.Euler();
  return {
    shatter(subject, cx, cy, cz) {
      const sources = []; subject.body.updateWorldMatrix(true, true); subject.body.traverse(o => { if (o.isMesh && o.geometry.attributes.position.count > 60 || o.isInstancedMesh) sources.push(o); });
      part.forEach((p, i) => {
        const o = sources[i%sources.length], c = o.geometry.attributes.color;
        if (o.isInstancedMesh) { const k = Math.floor(Math.random()*o.count); o.getMatrixAt(k, POSE); from.setFromMatrixPosition(POSE); o.getColorAt(k, TINT); }
        else { // the largest of six random faces: small carved details would otherwise take all the pieces
          const at = o.geometry.attributes.position, idx = o.geometry.index; let best = 0, area = -1;
          for (let t = 0; t < 6; t++) {
            const k = 3*Math.floor(Math.random()*idx.count/3), a = idx.getX(k);
            const size = edge.fromBufferAttribute(at, idx.getX(k+1)).sub(from.fromBufferAttribute(at, a)).cross(side.fromBufferAttribute(at, idx.getX(k+2)).sub(from)).lengthSq();
            if (size > area) { area = size; best = a; }
          }
          from.fromBufferAttribute(at, best); if (c) TINT.setRGB(c.getX(best), c.getY(best), c.getZ(best));
        }
        from.applyMatrix4(o.matrixWorld);
        const out = between(1.1, 2.7); p.x = from.x; p.y = from.y; p.z = from.z;
        p.vx = (from.x-cx)*out+between(-0.7, 0.7); p.vy = (from.y-cy)*out*0.7+between(0.6, 2.4); p.vz = (from.z-cz)*out+between(-0.4, 1);
        p.spin = between(-7, 7); p.size = between(0.06, subject.boss ? 0.23 : 0.18); p.life = p.span = between(0.8, 1.5);
        pieces.setColorAt(i, TINT.lerp(HOT.gold, 0.45));
      });
      pieces.instanceColor.needsUpdate = true; pieces.visible = true; this.update(0);
    },
    update(dt) {
      if (!pieces.visible) return;
      let any = false; const drag = Math.exp(-2.1*dt);
      for (let i = 0; i < count; i++) {
        const p = part[i]; p.life -= dt; any = any || p.life > 0;
        p.vx *= drag; p.vz *= drag; p.vy = p.vy*drag+2.9*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; // they rise: treasure, not rubble
        const left = Math.max(0, p.life/p.span), size = p.size*Math.min(1, 2.2*left), a = p.spin*(p.span-p.life);
        TURN.setFromEuler(lean.set(a, 1.3*a, i)); pieces.setMatrixAt(i, POSE.compose(SPOT.set(p.x, p.y, p.z), TURN, SIZE.set(size*0.6, size*1.5, size*0.8)));
      }
      pieces.instanceMatrix.needsUpdate = true; pieces.visible = any;
    },
    clear() { pieces.visible = false; },
  };
}

// A crescent of light. Under additive blending black is clear, so the colours alone taper it.
function crescent() {
  const n = 24, xyz = [], rgb = [], index = [];
  for (let i = 0; i <= n; i++) {
    const a = (i/n-0.5)*2.5, k = Math.cos(a*PI/2.5), s = Math.sin(a), c = Math.cos(a);
    for (const [r, v] of [[1, 0.1], [1-0.1*k, 1], [1-0.24*k, 0.42], [1-0.62*k, 0]]) { xyz.push(r*c-0.55, r*s, 0); rgb.push(v*k, v*k, v*k); }
    if (i) for (let j = 0; j < 3; j++) { const p = 4*i+j, q = p-4; index.push(q, p, q+1, p, p+1, q+1); }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3)); geo.setIndex(index);
  return geo;
}

function shieldDome(scene) {
  const root = group(scene, 0, 0, 0), b = new Carving();
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { level: { value: 0 }, flare: { value: 0 }, time: { value: 0 }, cool: { value: HOT.cyan }, warm: { value: HOT.gold } },
    vertexShader: `varying vec3 n, eye, p;
      void main() { p = position; vec4 e = modelViewMatrix*vec4(position,1.0); eye = -e.xyz; n = normalMatrix*normal; gl_Position = projectionMatrix*e; }`,
    fragmentShader: `varying vec3 n, eye, p; uniform float level, flare, time; uniform vec3 cool, warm;
      void main() {
        float rim = pow(1.0-abs(dot(normalize(n),normalize(eye))),2.3);
        float a = atan(p.z,p.x)*8.0, h = p.y*9.0;
        float lattice = smoothstep(0.93,1.0,max(abs(sin(a+h)),abs(sin(a-h))))*(1.0-abs(p.y)*0.75);
        float sweep = exp(-18.0*abs(p.y-(fract(time*0.32)*2.6-1.3)));
        vec3 c = mix(cool, warm, clamp(lattice*0.75+smoothstep(0.75,1.0,rim)*0.55+flare*0.35, 0.0, 1.0));
        gl_FragColor = vec4(c*(1.0+0.2*flare), level*(rim*(0.7+0.25*flare)+lattice*(0.17+0.26*flare)+sweep*0.16+0.035+flare*0.06));
        #include <colorspace_fragment>
      }`,
  });
  const dome = mesh(root, new T.SphereGeometry(1, 40, 26), mat, 0, 1.24, 0); dome.scale.setScalar(1.5); dome.renderOrder = 4;
  const crown = group(root, 0, 0.07, 0); b.ring(GOLD, 0, 0, 0, 1.4, 0.032, HALF); b.ring(CYAN, 0, 0, 0, 1.28, 0.016, HALF);
  for (let i = 0; i < 8; i++) { const a = i*PI/4; b.gem(i%2 ? GOLD : CYAN, 1.4*Math.sin(a), 0.03, 1.4*Math.cos(a), 0.075, 0.15, 0.075); }
  b.build(crown, true); root.visible = false;
  return { root, crown, uniforms: mat.uniforms };
}

// A veil over the lens for impact, lightning and fury. `edge` keeps the light on the border, away from the words.
function lensVeil(scene) {
  const mat = new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { tint: { value: new T.Color() }, strength: { value: 0 }, edge: { value: 1 } },
    vertexShader: 'varying vec2 v; void main() { v = position.xy; gl_Position = vec4(position.xy,0.0,1.0); }',
    fragmentShader: `varying vec2 v; uniform vec3 tint; uniform float strength, edge;
      void main() { gl_FragColor = vec4(tint, strength*mix(1.0, smoothstep(0.45,1.45,length(v)), edge));
        #include <colorspace_fragment>
      }`,
  });
  const quad = mesh(scene, new T.PlaneGeometry(2, 2), mat, 0, 0, 0); quad.frustumCulled = false; quad.renderOrder = 99; quad.visible = false;
  return { quad, uniforms: mat.uniforms };
}

function motes(scene) {
  const xyz = Array.from({ length: 210 }, (_, i) => (i%3 === 0 ? between(-8, 8) : i%3 === 1 ? between(0, 6) : between(-6, 4)));
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, lens: { value: 900 }, tint: { value: new T.Color() } },
    vertexShader: `uniform float time, lens; varying float glint;
      void main() {
        vec3 p = position; float seed = position.x*7.3+position.z*3.1;
        p.y = mod(position.y+time*0.16, 6.0); p.x += 0.35*sin(time*0.4+seed); p.z += 0.3*cos(time*0.33+seed);
        glint = (0.35+0.65*abs(sin(time*0.9+seed)))*smoothstep(0.0,0.8,p.y)*smoothstep(6.0,4.6,p.y);
        vec4 e = viewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*e; gl_PointSize = 0.062*lens/max(-e.z,0.1);
      }`,
    fragmentShader: `uniform vec3 tint; varying float glint;
      void main() { float d = 1.0-min(length(2.0*gl_PointCoord-1.0),1.0); gl_FragColor = vec4(tint, d*d*glint*0.8);
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, mat); points.frustumCulled = false; scene.add(points);
  return mat.uniforms;
}

// One jagged stroke of lightning behind the arches, struck when a boss turns.
function stormBolt(scene) {
  const b = new Carving(); let x = 0.4, y = 7.6;
  while (y > 0.2) {
    const nx = clamp(x+between(-0.62, 0.62), -1.2, 1.2), ny = y-between(0.5, 0.95);
    b.rod(0xffffff, [x,y,0], [nx,ny,0], 0.055, 0.04, 5); b.rod(0x6a2fb0, [x,y,-0.03], [nx,ny,-0.03], 0.17, 0.13, 5);
    if (Math.random() < 0.45) b.rod(0xc9a0ff, [nx,ny,0], [nx+between(-1.3, 1.3),ny-between(0.5, 1.1),0], 0.035, 0.004, 4);
    x = nx; y = ny;
  }
  const bolt = b.build(scene, true), m = bolt.material;
  m.transparent = true; m.blending = T.AdditiveBlending; m.depthWrite = false; m.fog = false; bolt.position.z = -4.3; bolt.visible = false;
  return bolt;
}

// A push that springs back, for recoil, and a stroke that goes out fast and comes home slowly, for lunges.
const spring = () => ({ x: 0, v: 0 });
function settle(s, dt) { s.v += (-150*s.x-17*s.v)*dt; s.x += s.v*dt; }
const RISE = 0.11, HOME = 0.3;
const reach = t => (t < 0 || t >= RISE+HOME ? 0 : t < RISE ? 1-(1-t/RISE)**2 : 0.5+0.5*Math.cos(PI*(t-RISE)/HOME));
// A barrage strikes again before the last lunge is home, so the next one starts from where the body is now.
const again = t => RISE*(1-Math.sqrt(1-reach(t)));

/** The 3D chamber behind the dungeon. dungeon.js owns the clock and calls update(dt) once a frame. */
export function createDungeon3D(canvas, { reducedMotion = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.NoToneMapping;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 1, 0.1, 120), still = !!reducedMotion;

  // The biome: the scene holds these very colours, so blending them repaints everything at once.
  const now = {}, goal = {}, TONES = Object.keys(STORM);
  for (const k of TONES) { now[k] = new T.Color(ACTS[0][k]); goal[k] = new T.Color(ACTS[0][k]); }
  const vault = buildVault(scene), dust = motes(scene), bolt = stormBolt(scene);
  scene.background = now.fog; scene.fog = new T.Fog(0, 10, 32); scene.fog.color = now.fog;
  vault.water.deep.value = now.deep; vault.water.tide.value = now.tide; vault.runes.color = now.rune; vault.mist.tint.value = now.rim; dust.tint.value = now.rune;
  const hemi = new T.HemisphereLight(0xffffff, 0x1b2740, 1.75), key = new T.DirectionalLight(0xffdfb0, 2.5), rim = new T.DirectionalLight(0xffffff, 2.2), torch = new T.DirectionalLight(0xff8a3c, 0.9);
  key.position.set(-3.5, 7, 8); rim.position.set(3, 5, -7); torch.position.set(-6, 2.5, -3); rim.color = now.rim; scene.add(hemi, key, rim, torch);

  const heroRoot = group(scene, HERO, 0, FRONT), heroBody = group(heroRoot, 0, 0, 0), heroSkin = navigator(heroBody);
  glow(heroRoot, 0, 0.032, 0, 2.3, 2, INK, 1.2, true); heroRoot.rotation.y = 0.92;
  const ward = shieldDome(scene), veil = lensVeil(scene), sparks = sparkPool(scene, 280), shards = shardPool(scene, 130), arc = crescent();
  const blades = Array.from({ length: 6 }, () => {
    const mat = additive(0xffffff); mat.vertexColors = true; mat.side = T.DoubleSide;
    const m = mesh(scene, arc, mat, 0, 0, 0); m.visible = false; m.renderOrder = 5;
    return { mesh: m, live: false, wait: 0, t: 0, span: 1, size: 1, trail: null, a: new T.Vector3(), b: new T.Vector3() };
  });
  const waves = Array.from({ length: 4 }, () => {
    const m = mesh(scene, new T.TorusGeometry(1, 0.035, 6, 64), additive(0xffffff), 0, 0, 0); m.visible = false; m.renderOrder = 5;
    return { mesh: m, t: 0, span: 1, size: 1 };
  });

  let subject = null, wide = 640, high = 400, home = ACTS[0], gone = true, dead = false, clock = 0, pulse = 0, fresh = true, enter = 1;
  let heroX = HERO, foeX = FOE, storm = 0, stormGoal = 0, guard = 0, guardGoal = 0, flare = 0, hit = 0, hurt = 0, shake = 0, veilPower = 0, boltLeft = 0;
  let heroStroke = -1, foeStroke = -1, fall = -1, eyeX = 0, eyeY = 2.6, eyeZ = 11, lookY = 0.9;
  const heroPush = spring(), foePush = spring(), heroAt = new T.Vector3(), foeAt = new T.Vector3(), cues = [];
  const cue = (seconds, run) => { cues.push({ left: seconds, run }); };
  const flash = (color, power, edge) => { veil.uniforms.tint.value.copy(color); veil.uniforms.edge.value = edge; veilPower = power; };

  function aim() { // where blows land; both move with the layout and with the size of the enemy
    heroAt.set(heroX, 1.35, FRONT); foeAt.set(foeX, subject ? subject.aim : 1.6, BACK);
  }
  function burst(at, count, color, other, speed, size, lift = 0.6, z = 0.5) {
    if (still) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random()*TAU, up = between(-1, 1), flat = Math.sqrt(1-up*up), v = speed*between(0.35, 1);
      sparks.emit(at.x+0.25*flat*Math.cos(a), at.y+0.25*up, at.z+z, v*flat*Math.cos(a), v*up+lift, v*flat*Math.sin(a)*0.7, i%3 ? color : other, size*between(0.55, 1.25), between(0.35, 0.95), 3.2);
    }
  }
  function wave(x, y, z, color, size, span, flat) {
    const w = waves.reduce((old, one) => (one.mesh.visible && one.t/one.span < old.t/old.span ? old : !one.mesh.visible ? one : old.mesh.visible ? one : old));
    w.t = 0; w.span = span; w.size = size; w.mesh.position.set(x, y, z); w.mesh.rotation.x = flat ? HALF : 0; w.mesh.material.color.copy(color); w.mesh.visible = true; w.mesh.scale.setScalar(0.01); w.mesh.material.opacity = 0;
  }
  function cut(from, to, { wait = 0, span = 0.17, size = 1, roll = 0, color = HOT.gold, trail = null, flip = 1 }) {
    const c = blades.find(one => !one.live) || blades[0];
    c.live = true; c.wait = wait; c.t = 0; c.span = span; c.size = size; c.trail = trail; c.a.copy(from); c.b.copy(to);
    if (still) c.a.copy(to); // without motion the cut simply appears where it lands
    c.mesh.rotation.set(0, flip < 0 ? PI : 0, roll); c.mesh.material.color.copy(color); c.mesh.visible = false;
  }
  function strikeFoe(power) {
    if (!subject || gone) return;
    aim(); hit = Math.min(1, 0.55+0.45*power);
    if (still) return;
    foePush.v += 3.4+3.6*power; shake = Math.max(shake, 0.2+0.4*power);
    burst(foeAt, Math.round(20+34*power), HOT.gold, power > 0.8 ? HOT.light : HOT.cyan, 3.6+2.6*power, 0.2+0.09*power);
    wave(foeAt.x, foeAt.y, foeAt.z+0.9, power > 0.6 ? HOT.light : HOT.gold, 1.1+0.9*power, 0.34+0.12*power, false);
  }
  function rest() { // nothing from the last room may reach into the next one
    cues.length = 0; sparks.clear(); shards.clear(); for (const c of blades) { c.live = false; c.mesh.visible = false; } for (const w of waves) w.mesh.visible = false;
    heroStroke = foeStroke = fall = -1; hit = hurt = shake = veilPower = boltLeft = flare = 0; heroPush.x = heroPush.v = foePush.x = foePush.v = 0; guard = guardGoal = 0; bolt.visible = false;
  }
  function tone(palette) { for (const k of TONES) goal[k].set(palette[k]); }
  function paint(share) {
    for (const k of TONES) now[k].lerp(goal[k], share);
    storm += (stormGoal-storm)*share;
    hemi.color.setRGB(1, 1, 1).lerp(now.rim, 0.4); hemi.groundColor.copy(now.deep).lerp(now.tide, 0.25);
    hemi.intensity = 1.75-0.35*storm; key.intensity = 2.5-0.95*storm; rim.intensity = 2.2+2*storm;
  }
  function frame(w, h) {
    // On a tall phone the two stand closer together, and the camera steps back until both fit.
    const aspect = w/Math.max(1, h), lens = Math.tan(camera.fov*PI/360), close = clamp(0.44+0.5*aspect, 0.64, 1);
    // The enemy's plate covers the top right corner, so the picture leans left and a wide boss stands further in.
    heroX = HERO*close; foeX = FOE*close-(subject?.boss ? 0.34 : 0);
    eyeZ = Math.max(10.4, (2.24*close+1.2)/(lens*aspect)+0.5); eyeY = 1.7+0.09*eyeZ; eyeX = aspect > 1.25 ? 0.52 : 0;
    lookY = 1.42-(aspect < 1 ? 0.055 : 0.17)*eyeZ*lens; camera.aspect = aspect; camera.updateProjectionMatrix();
    scene.fog.near = eyeZ+1; scene.fog.far = eyeZ+25;
  }

  function pose(dt) {
    const s = subject, stroke = reach(foeStroke), swing = reach(heroStroke);
    heroRoot.position.set(heroX+(foeX-heroX)*0.2*swing-0.32*heroPush.x, 0, FRONT-0.28*swing);
    heroRoot.rotation.y = 0.92+0.16*swing; heroBody.rotation.set(0.2*swing-0.2*heroPush.x, 0, 0);
    const breath = Math.sin(1.9*clock); heroBody.scale.set(1-0.006*breath, 1+0.012*breath, 1-0.006*breath);
    heroSkin.emissive.setRGB(0.85*hurt, 0.1*hurt, 0.12*hurt);
    if (!s) return;
    const rage = 1+0.55*storm; pulse += still ? 0 : dt*rage;
    const grown = still ? 1 : ease(enter), size = s.grow*(s.boss && wide < high ? 0.8 : 1)*(1+0.05*storm)*(0.82+0.18*grown);
    s.root.position.set(foeX-(foeX-heroX)*(s.boss ? 0.24 : 0.4)*stroke+0.42*foePush.x, -1.5*(1-grown), BACK+(FRONT-BACK)*0.4*stroke-0.12*foePush.x);
    s.root.scale.setScalar(size);
    if (s.foe) {
      const slow = Math.sin(1.55*pulse), k = 0.014*slow;
      s.body.position.y = s.float+(s.float > 0 ? 0.11*Math.sin(1.7*pulse) : 0); s.body.scale.set(1-0.5*k+0.07*hit, 1+k-0.05*hit, 1-0.5*k);
      s.body.rotation.set(0.24*stroke-0.24*foePush.x, 0.05*Math.sin(0.8*pulse), 0.018*Math.sin(1.1*pulse));
    }
    for (const tick of s.ticks) tick(pulse);
    for (let i = 0; i < s.rings.length; i++) s.rings[i].rotation.z = (i ? -0.62 : 0.5)*pulse;
    for (const f of s.flames) flicker(f, clock);
    if (s.aura) s.aura.strength.value = storm*(0.62+0.2*Math.sin(3.1*clock));
    const glare = hit*hit, end = fall >= 0 ? clamp(fall/0.13) : 0, fury = storm*(0.035+0.025*Math.sin(3.1*clock));
    for (const skin of s.skins) skin.emissive.setRGB(0.66*glare+end+fury, 0.52*glare+0.72*end, 0.3*glare+0.3*end+1.3*fury);
  }

  function effects(dt) {
    for (let i = cues.length-1; i >= 0; i--) { const c = cues[i]; c.left -= dt; if (c.left <= 0) { cues.splice(i, 1); c.run(); } }
    for (const c of blades) {
      if (!c.live) continue;
      if (c.wait > 0) { c.wait -= dt; continue; }
      c.t += dt; const u = c.t/c.span, on = Math.min(1, u), left = still ? 1-u/2.4 : u < 1 ? Math.min(1, 6*u) : 1-(u-1)/0.75;
      if (left <= 0 && u > 0) { c.live = c.mesh.visible = false; continue; }
      const m = c.mesh; m.visible = true; m.position.lerpVectors(c.a, c.b, on); m.position.y += 0.16*Math.sin(PI*on); m.scale.setScalar(c.size*(still ? 1 : 0.6+0.5*Math.min(1.5, u))); m.material.opacity = clamp(left);
      if (c.trail && u < 1 && !still) for (let k = 0; k < 2; k++) sparks.emit(m.position.x-0.2, m.position.y+between(-0.7, 0.7)*c.size, m.position.z, between(-0.4, 1), between(-0.3, 0.5), between(-0.4, 0.4), c.trail, between(0.1, 0.22), between(0.2, 0.5), 0.6);
    }
    for (const w of waves) {
      if (!w.mesh.visible) continue;
      w.t += dt; const u = w.t/w.span; if (u >= 1) { w.mesh.visible = false; continue; }
      w.mesh.scale.setScalar(w.size*(still ? 1 : 0.12+0.88*ease(u))); w.mesh.material.opacity = (1-u)*(1-u)*(still ? 0.5 : 1);
    }
    sparks.update(dt); shards.update(dt);
    veilPower *= Math.exp(-8.5*dt); veil.quad.visible = veilPower > 0.004; veil.uniforms.strength.value = veilPower;
    if (boltLeft > 0) { boltLeft -= dt; bolt.visible = boltLeft > 0; bolt.material.opacity = clamp(boltLeft/0.24); }
  }

  const api = {
    resize(w, h, dpr = 1) {
      if (dead) return;
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); wide = w; high = h; frame(w, h);
      sparks.lens.value = dust.lens.value = h*dpr/(2*Math.tan(camera.fov*PI/360)); aim();
    },
    setRoom({ act = 1, roomType = 'combat', enemyId = 'reaver', isBoss = false, phase = 1 } = {}) {
      if (dead) return;
      const place = Object.hasOwn(PLACES, roomType), id = place ? roomType : enemyId || 'reaver', boss = !place && (!!isBoss || BOSSES.includes(id)), name = `${id}|${boss}`;
      rest();
      if (!subject || gone || subject.name !== name) {
        if (subject) release(subject.root);
        subject = buildSubject(scene, roomType, id, boss); subject.name = name; subject.root.rotation.y = place ? -0.34 : -0.66; enter = still || fresh ? 1 : 0;
      }
      gone = false; home = ACTS[act-1] || ACTS[0]; stormGoal = boss && phase > 1 ? 1 : 0; tone(stormGoal ? STORM : home);
      if (fresh || still) paint(1);
      fresh = false; frame(wide, high); aim(); pose(0); renderer.compile(scene, camera);
    },
    playerAttack({ kind = 'strike', crit = false } = {}) {
      if (dead || !subject || gone || !subject.foe) return;
      aim(); heroStroke = still ? -1 : again(heroStroke);
      const from = SPOT.set(heroX+0.75, 1.5, FRONT+0.15), to = SIZE.copy(foeAt); to.x -= 0.25; to.z += 1;
      if (kind === 'skill') { // three cuts, the last one gold and the largest
        cut(from, to, { span: 0.15, size: 1.15, roll: 0.75, color: HOT.cyan, trail: HOT.cyan }); cut(from, to, { wait: 0.07, span: 0.15, size: 1.3, roll: -0.75, color: HOT.cyan, trail: HOT.cyan });
        cut(from, to, { wait: 0.15, span: 0.16, size: 1.85, roll: 0.05, color: HOT.gold, trail: HOT.light });
        cue(0.15, () => strikeFoe(0.3)); cue(0.22, () => strikeFoe(0.4)); cue(0.31, () => { strikeFoe(1); if (!still) { flash(HOT.light, 0.2, 0.75); wave(foeX, 0.08, BACK, HOT.cyan, 3.1, 0.6, true); } });
      } else {
        cut(from, to, { span: 0.16, size: crit ? 1.6 : 1.15, roll: -0.42, color: HOT.gold, trail: HOT.gold });
        if (crit) cut(from, to, { wait: 0.05, span: 0.16, size: 1.5, roll: 0.6, color: HOT.cyan, trail: HOT.cyan });
        cue(crit ? 0.18 : 0.14, () => strikeFoe(crit ? 0.9 : 0.35));
      }
    },
    playerGuard({ active = true } = {}) {
      if (dead) return;
      if (!active) { if (guardGoal && guard > 0.5) { aim(); burst(heroAt, 22, HOT.cyan, HOT.gold, 2.4, 0.16, 0.4); } guardGoal = 0; return; }
      guardGoal = 1; flare = still ? 0.25 : 1; if (still) guard = 1; else { aim(); wave(heroX, 0.08, FRONT, HOT.cyan, 2.1, 0.5, true); burst(heroAt, 18, HOT.cyan, HOT.gold, 1.9, 0.15, 1.3); }
    },
    enemyAttack({ dmg = 10, blocked = false } = {}) {
      if (dead || !subject || gone || !subject.foe) return;
      aim(); const power = clamp(dmg/26, 0.22, 1), at = SPOT.copy(heroAt); at.z += 0.75;
      if (!still) foeStroke = again(foeStroke);
      if (!blocked) { const from = SIZE.copy(at); from.x += 1.1; from.y += 0.25; for (let i = 0; i < (power > 0.6 ? 3 : 2); i++) cut(from, at, { wait: 0.05+0.025*i, span: 0.1, size: 0.95+0.5*power-0.14*i, roll: 0.5-0.42*i, color: storm > 0.5 ? HOT.violet : HOT.red, flip: -1 }); }
      cue(RISE, () => {
        aim();
        if (blocked) { flare = still ? 0.3 : 1; shake = Math.max(shake, still ? 0 : 0.16+0.14*power); burst(heroAt, 26, HOT.cyan, HOT.gold, 3.4, 0.19, 0.6, 0.9); if (!still) wave(heroX+0.95, 1.4, FRONT+0.8, HOT.cyan, 1.1, 0.34, false); return; }
        hurt = still ? 0.45 : 1; flash(HOT.red, (still ? 0.16 : 0.26)+0.26*power, 1); if (guard > 0.4) flare = 0.8;
        if (still) return;
        shake = Math.max(shake, 0.34+0.62*power); heroPush.v += 4+4*power; burst(heroAt, Math.round(16+26*power), HOT.red, HOT.ember, 3.4+2*power, 0.2);
      });
    },
    setBossPhase(phase = 2) {
      if (dead || !subject) return;
      if (phase < 2) { stormGoal = 0; tone(home); return; }
      if (stormGoal || gone) return;
      stormGoal = 1; tone(STORM); if (still) return;
      // One strike with one echo: dramatic, and still far below the rate at which flashing is unsafe.
      aim(); bolt.position.x = foeX-0.5; boltLeft = 0.34; flash(HOT.violet, 0.4, 0.35); shake = 1; hit = 1;
      wave(foeX, 0.08, BACK, HOT.violet, 4.6, 0.95, true); wave(foeAt.x, foeAt.y, foeAt.z+0.9, HOT.gold, 2.5, 0.7, false); burst(foeAt, 70, HOT.violet, HOT.gold, 5.4, 0.27, 1.2);
      cue(0.4, () => { bolt.position.x = foeX+0.9; boltLeft = 0.2; flash(HOT.violet, 0.2, 0.5); shake = Math.max(shake, 0.5); });
    },
    enemyDefeat() {
      if (dead || !subject || gone || fall >= 0 || !subject.foe) return;
      foeStroke = -1; fall = 0; stormGoal = 0; tone(home); const end = subject, big = end.boss;
      cue(0.75, () => { guardGoal = 0; }); // the fight is over, and so is its shield
      cue(still ? 0.3 : 0.14, () => {
        aim(); if (!still) shards.shatter(end, foeAt.x, foeAt.y-0.3, foeAt.z);
        end.root.visible = false; gone = true; fall = -1; wave(foeX, 0.08, BACK, HOT.gold, big ? 5.4 : 3.6, big ? 1.15 : 0.85, true);
        if (still) return;
        wave(foeAt.x, foeAt.y, foeAt.z+0.8, HOT.light, big ? 3 : 2, 0.6, false); flash(HOT.gold, big ? 0.34 : 0.2, 0.6); shake = big ? 1 : 0.5; burst(foeAt, big ? 110 : 60, HOT.gold, HOT.light, big ? 6 : 4.4, 0.26, 2);
      });
    },
    update(dt = 0) {
      if (dead) return;
      const step = clamp(Number(dt) || 0, 0, 0.05); if (!still) clock += step;
      paint(1-Math.exp(-(stormGoal ? 6 : 3.2)*step)); effects(step);
      const fade = Math.exp(-6.5*step); hit *= fade; hurt *= fade; flare *= Math.exp(-3.4*step); shake *= Math.exp(-5.2*step);
      if (heroStroke >= 0 && (heroStroke += step) >= RISE+HOME) heroStroke = -1;
      if (foeStroke >= 0 && (foeStroke += step) >= RISE+HOME) foeStroke = -1;
      if (fall >= 0) fall += step;
      enter = Math.min(1, enter+step/0.55); settle(heroPush, step); settle(foePush, step); pose(step);
      guard += (guardGoal-guard)*(1-Math.exp(-(guardGoal ? 13 : 7)*step));
      ward.root.visible = guard > 0.01;
      if (ward.root.visible) { const u = ward.uniforms; u.level.value = guard; u.flare.value = flare; u.time.value = clock; ward.root.position.set(heroX, 0, FRONT); ward.root.scale.setScalar((still ? 1 : 0.72+0.28*guard)*(1+0.05*flare)); ward.crown.rotation.y = 0.6*clock; }
      vault.water.time.value = dust.time.value = clock; vault.mist.strength.value = 0.38+0.2*storm+0.03*Math.sin(0.7*clock);
      for (let i = 0; i < vault.torches.length; i++) flicker(vault.torches[i], clock+7.3*i);
      torch.intensity = 0.9+0.12*Math.sin(9*clock)*Math.sin(5.3*clock);
      const jolt = shake*shake*0.17, drift = still ? 0 : 1;
      camera.position.set(eyeX+drift*0.1*Math.sin(0.31*clock)+jolt*Math.sin(71*clock), eyeY+drift*0.05*Math.sin(0.43*clock)+jolt*Math.sin(83*clock+1), eyeZ);
      camera.lookAt(eyeX+0.4*jolt*Math.sin(97*clock), lookY, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      if (dead) return;
      dead = true; cues.length = 0; subject = null; release(scene);
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
  api.resize(canvas.clientWidth || 640, canvas.clientHeight || 400, 1); paint(1);
  return api;
}
