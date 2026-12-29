// 29.12.2026 — The shipyard and the sea share the same models, scale and pivot.
// The bow points down -Z. The waterline is y=0. No renderer or DOM is needed to read a save.
import { CanvasTexture, SRGBColorSpace } from './three.js';

export const SHIP_CLASSES = [
  { id: 'sloop', name: 'Harbour Sloop', rank: 'Band 6.0', desc: 'Agile clinker-built coastal sloop with brass bow lantern.', unlock: { lanterns: 0, beacons: 0 }, hullColor: '#8d552b', trimColor: '#e6c57a', accentColor: '#bc2130' },
  { id: 'brigantine', name: 'Emerald Brigantine', rank: 'Band 7.0', desc: 'Twin-masted brigantine with curved fore-sail and emerald sheer strake.', unlock: { lanterns: 10, beacons: 1 }, hullColor: '#255c4b', trimColor: '#f0cf7b', accentColor: '#1f7a5a' },
  { id: 'galleon', name: 'Gilded Galleon', rank: 'Band 8.0', desc: 'High sterncastle gallery, twin brass broadside cannons, and gold-ribbed hull.', unlock: { lanterns: 40, beacons: 2 }, hullColor: '#5e2c26', trimColor: '#f7ca57', accentColor: '#c92a37' },
  { id: 'caravel', name: 'Band 9 Star-Caravel', rank: 'Band 9.0', desc: 'Celestial azure-and-gold flagship with twin lantern booms and compass crown.', unlock: { lanterns: 80, beacons: 4 }, hullColor: '#1e3a6e', trimColor: '#ffd966', accentColor: '#4cc9ff' },
];
export const SAIL_EMBLEMS = [
  { id: 'tick', name: 'Voyage Tick', desc: 'Classic crimson mark of mastery.' },
  { id: 'compass', name: 'Compass Rose', desc: 'Eight-point navigator emblem in gold.' },
  { id: 'owl', name: 'Athena Owl', desc: 'Academic band-9 wisdom crest.' },
  { id: 'crown', name: 'Band 9 Crown', desc: 'Royal three-peak laureate crest.' },
];
export const FIGUREHEADS = [
  { id: 'lantern', name: 'Brass Lantern', desc: 'Warm guiding beacon at the bowsprit.' },
  { id: 'dolphin', name: 'Gilded Dolphin', desc: 'Leaping sea-companion carved in gold.' },
  { id: 'phoenix', name: 'Crimson Phoenix', desc: 'Spread-wing figurehead for bold voyages.' },
  { id: 'astrolabe', name: 'Celestial Astrolabe', desc: 'Spinning twin brass rings on the bow.' },
];
export const DEFAULT_SHIP = { shipClass: 'sloop', emblem: 'tick', figurehead: 'lantern' };

const choice = (list, id) => list.find(item => item.id === id) || list[0];
export function readShipSpec(save) {
  const spec = save?.ship;
  return {
    shipClass: choice(SHIP_CLASSES, spec?.shipClass).id,
    emblem: choice(SAIL_EMBLEMS, spec?.emblem).id,
    figurehead: choice(FIGUREHEADS, spec?.figurehead).id,
  };
}

export function isShipUnlocked(shipClassId, save) {
  const ship = SHIP_CLASSES.find(c => c.id === shipClassId);
  if (!ship) return false;
  if (shipClassId === 'sloop') return true;
  const stars = save?.cove?.stars;
  if (shipClassId === 'brigantine') {
    const count = typeof stars === 'number' ? stars : Array.isArray(stars) ? stars.length
      : Object.values(stars || {}).reduce((n, ids) => n + (Array.isArray(ids) ? ids.length : Number(ids) || 0), 0);
    if (count >= 6) return true;
  }
  const beacons = Object.values(save?.cove?.beacons || {}).filter(Boolean).length;
  // Version 1 saves record the day of the first clean recall in "lit".
  const lanterns = Object.values(save?.words || {}).filter(w => w?.stage >= 1 || w?.right > 0 || w?.lit).length;
  return lanterns >= ship.unlock.lanterns && beacons >= ship.unlock.beacons;
}

const PI = Math.PI, TAU = 2 * PI;
const NAVY = '#192d4a', GOLD = '#edb449', IVORY = '#fff2cf', WOOD = '#683b25', ROPE = '#43342c';
const SIDES = [-1, 1], STILL = {};
export function drawEmblemSail(emblemId, accentColor = '#bc2130', label = '') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d');
  const circle = (x, y, r, fill, outline, width = 2) => {
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (outline) { c.lineWidth = width; c.strokeStyle = outline; c.stroke(); }
  };
  const polygon = (color, ...xy) => {
    c.beginPath(); c.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
    c.closePath(); c.fillStyle = color; c.fill();
  };
  const cloth = c.createLinearGradient(0, 0, 240, 256);
  cloth.addColorStop(0, label ? accentColor : '#e8cf9c');
  cloth.addColorStop(0.46, label ? accentColor : '#fffdf1');
  cloth.addColorStop(1, label ? accentColor : '#eddab5');
  c.fillStyle = cloth; c.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    c.fillStyle = x % 32 ? '#fff9e812' : '#4b362121'; c.fillRect(x, 0, 1, 256);
    c.fillStyle = '#422b1809'; c.fillRect(0, x, 256, 1);
  }
  c.strokeStyle = label ? IVORY : '#a98a59'; c.lineWidth = 2;
  c.strokeRect(4, 4, 248, 248); c.setLineDash([4, 4]); c.lineWidth = 1;
  c.strokeRect(10, 10, 236, 236); c.setLineDash([]);
  for (const x of [10, 246]) for (let y = 14; y < 256; y += 57) circle(x, y, 3.5, ROPE, GOLD);
  c.translate(128, 128);
  if (label) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 162px "Young Serif", Georgia, serif';
    c.strokeStyle = '#16274688'; c.lineWidth = 6; c.strokeText(label, 0, 9, 194);
    c.fillStyle = '#ffffff'; c.fillText(label, 0, 9, 194);
  } else if (emblemId === 'compass') {
    circle(0, 0, 68, NAVY, '#aa7327', 5); circle(0, 0, 55, null, GOLD);
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 63 : 97;
      polygon('#a96520', -15, -11, 0, -r, 15, -11, 0, 2);
      polygon('#ffdf7e', -13, -12, 0, -r + 5, 0, 0);
      c.rotate(PI / 4);
    }
    circle(0, 0, 14, accentColor, IVORY, 4);
  } else if (emblemId === 'owl') {
    polygon(NAVY, -78, -72, -26, -53, 26, -53, 78, -72, 61, 34, 0, 88, -61, 34);
    for (const s of SIDES) {
      circle(s * 32, -11, 29, IVORY, GOLD, 5); circle(s * 32, -11, 15, NAVY);
      circle(s * 32 - 4, -16, 5, IVORY);
      for (let i = 0; i < 3; i++) polygon(accentColor, s * 16, 23 + 12*i, s * 54, 16 + 8*i, s * 16, 32 + 12*i);
    }
    polygon(GOLD, -12, 14, 0, 8, 12, 14, 0, 33);
  } else if (emblemId === 'crown') {
    polygon(NAVY, -83, -46, -40, -13, 0, -77, 40, -13, 83, -46, 60, 46, -60, 46);
    polygon('#d79a2d', -73, -31, -37, -3, 0, -65, 37, -3, 73, -31, 55, 34, -55, 34);
    for (const s of [-1, 0, 1]) circle(s * 82, s ? -47 : -76, 9, accentColor, NAVY, 3);
    polygon(accentColor, -14, 6, 0, -15, 14, 6, 0, 26);
    c.fillStyle = NAVY; c.fillRect(-60, 52, 120, 10);
    for (const s of SIDES) for (let i = 0; i < 5; i++) {
      c.beginPath(); c.ellipse(s * (29 + i * 16), 85 - i * i * 3, 13, 5, s * (0.3 - i * 0.38), 0, TAU);
      c.fillStyle = '#ad7322'; c.fill();
    }
  } else {
    c.beginPath(); c.moveTo(-80, -5); c.quadraticCurveTo(-49, 14, -25, 70);
    c.quadraticCurveTo(11, -20, 80, -80); c.lineWidth = 24;
    c.strokeStyle = accentColor; c.lineJoin = c.lineCap = 'round'; c.stroke();
  }
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  return map;
}

function place(parent, object, x = 0, y = 0, z = 0) {
  object.position.set(x, y, z); parent.add(object); return object;
}

// Fold fixed fittings into a single indexed mesh per moving part. Preserve smooth
// normals on turned brass and flat normals on the facets of a plank or a roof.
class Batch {
  constructor(T) {
    this.T = T; this.positions = []; this.colors = []; this.normals = []; this.indices = [];
    this.v = new T.Vector3(); this.q = new T.Quaternion(); this.euler = new T.Euler(); this.up = new T.Vector3(0, 1, 0);
    this.color = new T.Color();
  }
  put(geometry, color, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const { position, normal } = geometry.attributes, index = geometry.index, offset = this.positions.length / 3;
    const v = this.v, q = rx === null ? this.q : this.q.setFromEuler(this.euler.set(rx, ry, rz));
    this.color.set(color);
    for (let i = 0; i < position.count; i++) {
      v.set(position.getX(i)*sx, position.getY(i)*sy, position.getZ(i)*sz).applyQuaternion(q);
      this.positions.push(x + v.x, y + v.y, z + v.z);
      v.set(normal.getX(i)/sx, normal.getY(i)/sy, normal.getZ(i)/sz).normalize().applyQuaternion(q);
      this.normals.push(v.x, v.y, v.z);
      this.colors.push(this.color.r, this.color.g, this.color.b);
    }
    for (let i = 0; i < (index ? index.count : position.count); i++) this.indices.push(offset + (index ? index.getX(i) : i));
    geometry.dispose();
  }
  box(c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    this.put(new this.T.BoxGeometry(w, h, d), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  cyl(c, x, y, z, top, bottom, height, n = 12, rx = 0, ry = 0, rz = 0) {
    this.put(new this.T.CylinderGeometry(top, bottom, height, n), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  ball(c, x, y, z, w, h = w, d = w, rx = 0, ry = 0, rz = 0) {
    this.put(new this.T.SphereGeometry(1, 10, 7), c, x, y, z, w, h, d, rx, ry, rz);
  }
  ring(c, x, y, z, radius, tube, rx = 0, ry = 0, rz = 0, arc = TAU) {
    this.put(new this.T.TorusGeometry(radius, tube, 6, 24, arc), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  rod(c, a, b, radius, tip = radius, n = 6) {
    const v = this.v.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]), length = v.length();
    this.q.setFromUnitVectors(this.up, v.normalize());
    this.put(new this.T.CylinderGeometry(tip, radius, length, n), c, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, 1, 1, 1, null);
  }
  face(color, a, b, c, d) {
    const offset = this.positions.length / 3, v = this.v;
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    v.set(uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx).normalize(); this.color.set(color);
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.positions.push(...p); this.normals.push(v.x, v.y, v.z); this.colors.push(this.color.r, this.color.g, this.color.b);
    }
    this.indices.push(offset, offset+1, offset+2);
    if (d) this.indices.push(offset, offset+2, offset+3);
  }
  mesh(parent, x = 0, y = 0, z = 0, lit = false) {
    const T = this.T, geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3)); geo.setIndex(this.indices);
    const Material = lit ? T.MeshBasicMaterial : T.MeshLambertMaterial;
    return place(parent, new T.Mesh(geo, new Material({ vertexColors: true, side: T.DoubleSide })), x, y, z);
  }
}

function disposeModel(group) {
  const resources = new Set();
  group.traverse(o => {
    if (o.isInstancedMesh) resources.add(o);
    if (o.geometry) resources.add(o.geometry);
    if (o.material) {
      resources.add(o.material);
      if (o.material.map) resources.add(o.material.map);
      if (o.material.emissiveMap) resources.add(o.material.emissiveMap);
    }
  });
  for (const item of resources) item.dispose();
  group.removeFromParent(); group.clear();
}

// Cross-sections narrow sharply at the stem and terminate in a square transom.
// Each strake overhangs the one below it. The last strip closes under the keel.
function carveHull(b, hull, trim, accent, castle) {
  const section = t => {
    const z = -2.78 + t * 5.04, w = 0.045 + Math.sin(t * 2.36) ** 0.83 * (castle ? 1.05 : 0.96);
    const y = 1 + 0.46 * (1-t) ** 5 + (castle ? 0.53 : 0.21) * t ** 5;
    return { w, y, z };
  };
  const point = (v, s, i, lip = 0) => [s * (v.w * [1, 1, 0.97, 0.88, 0.72, 0.45, 0][i] + lip),
    v.y * (1 - i / 6) - 0.47 * i / 6, v.z * (1 - i*i * 0.003)];
  const colors = [accent, hull, new b.T.Color(hull).multiplyScalar(0.82), hull, '#502f2a', NAVY];
  for (let j = 0; j < 16; j++) {
    const a = section(j/16), d = section((j+1)/16);
    for (const s of SIDES) {
      for (let i = 0; i < 6; i++) {
        const p = point(a,s,i), q = point(d,s,i), r = point(d,s,i+1,0.025), u = point(a,s,i+1,0.025);
        b.face(colors[i], p, q, r, u);
        b.face(i === 0 ? trim : WOOD, u, r, point(d,s,i+1), point(a,s,i+1));
        if (castle && j % 3 === 2 && i < 4) b.rod(trim, p, u, 0.035);
        if (j === 15 || j === 0) {
          const end = j ? d : a;
          b.face(colors[i], point(end,-1,i), point(end,-1,i+1), point(end,1,i+1), point(end,1,i));
        }
      }
      b.rod(WOOD, point(a,s,0), point(d,s,0), 0.065);
      b.rod(trim, point(a,s,1,0.03), point(d,s,1,0.03), 0.025);
      if (j % 2 === 0 && j > 1 && j < 15) {
        const x = s * (a.w * 0.965 + 0.038), y = a.y * 0.63 - 0.16, z = a.z * 0.985;
        b.cyl(NAVY,x,y,z,0.105,0.105,0.08,12,0,0,PI/2);
        b.ring(trim,x+s*0.04,y,z,0.095,0.025,0,PI/2);
      }
    }
    const board = (v, s) => [s * v.w, v.y - 0.085, v.z];
    b.face(j%2 ? '#bd8050' : '#d69d64', board(a,-1), board(d,-1), board(d,1), board(a,1));
    b.rod(ROPE, board(a,-1), board(a,1), 0.01);
  }
  b.rod(WOOD,[0,-0.41,-2.5],[0,-0.41,2.02],0.12);
  b.rod(trim,[0,-0.41,-2.5],[0,1.46,-2.79],0.055,0.09);
  const deck = castle ? 1.73 : 1.23;
  b.box(hull,0,(deck+0.94)/2,1.62,1.55,deck-0.94,1.32);
  for (let j = 0; j < 9; j++) b.box(j%2 ? '#daa067' : '#c48a54',(j-4)*0.18,deck,1.63,0.17,0.085,1.42);
  b.box(trim,0,deck-0.045,2.32,1.73,0.085,0.08);
  for (const s of SIDES) {
    for (const z of [1.02,1.68,2.28]) b.cyl(trim,s*0.79,deck+0.15,z,0.028,0.048,0.31,6);
    b.box(WOOD,s*0.79,deck+0.31,1.65,0.085,0.08,1.34);
    for (let j = 0; j < 3; j++) b.box(WOOD,s*0.54,0.97+(deck-0.96)*j/3,0.48+j*0.17,0.38,0.09,0.19);
  }
  if (castle) {
    b.box(NAVY,0,1.37,2.3,1.58,0.5,0.08);
    for (let i = -2; i <= 2; i++) {
      b.box(trim,i*0.3,1.37,2.35,0.26,0.4,0.065);
      b.box(IVORY,i*0.3,1.37,2.39,0.2,0.34,0.025);
      b.box(WOOD,i*0.3,1.37,2.41,0.024,0.34,0.02);
    }
    b.box(trim,0,1.08,2.31,1.7,0.075,0.22);
  }
  return deck;
}

// The curved cloth is in local space. Stretching only its depth lets the wind fill
// the sail without rebuilding the position/normal buffers on every frame.
function clothGeometry(T, jib) {
  const g = new T.BufferGeometry(), pos = [], uv = [], idx = [];
  const cols = 14, rows = 12;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i/cols, v = j/rows, a = j*(cols+1)+i;
    const bow = Math.sin(PI*v) * (0.26 + 2.96*u*(1-u));
    if (jib) pos.push(0.05 + 0.78 * v * Math.sin(PI*u), -2.54*v + 0.25*u*v, -1.93*u*(0.02+v));
    else pos.push((u-0.5)*(3.08+v*0.42), -2.8*v - 0.12*Math.sin(PI*u)*v, 0.83*v - bow - 0.038*Math.sin(PI*8*u)*v);
    uv.push(u,1-v);
    if (i < cols && j < rows) idx.push(a,a+cols+1,a+1,a+1,a+cols+1,a+cols+2);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function buildFigurehead(T, group, id, trim, accent, z) {
  const pivot = place(group, new T.Group(), 0, 1.94, z), b = new Batch(T);
  const rings = [];
  const lantern = place(pivot, new T.Mesh(new T.IcosahedronGeometry(id === 'lantern' ? 0.19 : 0.095, 1),
    new T.MeshBasicMaterial({ color: '#ffea94' })), 0, id === 'astrolabe' ? 0.16 : id === 'lantern' ? 0.12 : -0.13);
  b.cyl(trim,0,-0.06,0,0.16,0.12,0.18);
  if (id === 'dolphin') {
    b.ball(trim,0,0.25,0,0.16,0.19,0.42,0.58);
    b.ball(trim,0,0.42,-0.28,0.18,0.18,0.2);
    b.rod(GOLD,[0,0.43,-0.36],[0,0.46,-0.63],0.09,0.04);
    b.rod(trim,[0,0.36,0.04],[0,0.63,0.22],0.11,0.008);
    for (const s of SIDES) {
      b.ball(NAVY,s*0.147,0.48,-0.35,0.032);
      b.rod(trim,[0,0.07,0.29],[s*0.29,0.03,0.45],0.08,0.008);
      b.rod(GOLD,[0,0.28,-0.06],[s*0.32,0.12,0.11],0.065,0.01);
    }
  } else if (id === 'phoenix') {
    b.ball('#b42536',0,0.24,0,0.12,0.31,0.14,0.4);
    b.ball('#df3f2a',0,0.51,-0.16,0.145);
    b.rod(trim,[0,0.52,-0.2],[0,0.44,-0.44],0.085,0.008);
    for (const s of SIDES) for (let i = 0; i < 5; i++) {
      b.rod(i%2 ? '#ce2538' : '#ff7430',[s*0.06,0.18,0],[s*(0.46+i*0.08),0.86-i*0.15,0.24+i*0.036],0.11,0.005);
      b.ball(trim,s*0.116,0.55,-0.204,0.023);
    }
  } else if (id === 'astrolabe') {
    for (let i = 0; i < 2; i++) {
      const half = new Batch(T);
      half.ring(trim,0,0,0,0.37-i*0.09,0.026);
      for (const s of SIDES) half.ball(i ? accent : GOLD,0,s*(0.37-i*0.09),0,0.048);
      rings.push(half.mesh(pivot,0,0.16));
    }
  } else {
    b.cyl(trim,0,0.34,0,0.07,0.25,0.14,8);
    b.ring(trim,0,0.47,0,0.082,0.022);
    for (const x of SIDES) for (const s of SIDES) b.cyl(trim,x*0.13,0.12,s*0.13,0.018,0.018,0.34,5);
  }
  b.mesh(pivot);
  return { pivot, lantern, rings };
}

function captainAndHelm(T, group, deck, trim, accent) {
  const wheel = new Batch(T), sailor = new Batch(T), skin = '#e6a373';
  wheel.ring(WOOD,0,0,0,0.26,0.04); wheel.ring(trim,0,0,0.031,0.26,0.012);
  for (let i = 0; i < 8; i++) wheel.rod(trim,[0,0,0],[Math.sin(i*PI/4)*0.355,Math.cos(i*PI/4)*0.355,0],0.016,0.024);
  wheel.cyl(GOLD,0,0,0,0.073,0.073,0.15,10,PI/2);
  const helm = wheel.mesh(group,0,deck+0.58,1.27);
  const captain = place(group,new T.Group(),0,deck+0.04,1.82);
  sailor.cyl(WOOD,0,0.27,-0.65,0.056,0.1,0.54);
  for (const s of SIDES) {
    sailor.cyl(NAVY,0.115*s,0.18,0,0.1,0.084,0.35);
    sailor.ball(ROPE,0.115*s,0.055,-0.04,0.1,0.08,0.16);
    sailor.rod(NAVY,[s*0.15,0.67,0],[s*0.315,0.55,-0.18],0.1,0.075);
    const hand = s > 0 ? [0.16,0.97,-0.44] : [-0.24,0.63,-0.53];
    sailor.rod(NAVY,[s*0.315,0.55,-0.18],hand,0.071);
    sailor.ball(skin,...hand,0.077);
    sailor.ball(NAVY,s*0.085,1,-0.214,0.026);
  }
  sailor.cyl('#284e78',0,0.54,0,0.21,0.25,0.53,10);
  sailor.ball(skin,0,0.99,0,0.235);
  sailor.ring(accent,0,0.8,0,0.19,0.059,PI/2);
  sailor.rod(accent,[-0.13,0.79,0.12],[-0.27,0.48,0.3],0.085,0.051);
  sailor.cyl(IVORY,0,1.17,0,0.263,0.234,0.15);
  sailor.cyl(NAVY,0,1.106,-0.09,0.23,0.24,0.044);
  sailor.box(trim,0,1.172,-0.26,0.085,0.08,0.028);
  sailor.rod(trim,[0.1,1,-0.2],[0.19,1.04,-0.77],0.043,0.082);
  sailor.cyl(NAVY,0.19,1.04,-0.77,0.083,0.083,0.05,10,PI/2);
  sailor.mesh(captain);
  return { helm, captain };
}

export function buildCustomShip(T, spec, { teamColor, teamLabel } = {}) {
  const selected = readShipSpec({ ship: spec }), type = choice(SHIP_CLASSES, selected.shipClass);
  const star = type.id === 'caravel', castle = star || type.id === 'galleon', twin = type.id !== 'sloop';
  const accent = teamColor || type.accentColor, trim = type.trimColor;
  const group = new T.Group(), b = new Batch(T), lights = new Batch(T), cannons = [];
  group.name = type.name;
  const deck = carveHull(b, type.hullColor, trim, accent, castle);
  const tip = twin ? -4.16 : -3.48;
  b.rod(WOOD,[0,1.08,-1.64],[0,1.88,tip],0.095,0.065,10);
  b.rod(trim,[0,1.58,tip+0.27],[0,1.88,tip],0.08,0.065);
  b.cyl(WOOD,0,3.29,-0.92,0.057,0.116,4.93);
  b.cyl(trim,0,1.15,-0.92,0.142,0.16,0.34);
  b.rod(WOOD,[0,4.88,-0.92],[0,4.88,-0.24],0.088);
  b.rod(WOOD,[-1.82,4.88,-0.24],[1.82,4.88,-0.24],0.075);
  b.cyl(WOOD,0,5.11,-0.92,0.35,0.19,0.32);
  b.cyl(trim,0,5.28,-0.92,0.37,0.37,0.065);
  b.ring(trim,0,5.49,-0.92,0.33,0.026,PI/2);
  for (let i = 0; i < 8; i++) b.cyl(WOOD,0.32*Math.cos(i*PI/4),5.38,-0.92+0.32*Math.sin(i*PI/4),0.021,0.021,0.23,5);
  for (const s of SIDES) {
    b.rod(ROPE,[0,5.62,-0.92],[s*1.78,4.88,-0.24],0.018);
    b.rod(ROPE,[0,5.18,-0.92],[s*0.85,1.12,-0.67],0.02);
    b.rod(ROPE,[s*0.11,5,-0.91],[s*0.72,1.05,-1.51],0.017);
    b.rod(ROPE,[s*1.74,2.02,0.05],[s*0.76,1.14,-1.38],0.017);
    for (let i = 0; i < 6; i++) {
      const u = i/10;
      b.rod(ROPE,[s*(0.85-0.85*u),1.12+4.06*u,-0.67-0.25*u],[s*(0.72-0.61*u),1.12+4.06*u,-1.51+0.6*u],0.013);
    }
    b.cyl(trim,s*1.74,4.88,-0.24,0.091,0.091,0.09,8,0,0,PI/2);
    if (castle) {
      const gun = place(group,new T.Group(),s,1.34,-0.12), bronze = new Batch(T);
      b.box(WOOD,s*0.86,1.14,-0.12,0.46,0.22,0.46);
      bronze.rod('#ae7338',[-s*0.35,0,0],[s*0.67,0,0],0.18,0.137,12);
      for (const x of [-0.26,0.2,0.61]) bronze.cyl(trim,s*x,0,0,0.19,0.19,0.077,12,0,0,PI/2);
      bronze.cyl(NAVY,s*0.68,0,0,0.114,0.114,0.035,12,0,0,PI/2);
      bronze.mesh(gun); gun.rotation.y = s*0.45; cannons.push(gun);
      for (let i = -2; i <= 2; i++) lights.box('#ffda79',i*0.3+s*0.057,1.37,2.417,0.078,0.295,0.01);
    }
    if (star) {
      for (let i = 0; i < 3; i++) b.rod(trim,[s*0.72,deck+0.05,1.42+i*0.16],[s*(2.02-0.26*i),deck+0.89-i*0.32,1.83+i*0.15],0.091,0.027);
      b.ring(trim,s*2.02,deck+0.93,1.83,0.29,0.036);
      lights.put(new T.IcosahedronGeometry(0.182,0),'#95f6ff',s*2.02,deck+0.93,1.83);
    }
  }
  if (star) {
    b.ring(trim,0,5.72,-0.92,0.31,0.04);
    for (let i = 0; i < 8; i++) {
      const r = i%2 ? 0.29 : 0.48;
      b.rod(trim,[0,5.72,-0.92],[r*Math.sin(i*PI/4),5.72+r*Math.cos(i*PI/4),-0.92],0.078,0.005);
    }
  }
  let foreSail = null;
  if (twin) {
    b.cyl(WOOD,0,2.83,-2.03,0.043,0.078,3.4);
    b.rod(ROPE,[0,5.58,-0.92],[0,4.46,-2.03],0.02);
    b.rod(ROPE,[0,4.46,-2.03],[0,1.86,tip],0.02);
    foreSail = place(group,new T.Mesh(clothGeometry(T,true),new T.MeshLambertMaterial({ color: IVORY, side: T.DoubleSide })),0,4.39,-2.06);
  }
  const lampY = deck+0.92;
  b.cyl(WOOD,0.71,deck+0.38,2.15,0.035,0.045,0.81);
  b.cyl(trim,0.71,lampY+0.193,2.15,0.045,0.195,0.13,6);
  b.cyl(trim,0.71,lampY-0.147,2.15,0.16,0.09,0.062,6);
  if (castle) lights.mesh(group,0,0,0,true);
  const hull = b.mesh(group), hullMat = hull.material;
  const lantern = place(group,new T.Mesh(new T.CylinderGeometry(0.131,0.126,0.27,6),new T.MeshBasicMaterial({ color: '#ffe597' })),0.71,lampY,2.15);
  const mastLamp = place(group,new T.Mesh(new T.IcosahedronGeometry(0.118,1),new T.MeshBasicMaterial({ color: GOLD })),0,5.73,-0.82);
  const { pivot: figureheadGroup, rings, lantern: bowLantern } = buildFigurehead(T,group,selected.figurehead,trim,accent,tip);
  const { helm, captain } = captainAndHelm(T,group,deck,trim,accent);
  const blade = new Batch(T);
  blade.box(WOOD,0,0,0.22,0.095,1.23,0.46,0.17);
  for (const y of [-0.4,0.32]) blade.box(trim,0,y,0.22+y*0.17,0.12,0.075,0.5);
  const rudder = blade.mesh(group,0,0.18,2.23);
  const map = drawEmblemSail(selected.emblem,accent,teamLabel);
  const sailMat = new T.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.28, side: T.DoubleSide });
  const sail = place(group,new T.Mesh(clothGeometry(T,false),sailMat),0,4.82,-0.22);
  const pennant = place(group,new T.Mesh(new T.PlaneGeometry(1,0.38,8,1),
    new T.MeshLambertMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.25, side: T.DoubleSide })),0,star ? 6.03 : 5.63,-0.92);
  const flag = pennant.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
  function update(t, { speed = 0, lean = 0, belly = 0.7, feverMix = 0, recoil = 0 } = STILL) {
    helm.rotation.z = -lean*1.6; rudder.rotation.y = lean*0.59;
    captain.rotation.z = -lean*0.11 + Math.sin(1.6*t)*0.025;
    sail.scale.z = 0.12 + Math.max(0,belly)*0.46;
    if (foreSail) foreSail.scale.x = 0.35 + belly*0.74;
    for (let i = 0; i < cannons.length; i++) cannons[i].position.x = SIDES[i]*(1-0.25*recoil);
    for (let i = 0; i < rings.length; i++) rings[i].rotation.set(0.42+i*0.7,t*(i ? -1.65 : 1.12),t*0.3);
    for (let i = 0; i < flag.count; i++) {
      const u = (i%9)/8, f = Math.sin(u*8-t*7);
      flag.setXYZ(i,u*1.03,(i<9 ? 0.2 : -0.2)*(1-0.86*u)+f*0.046*u,u*(0.4+f*(0.12+Math.min(speed,30)*0.004)));
    }
    flag.needsUpdate = true;
    sailMat.emissiveIntensity = 0.28 + feverMix*0.24;
    pennant.material.emissiveIntensity = 0.25 + feverMix*0.35;
    bowLantern.scale.setScalar(1+feverMix*0.2+Math.sin(3*t)*0.032);
  }
  update(0);
  return { group, hull, hullMat, sail, sailMat, foreSail, helm, rudder, pennant, lantern, mastLamp, bowLantern, cannons,
    figureheadGroup, update, dispose() { disposeModel(group); } };
}

// Architecture is built on a common 20-unit terrace. The same assemblies can
// stand on the harbour hill or on distant islands at a smaller scale.
export function buildIslandLandmark3D(T, islandId) {
  const group = new T.Group(), b = new Batch(T), lamps = new Batch(T);
  const stone = '#d9c4a1', white = '#fff7e7', teal = '#187c78', ruby = '#bc3542', glass = '#6fc9cd';
  const dome = (c,x,y,z,r,h) => b.put(new T.SphereGeometry(1,24,10,0,TAU,0,PI/2),c,x,y,z,r,h,r);
  const roof = (c,x,y,z,r,h) => b.put(new T.ConeGeometry(r,h,8),c,x,y,z);
  const arch = (x,y,z,r,w) => {
    for (const side of SIDES) b.box(white,x+side*r,y/2,z,w*2,y,w*2);
    b.ring(white,x,y,z,r,w,0,0,0,PI);
  };
  let mill, radar, crane, signals;
  group.name = islandId;
  if (islandId === 'education') {
    for (let i = 0; i < 3; i++) b.box(stone,0,0.18+i*0.31,0,13-i*0.68,0.36,9-i*0.65);
    b.box('#e5dbbf',0,3.1,-0.84,10.6,4.5,5.78);
    for (let i = -2; i <= 2; i++) {
      const x = i*1.94;
      b.box(teal,x,2.65,2.08,1.08,3.4,0.18); arch(x,4.08,2.22,0.58,0.088);
      lamps.box('#ffe4a1',x,3.12,2.2,0.16,2.22,0.05);
    }
    for (let i = 0; i < 6; i++) {
      const x = (i-2.5)*1.94;
      b.cyl(white,x,3.16,3.15,0.34,0.42,4.52,16);
      for (let j = 0; j < 10; j++) b.cyl('#eee1c3',x+0.37*Math.cos(j*PI/5),3.12,3.15+0.37*Math.sin(j*PI/5),0.054,0.078,4.04,5);
      for (const y of [1.12,5.22]) {
        b.cyl(stone,x,y,3.15,0.53,0.53,0.22); b.cyl(GOLD,x,y+0.13,3.15,0.46,0.46,0.085);
      }
    }
    b.box(white,0,5.64,0,11.78,0.55,7.8);
    b.face(teal,[-5.97,5.91,3.9],[5.97,5.91,3.9],[0,7.84,3.9]);
    for (const s of SIDES) {
      b.rod(white,[0,7.84,3.9],[s*6,5.91,3.9],0.18);
      b.rod(GOLD,[0,7.54,3.93],[s*5.38,5.89,3.93],0.06);
    }
    b.ring(GOLD,0,6.56,3.98,0.44,0.09);
    b.cyl(white,0,6.57,-0.72,3.51,3.52,1.42,24); dome('#d6972c',0,7.27,-0.72,3.65,3.55);
    for (let i = 0; i < 8; i++) b.ring('#ffda76',0,7.27,-0.72,3.6,0.052,0,PI*i/8,0,PI);
    b.cyl(teal,0,10.79,-0.72,0.78,0.93,0.36);
    lamps.cyl('#ffe59b',0,11.48,-0.72,0.57,0.57,1.07);
    roof(GOLD,0,12.39,-0.72,0.87,0.94); b.ball(GOLD,0,12.91,-0.72,0.21);
  } else if (islandId === 'environment') {
    b.cyl('#ae6641',0,4,0,1.83,3.23,8,12); roof('#344d55',0,9.08,0,2.65,2.86);
    for (let i = 0; i < 12; i++) {
      const a = i*PI/6, x = Math.cos(a), z = Math.sin(a);
      b.rod(WOOD,[3.22*x,0,3.22*z],[1.85*x,8,1.85*z],0.123);
    }
    b.cyl(WOOD,0,3.42,0,3.12,3.12,0.31); b.ring(IVORY,0,3.63,0,3,0.09,PI/2);
    b.box(WOOD,0,1.09,3,1.46,2.22,0.3);
    for (const s of SIDES) lamps.box('#ffcd71',s*1.08,5.42,2.09,0.49,0.94,0.3);
    const blades = new Batch(T);
    for (let i = 0; i < 4; i++) {
      const a = i*PI/2, p = (x,y,z=0) => [x*Math.cos(a)-y*Math.sin(a),y*Math.cos(a)+x*Math.sin(a),z];
      blades.rod(WOOD,p(0,0),p(0,5.7),0.139,0.074);
      blades.face(IVORY,p(0,1),p(0,5.53),p(1.38,5.53,-0.16),p(0.52,1,-0.06));
      for (let k = 0; k < 6; k++) blades.rod('#ad8353',p(0,1+k*0.9,0.025),p(0.52+k*0.17,1+k*0.9,-0.065-k*0.018),0.04);
    }
    blades.ball(GOLD,0,0,0,0.55); mill = blades.mesh(group,0,7.34,3.38);
    for (const side of SIDES) for (let i = 0; i < 5; i++) {
      const x = side*(4.36+(i*1.67)%4), z = -4+i*1.98, h = 0.81 + 0.5*Math.sin(i*1.84+side)**2;
      b.cyl(WOOD,x,1,z,0.17,0.25,2);
      for (let j = 0; j < 3; j++) roof(['#135957','#168062','#40a669'][j],x,(1.7+j*1.04)*h,z,(1.63-j*0.28)*h,2.64*h);
    }
  } else if (islandId === 'technology') {
    b.cyl(NAVY,-2.95,1.46,0,4.8,5.17,2.95,24);
    lamps.cyl('#71faff',-2.95,2.42,0,4.95,4.95,0.25,24);
    b.put(new T.IcosahedronGeometry(1,2),'#41869f',-2.95,2.46,0,4.48,4.48,4.48);
    const point = (i,j) => {
      const a = (i+0.5*(j%2))*PI/8, r = 4.58*Math.cos(j*PI/8);
      return [-2.95+r*Math.cos(a),2.46+4.58*Math.sin(j*PI/8),r*Math.sin(a)];
    };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) {
      b.rod(white,point(i,j),point(i+1,j),0.065);
      b.rod(white,point(i,j),point(i,j+1),0.065);
      if (j < 3) b.rod(white,point(i,j),point(i+(j%2 ? 1 : -1),j+1),0.065);
    }
    b.cyl(NAVY,4.5,2,1,1.37,2.35,4);
    const dish = new Batch(T);
    dish.put(new T.SphereGeometry(1,20,7,0,TAU,PI/2,PI/2),white,0,0,0,3.05,1.12,3.05);
    dish.ring(teal,0,0,0,3.05,0.1,PI/2);
    for (const s of SIDES) dish.rod(NAVY,[s*2.7,0,0],[0,1.88,0],0.081);
    dish.ball(GOLD,0,1.84,0,0.32);
    radar = place(group,new T.Group(),4.5,6,1); dish.mesh(radar).rotation.x = 0.79;
    b.cyl(teal,2,5.51,-3,0.18,0.88,11);
    lamps.cyl('#54faff',2,11.67,-3,0.05,0.174,2.5); lamps.ring('#54faff',2,10.3,-3,0.87,0.103,PI/2);
  } else if (islandId === 'work') {
    b.box('#a9543b',-3,5,0,4.04,10,4.04);
    for (const x of SIDES) for (const z of SIDES) b.box(stone,-3+x*1.91,5,z*1.91,0.42,10,0.42);
    for (const y of [0.42,5.85,9.96]) b.box(GOLD,-3,y,0,4.79,0.41,4.79);
    for (let i = 0; i < 4; i++) {
      const a = i*PI/2, p = (x,y,z) => [-3+z*Math.sin(a)+x*Math.cos(a),y,z*Math.cos(a)-x*Math.sin(a)];
      lamps.cyl(IVORY,...p(0,7.92,2.08),1.44,1.44,0.16,24,PI/2,0,-a);
      b.ring(GOLD,...p(0,7.92,2.2),1.48,0.15,0,a);
      for (let h = 0; h < 12; h++) b.ball(NAVY,...p(1.19*Math.sin(h*PI/6),7.92+1.19*Math.cos(h*PI/6),2.18),0.071);
      for (const angle of [-1,0.87]) b.rod(NAVY,p(0,7.92,2.23),p(Math.sin(angle),7.92+Math.cos(angle),2.23),0.085);
    }
    roof(teal,-3,11.91,0,3.28,3.78); b.ball(GOLD,-3,13.92,0,0.34);
    for (const s of SIDES) b.rod(WOOD,[3+s*1.45,0,1],[3,6.8,1],0.34,0.25);
    const boom = new Batch(T);
    boom.rod(GOLD,[-2,0,0],[6,3.8,0],0.42,0.21);
    boom.rod(WOOD,[0,0,0],[0,3.35,0],0.26);
    for (const s of [-2,6]) boom.rod(ROPE,[0,3.35,0],[s,s===6 ? 3.8 : 0,0],0.062);
    boom.rod(ROPE,[5.9,3.8,0],[5.9,-1.2,0],0.068); boom.box(ruby,5.9,-1.56,0,1.24,1.06,1.23);
    crane = boom.mesh(group,3,6.28,1);
  } else if (islandId === 'health') {
    for (let i = -1; i <= 1; i++) {
      const x = i*5.26, r = i ? 2.22 : 3, y = i ? 2.2 : 4.1;
      b.box(glass,x,y/2,0,r*2,y,6);
      b.put(new T.CylinderGeometry(r,r,6,18,1,false,-PI/2,PI),glass,x,y,0,1,1,1,-PI/2);
      for (let z = -3; z <= 3; z += 1.5) arch(x,y,z,r,0.146);
      for (let j = -2; j <= 2; j++) b.box(white,x+j*r/3,y/2,3.03,0.1,y,0.17);
      b.box(white,x,y,3.05,r*2,0.19,0.25);
    }
    dome(teal,0,6.48,0,1.96,1.52); lamps.ball('#70ffbf',0,8.14,0,0.38);
    lamps.box('#38cb97',0,2.23,3.2,3.18,4.5,0.28); arch(0,3.45,3.4,1.6,0.17);
    b.box(white,0,2.28,3.4,1.91,0.51,0.16); b.box(white,0,2.28,3.4,0.51,1.91,0.16);
    for (const s of SIDES) for (let i = 0; i < 5; i++) {
      b.ball(i%2 ? teal : '#39aa77',s*(3+i*1.16),0.66,4.17,0.86,0.96,0.81);
      b.ball(i%2 ? '#fcbf68' : '#f68f9b',s*(3+i*1.16),1.42,4.52,0.27);
    }
  } else if (islandId === 'cities') {
    const heights = [6,9,7,13,8,11,6];
    for (let i = 0; i < heights.length; i++) {
      const x = (i-3)*2.34, y = heights[i], z = i%2 ? -2.6 : -1.24, color = ['#34587a','#546391','#74527d'][i%3];
      b.box(color,x,y/2,z,2.26,y,2.48);
      for (let j = 0; j < 3; j++) b.box(color,x,y+j*0.56,z,2-j*0.46,0.62,2-j*0.46);
      for (let j = 1; j < y; j++) for (let k = -1; k <= 1; k++) {
        if ((i+j+k)%4) lamps.box((j+k)%2 ? '#ffd890' : '#99deed',x+k*0.64,j,z+1.26,0.39,0.45,0.05);
      }
      if (i%2) b.cyl(GOLD,x,y+2,z,0.03,0.09,2.6,6);
    }
    b.box(NAVY,0,1.84,3.36,18.39,0.57,1.6);
    for (const s of SIDES) {
      b.box(GOLD,4.75*s,3.51,3.54,0.53,7.02,1.71);
      b.rod(GOLD,[4.75*s,6.87,4.19],[9.23*s,2.15,4.19],0.097);
      lamps.ball(IVORY,4.75*s,7.21,3.54,0.26);
    }
    const cable = i => [i*4.75/8,3.1+3.77*(i/8)**2,4.19];
    for (let i = -8; i < 8; i++) {
      b.rod(GOLD,cable(i),cable(i+1),0.094);
      b.rod(GOLD,cable(i),[i*4.75/8,2.09,4.19],0.043);
    }
    lamps.box('#ffcd71',0,2.11,4.2,18.3,0.12,0.12);
  } else if (islandId === 'travel') {
    for (let i = 0; i < 4; i++) {
      const y = i*2.57, r = 3.93-i*0.55;
      b.cyl(ruby,-2.9,y+1.34,0,r*0.58,r*0.68,2.68,8);
      b.cyl(GOLD,-2.9,y+0.22,0,r*0.72,r*0.72,0.22,8);
      for (let j = 0; j < 8; j++) {
        const at = (a,d,h) => [-2.9+Math.cos(a)*d,h,Math.sin(a)*d], a = j*PI/4, end = a+PI/4;
        lamps.cyl('#ffdb7d',...at(a,r*0.61,y+1.21),0.24,0.24,1.1,6);
        for (let k = 0; k < 4; k++) {
          const edge = (theta,t) => at(theta,r*(0.39+t*0.69),y+3.02-1.27*t+0.73*t**4);
          b.face(k===3 ? GOLD : '#902339',edge(a,k/4),edge(end,k/4),edge(end,(k+1)/4),edge(a,(k+1)/4));
        }
      }
    }
    lamps.cyl(IVORY,-2.9,11.05,0,0.85,0.85,1.49,8); roof(GOLD,-2.9,12.5,0,1.62,1.78);
    arch(4.51,3,1.92,2.56,0.59);
    for (const s of SIDES) b.box(stone,4.51+s*2.56,0.39,1.92,1.67,0.78,1.76);
    b.box(GOLD,4.51,5.65,1.92,0.92,1.4,1.43);
  } else {
    b.cyl('#52577f',-3.56,1.84,1,4.17,4.42,3.68,24);
    lamps.cyl('#f69ec7',-3.56,2.57,1,4.24,4.24,0.72,24);
    dome('#30466e',-3.56,3.61,1,4.2,1.78);
    const leg = (s,i,z) => [3.17+s*(2.36-i*0.33),i*1.86,z*(1.62-i*0.2)];
    for (const s of SIDES) for (const z of SIDES) {
      b.rod(ruby,leg(s,0,z),leg(s,6,z),0.21,0.128);
      for (let i = 0; i < 6; i++) {
        b.rod(i%2 ? IVORY : GOLD,leg(s,i,z),leg(-s,i+1,z),0.092);
        b.rod(white,leg(s,i,z),leg(s,i+1,-z),0.074);
      }
    }
    b.cyl(NAVY,3.17,11.45,0,1.47,1.47,0.78); b.cyl(ruby,3.17,12.84,0,0.13,0.32,2.46);
    lamps.ball('#ff897f',3.17,14.15,0,0.49);
    const waves = new Batch(T);
    for (let i = 1; i <= 3; i++) waves.ring(i===2 ? '#afe7ff' : '#ffa8d5',0,0,0,i*1.13,0.082,1.23);
    signals = waves.mesh(group,3.17,14.13,0,true);
  }
  b.mesh(group); lamps.mesh(group,0,0,0,true);
  function update(t) {
    if (mill) mill.rotation.z = 0.58+t*0.51;
    if (radar) radar.rotation.y = 0.38+t*0.43;
    if (crane) crane.rotation.y = -0.19+0.36*Math.sin(t*0.43);
    if (signals) {
      signals.scale.setScalar(1+0.09*Math.sin(t*2.3));
      signals.material.color.setScalar(0.81+0.19*Math.sin(t*2.3));
    }
  }
  update(0);
  return { group, update, dispose() { disposeModel(group); } };
}

// A tapered, open cone with a soft falloff at the far end and grazing angles.
export function buildLighthouseBeam(T) {
  const group = new T.Group(), material = new T.ShaderMaterial({
    transparent: true, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false,
    uniforms: { brightness: { value: 0.21 } },
    vertexShader: `varying float strength;
      void main() {
        vec4 p = modelViewMatrix * vec4(position,1.);
        strength = pow(uv.y,1.6) * abs(dot(normalMatrix * normal, normalize(-p.xyz)));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying float strength; uniform float brightness;
      void main() { gl_FragColor = vec4(1.,.82,.44,strength * brightness); }`,
  });
  const cone = place(group,new T.Mesh(new T.CylinderGeometry(0.37,4.7,34,32,10,true),material),0,-1.7,16.92);
  cone.rotation.x = -PI/2+0.1;
  return { group, update(t, night) { group.rotation.y = t*0.61-0.8; material.uniforms.brightness.value = 0.14+night*0.59; },
    dispose() { disposeModel(group); } };
}

// The core is a real aim point. The broadside follows it as the beast surfaces.
export function buildStormLeviathan(T) {
  const group = new T.Group(), head = new Batch(T), eyes = new Batch(T);
  const tentacles = [], armorRings = [], armor = [], ink = '#182046', slate = '#394d85', violet = '#754c9a';
  group.name = 'Fog Leviathan';
  head.put(new T.IcosahedronGeometry(1,1),ink,0,5.7,0,5.35,7.12,4.16);
  head.put(new T.IcosahedronGeometry(1,1),slate,0,8.57,-0.6,5.02,5.04,4.18);
  head.put(new T.IcosahedronGeometry(1,0),'#48679b',0,10,1.24,2.68,4.11,2.53);
  for (const s of SIDES) {
    for (let i = 0; i < 3; i++) {
      const x = s*(1.68+i*1.34), y = 12.65-i*1.18;
      head.put(new T.ConeGeometry(1.02,4.56-i*0.42,6),i ? violet : '#5c8cae',x,y,-0.48,1,1,1,-0.25,0,-s*(0.29+i*0.27));
      head.rod(GOLD,[s*1.62,9.55-i*0.5,3.33],[x+s*1.39,y-0.42,1.23],0.17,0.018);
      head.put(new T.IcosahedronGeometry(1,0),i%2 ? slate : '#2e396d',s*(3.1+i*0.32),6.9-i*1.56,1.88,2.05,1.44,1.93,0,0,s*0.4);
    }
    head.ball(ink,s*2.26,9.23,3.04,1.49,0.99,0.59,0,0,s*0.42);
    eyes.ball('#ff9926',s*2.26,9.19,3.49,1.11,0.56,0.3,0,0,s*0.42);
    eyes.ball('#fff3ae',s*2.15,9.15,3.72,0.48,0.42,0.13);
    eyes.ball(ink,s*2.14,9.14,3.84,0.119,0.35,0.093);
    head.rod('#567ba4',[s*0.6,9.2,3.82],[s*4.17,10.68,2.46],0.43,0.075);
    for (let j = 0; j < 3; j++) {
      head.rod('#9babbf',[s*(1.46+j*0.79),4.3,3.27],[s*(1.19+j*0.79),2.37+j*0.34,4.04],0.33,0.008);
    }
  }
  head.ring(ink,0,6.19,4.14,1.74,0.35);
  eyes.ring('#79e7ff',0,6.19,4.3,1.63,0.071);
  head.mesh(group); eyes.mesh(group,0,0,0,true);
  const cyan = new T.Color('#42efff'), purple = new T.Color('#be68ff'), flash = new T.Color('#fff2be');
  const coreMat = new T.MeshBasicMaterial({ color: cyan });
  const core = place(group,new T.Mesh(new T.IcosahedronGeometry(1.48,1),coreMat),0,6.19,4.28);
  const cage = new Batch(T);
  for (let i = 0; i < 6; i++) cage.rod(IVORY,[0,0,0.86],[Math.sin(i*PI/3)*0.81,Math.cos(i*PI/3)*0.81,0.68],0.124,0.015);
  cage.mesh(core,0,0,0,true);

  // One reusable segment mesh per arm section. The base of each one sits at
  // the previous tip so the tapered limbs remain joined throughout a slam.
  const sections = 8, segments = [];
  for (let j = 0; j < sections; j++) {
    const part = new Batch(T), r = 1.05-j*0.116, tip = j === sections-1 ? 0.014 : r-0.116;
    part.cyl(j%2 ? '#504282' : '#45447c',0,0.5,0,tip,r,1,9);
    part.ball(slate,0,0,0,r,r*0.46,r);
    part.ball('#ce80af',0,0.15,r*0.89,r*0.42,r*0.18,r*0.26);
    part.ball('#7d406f',0,0.15,r*1.08,r*0.2,r*0.1,r*0.16);
    segments.push(part.mesh(new T.Group()));
  }
  for (let i = 0; i < 6; i++) {
    const arm = place(group,new T.Group());
    for (let j = 0; j < sections; j++) arm.add(new T.Mesh(segments[j].geometry,segments[j].material));
    tentacles.push(arm);
  }
  for (let i = 0; i < 2; i++) {
    const ring = place(group,new T.Group(),0,6.19,4.15), pieces = [], radius = 2.35+i*0.69;
    for (let j = 0; j < 9; j++) {
      const shard = new Batch(T), a = j*TAU/9;
      shard.ring(i ? '#dfad55' : '#fbd579',0,0,0,radius,0.085,0,0,-PI/9,TAU/9-0.016);
      shard.put(new T.IcosahedronGeometry(1,0),j%2 ? '#79558a' : slate,radius,0,0,0.32,0.47,0.29);
      shard.box(GOLD,radius,0,0.23,0.22,0.24,0.08,0,0,PI/4);
      const piece = shard.mesh(ring); piece.rotation.z = a;
      pieces.push({ piece, a, x: Math.cos(a), y: Math.sin(a), threshold: ((j*5)%9)/9 });
    }
    armorRings.push(ring); armor.push(pieces);
  }
  const up = new T.Vector3(0,1,0), direction = new T.Vector3();
  function update(t, hpRatio = 1, hurtPulse = 0, slam = 0) {
    const loss = 1-Math.max(0,Math.min(1,hpRatio)), beat = Math.sin(t*3.2);
    coreMat.color.copy(cyan).lerp(purple,0.38+0.3*beat+0.28*loss).lerp(flash,hurtPulse);
    core.scale.setScalar(0.93+0.052*beat+0.29*hurtPulse); core.rotation.z = t*0.59;
    for (let i = 0; i < tentacles.length; i++) {
      const side = i%2 ? 1 : -1, tier = i>>1, phase = t*1.76+i*1.94, arm = tentacles[i];
      const strike = tier === 2 ? slam : 0;
      let x = side*(3.4+tier*0.25), y = -0.71, z = tier*2-1.8;
      for (let j = 0; j < sections; j++) {
        const u = (j+1)/sections, limb = arm.children[j], curl = Math.sin(phase-u*5.4);
        const nx = side*(3.4+tier*0.25 + (7.1-tier*1.18)*Math.sin(u*2.28)+u*curl*1.48)*(1-strike*u*0.93);
        const ny = -0.71+(10.68-tier*2.04)*u+Math.sin(u*PI*1.73+phase)*u*2.21+u*loss*1.62 - strike*u*5;
        const nz = tier*2-1.8+u*(1.3+tier*2.36)+u*Math.cos(phase-u*4)*1.64 + strike*u*18;
        direction.set(nx-x,ny-y,nz-z);
        limb.position.set(x,y,z); limb.scale.y = direction.length();
        limb.quaternion.setFromUnitVectors(up,direction.normalize());
        x=nx; y=ny; z=nz;
      }
    }
    for (let i = 0; i < armorRings.length; i++) {
      const ring = armorRings[i], parts = armor[i];
      ring.rotation.set(i ? 0.21 : -0.22,0.17*Math.sin(t+i),t*(i ? -0.48 : 0.7));
      for (let j = 0; j < parts.length; j++) {
        const p = parts[j], crack = Math.min(1,Math.max(0,(loss-p.threshold)*3.8)), d = crack*crack*(3.5+i)+hurtPulse*0.35;
        p.piece.position.set(p.x*d,p.y*d-d*crack,d*0.45);
        p.piece.rotation.set(d,p.y*d,p.a+crack*1.83); p.piece.scale.setScalar(1-crack*0.84);
      }
    }
  }
  update(0);
  return { group, core, coreMat, tentacles, armorRings, update, dispose() { disposeModel(group); } };
}
