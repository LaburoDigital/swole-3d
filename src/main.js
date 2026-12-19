/* Swole · prototipo del muñeco 3D (three.js + maniquí X Bot de Mixamo). Piloto: sentadilla, press de banca y dominadas, con una variante cada uno.
   Las poses son las mismas de la app (js/macaco3d-ej.js): se sacan como posiciones de articulaciones (tools/sacar-poses.js) y acá
   se pasan al esqueleto del maniquí: cada hueso apunta hacia su articulación siguiente y gira según la bisagra del codo o la rodilla.
   Los músculos se pintan sin texturas: cada vértice sabe de qué hueso depende (pesos del esqueleto) y hacia dónde mira; con eso se arman
   las zonas (cuádriceps = muslo de frente, dorsal = costado de la espalda, etc.). Qué se pinta, cómo se agarra y las fuentes: ejercicios.js.
   Mundo: x = izquierda de la figura, y = arriba, z = adelante (en la pose de fábrica). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import POSES from './poses.json';
import { EJ, GRUPOS, MUSCULOS, FUENTES } from './ejercicios.js';

const ACENTO = new THREE.Color('#7A66FF'), SUAVE = new THREE.Color('#B4A9FF');
const PERIODO = 2.8, RAD = THREE.MathUtils.degToRad;

const $ = s => document.querySelector(s);
const lienzo = $('#lienzo'), caja = $('#visor');
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/* ---------- escena ---------- */
const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
render.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
render.toneMapping = THREE.NeutralToneMapping;
render.toneMappingExposure = 1.05;
const escena = new THREE.Scene();
const pm = new THREE.PMREMGenerator(render);
escena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.55;
const camara = new THREE.PerspectiveCamera(28, 1, 0.05, 100);
const luz = new THREE.DirectionalLight(0xffffff, 2.2); luz.position.set(2, 4, 3); escena.add(luz);
const contra = new THREE.DirectionalLight(0x9d8cff, 1.6); contra.position.set(-3, 2.5, -3); escena.add(contra);
escena.add(new THREE.HemisphereLight(0xdfe3ff, 0x1a1d33, 0.5));

const rig = new THREE.Group(); escena.add(rig);
const sombra = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(.55, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -1; escena.add(m); return m;
})();
const aro = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: 0x7A66FF, transparent: true, opacity: .22, depthWrite: false }));
aro.rotation.x = -Math.PI / 2; aro.position.y = 0.002; escena.add(aro);

/* ---------- el maniquí ---------- */
const B = {};               // huesos por nombre corto (Hips, LeftArm…)
const REPOSO = {};          // rotación de mundo de cada hueso en la pose de fábrica
const REPOSO_BASE = {};     // la base (dirección + referencia) de cada hueso en la pose de fábrica
let piel = [], H = 1, escala = 1;
const LARGO = {}, REPOSO_LOCAL = {};

/* qué hueso apunta a cuál, y con qué referencia gira (ver base()) */
const CADENA = [
  ['Spine', 'Spine1', 'pelvis'], ['Spine1', 'Spine2', 'pecho'], ['Spine2', 'Neck', 'pecho'], ['Neck', 'Head', 'pecho'], ['Head', 'HeadTop_End', 'pecho'],
];
for (const l of ['Left', 'Right']) CADENA.push(
  [l + 'Shoulder', l + 'Arm', 'clav'], [l + 'Arm', l + 'ForeArm', 'brazo'], [l + 'ForeArm', l + 'Hand', 'brazo'], [l + 'Hand', l + 'HandMiddle1', 'brazo'],
  [l + 'UpLeg', l + 'Leg', 'pierna'], [l + 'Leg', l + 'Foot', 'pierna'], [l + 'Foot', l + 'ToeBase', 'pierna']);
/* referencia de giro en la pose de fábrica (T con las palmas abajo, mirando a +z): ver las cuentas en ejeBrazo/ejePierna */
const REF_REPOSO = { pelvis: [1, 0, 0], pecho: [1, 0, 0], clav: [0, 1, 0], pierna: [1, 0, 0], brazoLeft: [0, -1, 0], brazoRight: [0, 1, 0] };

const tmpM = new THREE.Matrix4(), tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion();
/* la rotación cuyo eje y es dir y cuyo eje x es ref (enderezada) */
function base(dir, ref, out) {
  const y = dir.clone().normalize(), x = ref.clone().sub(y.clone().multiplyScalar(ref.dot(y)));
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0).sub(y.clone().multiplyScalar(y.x));
  x.normalize(); const z = new THREE.Vector3().crossVectors(x, y);
  tmpM.makeBasis(x, y, z); return (out || new THREE.Quaternion()).setFromRotationMatrix(tmpM);
}
const pos = b => b.getWorldPosition(new THREE.Vector3());

async function cargarModelo() {
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const buf = await (window.__glb || fetch('xbot.glb').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }));
  const g = await gl.parseAsync(buf, '');
  rig.add(g.scene);
  g.scene.traverse(o => {
    if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o;
    if (o.isSkinnedMesh) { piel.push(o); o.frustumCulled = false; }
  });
  g.scene.updateMatrixWorld(true);
  for (const k in B) { REPOSO[k] = B[k].getWorldQuaternion(new THREE.Quaternion()); REPOSO_LOCAL[k] = B[k].quaternion.clone(); }
  for (const [b, h, r] of CADENA) {
    const ref = r === 'brazo' ? REF_REPOSO['brazo' + (b.startsWith('Left') ? 'Left' : 'Right')] : REF_REPOSO[r];
    REPOSO_BASE[b] = base(pos(B[h]).sub(pos(B[b])), V(ref));
  }
  for (const l of ['Left', 'Right']) { LARGO[l + 'Arm'] = pos(B[l + 'ForeArm']).distanceTo(pos(B[l + 'Arm'])); LARGO[l + 'ForeArm'] = pos(B[l + 'Hand']).distanceTo(pos(B[l + 'ForeArm'])); }
  REPOSO_BASE.Hips = base(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
  H = pos(B.HeadTop_End).y - pos(B.LeftToe_End).y;
  /* escala: el largo de la pierna del maniquí sobre el de la figura de la app */
  const f0 = POSES.squat.frames[0];
  const pierna = pos(B.LeftLeg).distanceTo(pos(B.LeftUpLeg)) + pos(B.LeftFoot).distanceTo(pos(B.LeftLeg));
  escala = pierna / (V(f0.HL).distanceTo(V(f0.KL)) + V(f0.KL).distanceTo(V(f0.AL)));
  /* materiales: gris de maniquí, articulaciones grafito; los músculos en el shader */
  for (const m of piel) {
    const esJunta = /Joints/i.test(m.name) || /Joints/i.test(m.material.name);
    m.material = materialMusculos(esJunta ? { color: 0x2b2f42, roughness: .45, metalness: .3 } : undefined);
    m.userData.junta = esJunta;
  }
  prepararZonas();
}

/* ---------- músculos ---------- */
/* mus.x = trabaja más (violeta de la app); mus.y = también ayuda (1) o estabiliza (0,5), en violeta suave */
const uni = { cP: { value: ACENTO.clone() }, cS: { value: SUAVE.clone() }, uE: { value: 0.15 } };
function materialMusculos(o = { color: 0xc9ccd8, roughness: .5, metalness: .05 }) {
  const m = new THREE.MeshStandardMaterial(o);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = 'attribute vec2 mus;\nvarying vec2 vMus;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMus = mus;');
    sh.fragmentShader = 'uniform vec3 cP;\nuniform vec3 cS;\nuniform float uE;\nvarying vec2 vMus;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, cS, vMus.y * .72);\ndiffuseColor.rgb = mix(diffuseColor.rgb, cP, vMus.x * .95);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cP * vMus.x * uE + cS * vMus.y * uE * .35;');
  };
  return m;
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/* entre a y b, con bordes suaves de ancho f */
const entre = (a, b, x, f = .015) => sm(a - f, a + f, x) * (1 - sm(b - f, b + f, x));
const TRONCO = new Set(['abs', 'oblicuos', 'lumbar', 'trapSup', 'dorsales']);
let ZONAS = null; // por malla: { músculo: Float32Array }
/* Las zonas se miden en la pose de fábrica (T, palmas abajo, mirando a +z), con y = altura sobre la cadera / alto total
   (hombro ≈ 0,22; cuello ≈ 0,26; rodilla ≈ −0,29) y ax = distancia al centro / alto total (hombro ≈ 0,086). */
function prepararZonas() {
  const hipY = pos(B.Hips).y;
  const brazoL = pos(B.LeftArm), brazoR = pos(B.RightArm);
  ZONAS = new Map();
  for (const m of piel) {
    /* en las articulaciones (grafito) solo se pintan las del tronco: la cintura (abdomen, oblicuos, lumbar) y el cuello (trapecio) */
    const soloTronco = m.userData.junta;
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    const huesos = m.skeleton.bones.map(b => b.name.replace(/^mixamorig:?/, '').replace(/^(Left|Right)/, ''));
    const n = P.count, z = {}; for (const k in MUSCULOS) z[k] = new Float32Array(n);
    /* el lugar y la normal de cada vértice en la pose de fábrica, con el esqueleto aplicado (los datos vienen en otro sistema) */
    const p = new THREE.Vector3(), nn = new THREE.Vector3(), q = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      o.fromBufferAttribute(P, i); p.copy(o); m.applyBoneTransform(i, p); p.applyMatrix4(m.matrixWorld);
      nn.fromBufferAttribute(N, i); q.copy(o).addScaledVector(nn, o.length() * .002 + 1e-3); m.applyBoneTransform(i, q); q.applyMatrix4(m.matrixWorld);
      nn.subVectors(q, p).normalize();
      const w = {}; for (let j = 0; j < 4; j++) { const h = huesos[SI.getComponent(i, j)], v = SW.getComponent(i, j); if (v) w[h] = (w[h] || 0) + v; }
      const W = k => w[k] || 0, fr = sm(.05, .45, nn.z), at = sm(.05, .45, -nn.z), y = (p.y - hipY) / H, ax = Math.abs(p.x) / H;
      const dBrazo = Math.min(p.distanceTo(brazoL), p.distanceTo(brazoR)) / H;
      const adentro = -Math.sign(p.x) * nn.x, afuera = -adentro;          // la cara interna / externa del muslo o del torso
      const tronco = W('Spine') + W('Spine1') + W('Spine2') + W('Hips');
      /* piernas */
      z.cuadriceps[i] = W('UpLeg') * fr * sm(.0, .05, -y) * (1 - .8 * sm(.35, .7, adentro));
      z.isquios[i] = W('UpLeg') * at * sm(.1, .14, -y) * (1 - .7 * sm(.35, .7, adentro));
      z.aductores[i] = W('UpLeg') * sm(.15, .5, adentro) * entre(.03, .21, -y, .025) * (1 - sm(.55, .85, -nn.z));
      z.gluteos[i] = (W('Hips') + W('UpLeg')) * at * (1 - sm(.1, .14, -y)) * (1 - sm(.03, .06, y)) * (1 - sm(.4, .8, adentro));
      z.gemelos[i] = W('Leg') * sm(-.1, .4, -nn.z) * entre(.30, .45, -y, .02);
      /* tronco: atrás, del centro hacia afuera y de abajo hacia arriba */
      z.lumbar[i] = (W('Spine') + W('Hips') + W('Spine1')) * at * entre(.03, .125, y, .02) * (1 - sm(.045, .06, ax));
      /* trapecio medio e inferior + romboides: el rombo del centro, angosto abajo (T12) y ancho entre los omóplatos */
      const lim = .022 + Math.max(0, y - .12) * .32;
      z.trapMed[i] = (W('Spine2') + W('Spine1') + W('Shoulder') * .7) * at * entre(.115, .245, y, .015) * (1 - sm(lim - .006, lim + .006, ax));
      /* dorsal ancho y redondo mayor: todo el resto de la espalda media y baja, hasta el costado y la axila */
      z.dorsales[i] = Math.min(1, tronco + W('Shoulder') * .5) * sm(.1, .5, Math.max(-nn.z, afuera * .9)) * (1 - sm(.35, .7, nn.y))
        * entre(.035, .215, y, .015) * (y > .12 ? sm(lim, lim + .012, ax) : sm(.038, .05, ax)) * (1 - sm(.125, .14, ax));
      z.trapSup[i] = (W('Neck') + W('Shoulder') + W('Spine2') * .6) * sm(-.1, .35, Math.max(nn.y, -nn.z)) * (1 - sm(.1, .4, nn.z))
        * entre(.235, .31, y, .015) * (1 - sm(.085, .1, ax));
      z.abs[i] = (W('Spine') + W('Spine1') + W('Hips')) * fr * sm(-.01, .02, y) * (1 - sm(.15, .17, y)) * (1 - sm(.05, .065, ax));
      z.oblicuos[i] = (W('Spine') + W('Spine1') + W('Hips') * .7) * sm(.15, .55, afuera) * (1 - sm(.2, .5, -nn.z))
        * entre(.0, .15, y, .02) * sm(.035, .05, ax);
      /* pecho: la porción clavicular es el tercio de arriba (bajo la clavícula), la esternal el resto */
      const pec = (W('Spine2') + W('Spine1') + W('Shoulder')) * sm(.2, .6, nn.z) * (1 - sm(.11, .13, ax));
      z.pecho[i] = pec * entre(.15, .21, y, .012);
      z.pechoAlto[i] = pec * entre(.21, .275, y, .012);
      /* hombro: el deltoides envuelve la articulación; adelante, arriba (lateral en la T) y atrás */
      const delt = (W('Arm') + W('Shoulder') * .6) * (1 - sm(.055, .08, dBrazo)) * sm(.035, .06, ax - .07);
      z.deltAnt[i] = delt * sm(.2, .6, nn.z);
      z.deltLat[i] = delt * sm(.3, .7, nn.y) * (1 - sm(.4, .7, Math.abs(nn.z)));
      z.deltPost[i] = delt * sm(.2, .6, -nn.z);
      /* brazo (palmas abajo en la T: el bíceps mira adelante, el tríceps atrás) */
      const lejos = sm(.05, .08, dBrazo);
      z.triceps[i] = W('Arm') * sm(.05, .45, -nn.z) * lejos;
      z.biceps[i] = W('Arm') * sm(.05, .45, nn.z) * lejos;
      z.antebrazos[i] = W('ForeArm') * (.45 + .55 * sm(-.2, .6, -nn.y));
    }
    for (const k in z) for (let i = 0; i < n; i++) z[k][i] = soloTronco && !TRONCO.has(k) ? 0 : Math.min(1, z[k][i]);
    ZONAS.set(m, z);
    g.setAttribute('mus', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
}
function pintar(id, solo) {
  const e = EJ[id].m;
  for (const [m, z] of ZONAS) {
    const a = m.geometry.attributes.mus, arr = a.array;
    for (let i = 0; i < arr.length / 2; i++) {
      let pp = 0, ss = 0, ee = 0;
      if (solo) pp = z[solo][i];
      else { for (const k of e.p) pp = Math.max(pp, z[k][i]); for (const k of e.s) ss = Math.max(ss, z[k][i]); for (const k of e.e) ee = Math.max(ee, z[k][i]); }
      arr[i * 2] = pp; arr[i * 2 + 1] = Math.max(ss, ee * .5) * (1 - pp);
    }
    a.needsUpdate = true;
  }
}

/* ---------- la barra ---------- */
const acero = new THREE.MeshStandardMaterial({ color: 0xd9dbe3, metalness: .9, roughness: .25 });
const barra = (() => {
  const g = new THREE.Group();
  const disco = new THREE.MeshStandardMaterial({ color: 0x23263a, metalness: .2, roughness: .55 });
  const borde = new THREE.MeshStandardMaterial({ color: 0x7A66FF, metalness: .2, roughness: .4, emissive: 0x2a1f80, emissiveIntensity: .4 });
  const cil = (r, l, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 32), m); c.rotation.z = Math.PI / 2; return c; };
  g.add(cil(.014, 2.2, acero));
  for (const s of [-1, 1]) {
    const d = cil(.225, .05, disco); d.position.x = s * .8; g.add(d);
    const d2 = cil(.19, .035, disco); d2.position.x = s * .85; g.add(d2);
    const b = new THREE.Mesh(new THREE.TorusGeometry(.225, .006, 8, 64), borde); b.rotation.y = Math.PI / 2; b.position.x = s * (.8 - .026); g.add(b);
    const tope = cil(.03, .03, acero); tope.position.x = s * .895; g.add(tope);
  }
  g.visible = false; escena.add(g); return g;
})();

/* ---------- aparatos: banco plano, banco inclinado y barra fija, con las medidas de la app ---------- */
const equipo = new THREE.Group(); escena.add(equipo);
const MAT_EQ = {
  marco: new THREE.MeshStandardMaterial({ color: 0x2b2f42, roughness: .45, metalness: .5 }),
  tapizado: new THREE.MeshStandardMaterial({ color: 0x343a5c, roughness: .7, metalness: .05 }),
};
let piezas = [];          // { mesh, t, a, b } en coordenadas de la app
let eqOff = new THREE.Vector3(), eqLift = 0;
function armarEquipo(id) {
  for (const p of piezas) { equipo.remove(p.mesh); p.mesh.geometry.dispose(); }
  piezas = [];
  const e = EJ[id];
  for (const it of POSES[id].eq || []) {
    if (it.t === 'linea') {
      const a = it.a.slice(), b = it.b.slice();
      const vertical = Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-6;
      /* la barra fija: los parantes bajan hasta el piso */
      if (e.fija && vertical) { if (a[1] < b[1]) a[1] = 0; else b[1] = 0; }
      const esBarra = e.fija && !vertical;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, esBarra ? 28 : 16), esBarra ? acero : MAT_EQ.marco);
      piezas.push({ mesh: m, t: 'linea', a, b, r: it.w / 2 * (esBarra ? .75 : 1) });
    } else if (it.t === 'caja') {
      piezas.push({ mesh: new THREE.Mesh(new RoundedCaja(), MAT_EQ.tapizado), t: 'caja', a: it.a, b: it.b });
    } else if (it.t === 'losa') {
      piezas.push({ mesh: new THREE.Mesh(new RoundedCaja(), MAT_EQ.tapizado), t: 'losa', c: it.c, ejes: it.ejes, med: it.med });
    }
  }
  for (const p of piezas) equipo.add(p.mesh);
}
function RoundedCaja() { return new THREE.BoxGeometry(1, 1, 1); }
const Y = new THREE.Vector3(0, 1, 0);
/* las piezas en el mundo: app × escala + corrimiento; lo que en la app toca el piso, toca el piso */
function colocarEquipo() {
  const w = a => { const v = V(a).multiplyScalar(escala).add(eqOff); if (a[1] === 0) v.y = 0; return v; };
  for (const p of piezas) {
    const m = p.mesh;
    if (p.t === 'linea') {
      const A = w(p.a), Bv = w(p.b), d = Bv.clone().sub(A), l = d.length();
      m.position.copy(A).add(Bv).multiplyScalar(.5); m.quaternion.setFromUnitVectors(Y, d.normalize());
      m.scale.set(p.r * escala, l, p.r * escala);
    } else if (p.t === 'caja') {
      const A = w(p.a), Bv = w(p.b);
      m.position.copy(A).add(Bv).multiplyScalar(.5); m.quaternion.identity();
      m.scale.set(Math.abs(Bv.x - A.x), Math.abs(Bv.y - A.y), Math.abs(Bv.z - A.z));
    } else {
      m.position.copy(w(p.c));
      /* la tercera dirección se rehace (en la app viene invertida y la rotación saldría espejada) */
      const ex = V(p.ejes[0]), ey = V(p.ejes[1]); tmpM.makeBasis(ex, ey, new THREE.Vector3().crossVectors(ex, ey)); m.quaternion.setFromRotationMatrix(tmpM);
      m.scale.set(p.med[0] * 2 * escala, p.med[1] * 2 * escala, p.med[2] * 2 * escala);
    }
  }
}

/* ---------- pasar una pose de la app al esqueleto ---------- */
const lerpA = (a, b, t) => a && b ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] : (a || b);
function poseEn(id, u) {
  const F = POSES[id].frames, x = u * (F.length - 1), i = Math.min(F.length - 2, Math.floor(x)), t = x - i, a = F[i], b = F[i + 1], J = {};
  for (const k in a) if (k !== 'bar') J[k] = V(lerpA(a[k], b[k], t));
  for (const k of ['left', 'pu', 'leftC', 'up', 'fwdC']) if (J[k]) J[k].normalize();
  if (a.bar) { J.barC = V(lerpA(a.bar.c, b.bar.c, t)); J.barAx = V(lerpA(a.bar.ax, b.bar.ax, t)).normalize(); }
  return J;
}
/* eje de la bisagra (codo o rodilla); con el miembro casi recto usa una referencia del cuerpo para no girar de golpe */
function bisagra(arriba, abajo, resp) {
  const c = new THREE.Vector3().crossVectors(arriba, abajo), l = c.length(), r = resp.clone().normalize();
  if (l < 1e-4) return r;
  c.normalize(); if (c.dot(r) < 0 && l < .3) c.negate();
  const w = sm(.05, .35, l); return r.multiplyScalar(1 - w).add(c.multiplyScalar(w)).normalize();
}
/* hacia dónde mira la palma: adelante (prono), hacia la cara (supino), hacia los pies (acostado) o al techo (frontal) */
function palmaDe(e, J) {
  if (e.palma === 'atras') return J.fwdC.clone().negate();
  if (e.palma === 'pies') return J.up.clone().negate();
  if (e.palma === 'arriba') return J.up.clone();
  return J.fwdC.clone();
}
let bajoMin = Infinity;   // el punto más bajo del cuerpo (para que colgado no toque el piso)
function aplicarPose(J, id) {
  rig.position.set(0, 0, 0); rig.updateMatrixWorld(true);
  const objetivo = {};
  const dir = (a, b) => new THREE.Vector3().subVectors(J[b], J[a]).normalize();
  for (const [l, s] of [['Left', 'L'], ['Right', 'R']]) {
    const th = dir('H' + s, 'K' + s), sh = dir('K' + s, 'A' + s), pie = dir('L' + s, 'T' + s), ejeP = bisagra(th, sh, new THREE.Vector3().crossVectors(pie, th));
    objetivo[l + 'Shoulder'] = [dir('C' + s, 'S' + s), J.up];
    objetivo[l + 'UpLeg'] = [th, ejeP]; objetivo[l + 'Leg'] = [sh, ejeP]; objetivo[l + 'Foot'] = [dir('A' + s, 'T' + s), ejeP];
  }
  objetivo.Spine = [dir('P', 'M'), J.left]; objetivo.Spine1 = [dir('M', 'N'), J.leftC]; objetivo.Spine2 = [dir('M', 'N'), J.leftC];
  objetivo.Neck = [dir('N', 'H'), J.leftC]; objetivo.Head = [dir('N', 'H'), J.leftC];
  /* la cadera: lugar y giro */
  const hips = B.Hips;
  const qh = base(J.pu, J.left).multiply(REPOSO_BASE.Hips.clone().invert()).multiply(REPOSO.Hips);
  ponerMundo(hips, qh);
  const ph = J.P.clone().multiplyScalar(escala); hips.position.copy(hips.parent.worldToLocal(ph)); hips.updateMatrixWorld(true);
  const e = EJ[id];
  if (e.colgado) eqOff.set(0, eqLift, 0);
  const esBrazo = b => /(Arm|ForeArm|Hand)$/.test(b);
  for (const [b] of CADENA) { if (!esBrazo(b)) orientar(b, objetivo[b]); }
  /* los pies: si apoya la planta el pie queda plano y solo gira hacia donde apunta; colgado, van como en la app */
  for (const [l, s] of [['Left', 'L'], ['Right', 'R']]) {
    if (e.apoyo.includes('A')) {
      ponerMundo(B[l + 'Foot'], girarEnPiso(dir('A' + s, 'T' + s), J.fwdC).multiply(REPOSO[l + 'Foot']));
      B[l + 'ToeBase'].quaternion.copy(REPOSO_LOCAL[l + 'ToeBase']); B[l + 'ToeBase'].updateMatrixWorld(true);
    }
  }
  const palmaN = palmaDe(e, J);
  /* dónde va cada muñeca (antes de correr el cuerpo) y la dirección de los dedos */
  let barC = null, barAx = null;
  if (e.barra && J.barC) {
    /* la barra libre: en el mismo lugar respecto del cuello que en la app */
    barC = pos(B.Neck).add(new THREE.Vector3().subVectors(J.barC, J.N).multiplyScalar(escala));
    if (!e.rack) barC.add(J.fwdC.clone().multiplyScalar(-.01 * H));
    /* frontal: la barra apoya arriba de los deltoides delanteros, contra el cuello (sobre la articulación del hombro y delante) */
    else barC = pos(B.LeftArm).add(pos(B.RightArm)).multiplyScalar(.5).add(J.fwdC.clone().multiplyScalar(RACK.fwd)).add(J.up.clone().multiplyScalar(RACK.up));
    barAx = J.barAx.clone();
  }
  const muneca = {}, dedos = {};
  for (const s of ['L', 'R']) {
    const G = J['G' + s], Wm = J['W' + s];
    if (e.rack) {
      /* agarre de frontal: la barra apoya en los hombros; los dedos (de la segunda falange en adelante) por debajo, palma al techo,
         la muñeca doblada hacia atrás delante de la barra y los codos altos y adelante */
      const P = barC.clone().add(barAx.clone().multiplyScalar(G.clone().sub(J.barC).dot(barAx) * escala));
      const lado = J.left.clone().multiplyScalar(s === 'L' ? 1 : -1), hombro = pos(B[s === 'L' ? 'LeftArm' : 'RightArm']);
      P.add(lado.clone().multiplyScalar(hombro.clone().sub(P).dot(lado) + RACK.ancho));    /* manos apenas por fuera de los hombros */
      muneca[s] = P.clone().add(J.fwdC.clone().multiplyScalar(RACK.mf)).add(J.up.clone().multiplyScalar(RACK.mu));
      dedos[s] = J.fwdC.clone().negate().add(J.up.clone().multiplyScalar(RACK.du)).normalize();
    } else if (barC || e.fija) {
      /* la barra (libre o fija) cruza la palma justo debajo de los nudillos (8 cm sobre la muñeca) y queda delante de la palma */
      const P = barC ? barC.clone().add(barAx.clone().multiplyScalar(G.clone().sub(J.barC).dot(barAx) * escala))
        : G.clone().multiplyScalar(escala).add(eqOff);
      dedos[s] = new THREE.Vector3().subVectors(G, Wm).normalize();
      muneca[s] = P.add(dedos[s].clone().multiplyScalar(-.08)).add(palmaN.clone().multiplyScalar(-.03));
    } else {
      dedos[s] = new THREE.Vector3().subVectors(G, Wm).normalize();
      muneca[s] = null;
    }
  }
  /* apoyo: los pies quedan donde los pone la app; colgado, el cuerpo cuelga de las manos */
  if (e.apoyo.length) {
    const obj = new THREE.Vector3(), act = new THREE.Vector3(); let n = 0;
    for (const s of ['L', 'R']) { obj.add(J['A' + s].clone().multiplyScalar(escala)); act.add(pos(B[s === 'L' ? 'LeftFoot' : 'RightFoot'])); n++; }
    rig.position.copy(obj.sub(act).divideScalar(n));
  } else {
    /* cuánto correr el cuerpo para que, con el brazo como en la app, la muñeca llegue a la barra */
    const d = new THREE.Vector3();
    for (const [l, s] of [['Left', 'L'], ['Right', 'R']]) {
      const S = pos(B[l + 'Arm']), brazo = new THREE.Vector3().subVectors(J['W' + s], J['S' + s]);
      const largo = Math.min(brazo.length() * escala, (LARGO[l + 'Arm'] + LARGO[l + 'ForeArm']) * .97);
      d.add(muneca[s].clone().sub(S.add(brazo.normalize().multiplyScalar(largo))));
    }
    rig.position.copy(d.multiplyScalar(.5));
  }
  rig.updateMatrixWorld(true);
  if (barC && e.apoyo.length) { barC.add(rig.position); for (const s of ['L', 'R']) muneca[s].add(rig.position); }
  /* los brazos: llegan (IK de dos huesos) a la muñeca, con el codo hacia donde lo pone la app */
  for (const [l, s] of [['Left', 'L'], ['Right', 'R']]) {
    const S = pos(B[l + 'Arm']), a = LARGO[l + 'Arm'], b2 = LARGO[l + 'ForeArm'];
    const T = muneca[s] || S.clone().add(new THREE.Vector3().subVectors(J['W' + s], J['S' + s]).multiplyScalar(escala));
    const st = T.clone().sub(S); let d = st.length(); st.normalize(); d = Math.min(d, (a + b2) * .999);
    let polo;
    if (e.rack) polo = J.fwdC.clone().add(J.up.clone().multiplyScalar(-RACK.pd));
    else {
      const fs = J['S' + s], fe = new THREE.Vector3().subVectors(J['E' + s], fs), fw = new THREE.Vector3().subVectors(J['W' + s], fs).normalize();
      polo = fe.sub(fw.clone().multiplyScalar(fe.dot(fw)));
    }
    polo.sub(st.clone().multiplyScalar(polo.dot(st)));
    if (polo.lengthSq() < 1e-6) polo.copy(J.fwdC).negate(); polo.normalize();
    const x = (a * a - b2 * b2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    const E = S.clone().add(st.clone().multiplyScalar(x)).add(polo.multiplyScalar(h)), W = S.clone().add(st.clone().multiplyScalar(d));
    const ua = E.clone().sub(S).normalize(), fa = W.clone().sub(E).normalize();
    const eje = bisagra(ua, fa, new THREE.Vector3().crossVectors(ua, J.fwdC));
    orientar(l + 'Arm', [ua, eje]); orientar(l + 'ForeArm', [fa, eje]);
    /* la mano: los dedos hacia la barra y la palma según el agarre */
    const dm = dedos[s];
    orientar(l + 'Hand', [dm, l === 'Left' ? palmaN : palmaN.clone().negate()]);
    cerrarDedos(l, dm, palmaN, e.agarre);   /* también sin agarre: si no, al cambiar de ejercicio los dedos quedan cerrados */
  }
  rig.updateMatrixWorld(true);
  let bajo = Infinity; for (const k of ['LeftToe_End', 'RightToe_End', 'LeftFoot', 'RightFoot', 'LeftHandMiddle1', 'RightHandMiddle1']) bajo = Math.min(bajo, pos(B[k]).y);
  const suelo = .012 * H;
  if (e.colgado) {
    /* colgado: la barra fija no se mueve; si los pies tocaran el piso, se sube todo junto (eqLift se calcula al elegir) */
    bajoMin = Math.min(bajoMin, bajo);
  } else {
    /* que nada quede debajo del piso; el banco va con el cuerpo */
    rig.position.y += suelo - bajo; rig.updateMatrixWorld(true);
    if (barC) barC.y += suelo - bajo;
    eqOff.copy(rig.position);
  }
  if (barC) {
    barra.visible = true; barra.position.copy(barC);
    barra.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), barAx);
  } else barra.visible = false;
  colocarEquipo();
}
/* el giro (solo alrededor de la vertical) que lleva el frente de fábrica (+z) a la dirección d vista desde arriba */
function girarEnPiso(d, resp) {
  const h = new THREE.Vector3(d.x, 0, d.z);
  if (h.lengthSq() < 1e-6) h.set(resp.x, 0, resp.z);
  if (h.lengthSq() < 1e-6) h.set(0, 0, 1);
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), h.normalize());
}
function orientar(b, o) {
  if (!o) return;
  ponerMundo(B[b], base(o[0], o[1]).multiply(REPOSO_BASE[b].clone().invert()).multiply(REPOSO[b]));
}
/* agarrar la barra: cada falange gira hacia la palma */
const DEDOS = ['Index', 'Middle', 'Ring', 'Pinky'];
function cerrarDedos(l, dir, palma, ang) {
  const eje = new THREE.Vector3().crossVectors(dir, palma).normalize(), q = new THREE.Quaternion();
  /* cada cuadro arranca de los dedos estirados (si no, el giro se suma cuadro a cuadro) */
  for (const d of DEDOS) for (let k = 1; k <= 3; k++) { const b = B[l + 'Hand' + d + k]; if (b) b.quaternion.copy(REPOSO_LOCAL[l + 'Hand' + d + k]); }
  B[l + 'Hand'].updateMatrixWorld(true);
  for (const d of DEDOS) for (let k = 1; k <= 3; k++) {
    const b = B[l + 'Hand' + d + k]; if (!b) continue;
    q.setFromAxisAngle(eje, ang * (k === 1 ? .55 : .75));
    ponerMundo(b, q.multiply(b.getWorldQuaternion(new THREE.Quaternion())));
  }
  /* el pulgar: abierto si no agarra; si agarra, gira hacia el lado de la palma y se cierra sobre la barra */
  for (let k = 1; k <= 3; k++) { const b = B[l + 'HandThumb' + k]; if (b) { b.quaternion.copy(REPOSO_LOCAL[l + 'HandThumb' + k]); b.updateMatrixWorld(true); } }
  if (!ang || !B[l + 'HandThumb2']) return;
  const v = pos(B[l + 'HandThumb2']).sub(pos(B[l + 'HandThumb1']));
  const signo = Math.sign(new THREE.Vector3().crossVectors(dir, v).dot(palma)) || 1;
  q.setFromAxisAngle(dir, signo * PULGAR.gira * ang);
  ponerMundo(B[l + 'HandThumb1'], q.multiply(B[l + 'HandThumb1'].getWorldQuaternion(new THREE.Quaternion())));
  for (const k of [2, 3]) {
    const b = B[l + 'HandThumb' + k], d = pos(B[l + 'HandThumb' + (k + 1)] || b).sub(pos(b)).normalize();
    const e2 = new THREE.Vector3().crossVectors(d, palma).normalize();
    q.setFromAxisAngle(e2, PULGAR.cierra * ang);
    ponerMundo(b, q.multiply(b.getWorldQuaternion(new THREE.Quaternion())));
  }
}
const PULGAR = { gira: .7, cierra: .35 };
const RACK = { fwd: .075, up: .09, ancho: .05, mf: .05, mu: -.03, du: 0, pd: .5 };
function ponerMundo(b, qMundo) {
  b.parent.getWorldQuaternion(tq2); b.quaternion.copy(tq2.invert().multiply(qMundo)); b.updateMatrixWorld(true);
}

/* ---------- cámara libre ---------- */
/* Un dedo gira (de costado y de arriba abajo), dos dedos acercan o alejan; no vuelve sola. «Recentrar» vuelve a la vista del ejercicio. */
let actual = 'squat', t = 0, play = true, centro = new THREE.Vector3(), radio = 1;
const vista = { yaw: 0, pitch: .3, zoom: 1 }, PITCH_MIN = RAD(-8), PITCH_MAX = RAD(82), ZOOM_MIN = .35, ZOOM_MAX = 2.2;
function vistaInicial() { const c = EJ[actual].cam || POSES[actual].cam; return { yaw: RAD(c.yaw), pitch: RAD(Math.max(10, c.pitch)), zoom: 1 }; }
function encuadrar(id) {
  const cuerpo = new THREE.Box3(), caja3 = new THREE.Box3();
  eqLift = 0; bajoMin = Infinity;
  for (const u of [0, .25, .5, .75, 1]) {
    aplicarPose(poseEn(id, u), id);
    for (const k in B) cuerpo.expandByPoint(pos(B[k]));
  }
  /* colgado: si en algún momento los pies bajan del piso, se sube todo (barra incluida) */
  if (EJ[id].colgado && bajoMin < .02 * H) { eqLift = .02 * H - bajoMin; cuerpo.translate(new THREE.Vector3(0, eqLift, 0)); }
  cuerpo.expandByScalar(.07 * H); caja3.copy(cuerpo);
  const c = cuerpo.getCenter(new THREE.Vector3());
  /* la barra y los aparatos entran, pero sin agrandar de más el encuadre del cuerpo */
  if (EJ[id].barra) caja3.expandByPoint(c.clone().setX(c.x - .75)).expandByPoint(c.clone().setX(c.x + .75));
  aplicarPose(poseEn(id, 0), id); equipo.updateMatrixWorld(true);
  for (const p of piezas) { const bb = new THREE.Box3().setFromObject(p.mesh); bb.min.x = Math.max(bb.min.x, c.x - .75); bb.max.x = Math.min(bb.max.x, c.x + .75); bb.min.y = Math.max(bb.min.y, cuerpo.min.y - .1); caja3.union(bb); }
  caja3.getCenter(centro); radio = caja3.getSize(new THREE.Vector3()).length() / 2;
  const tam = Math.max(cuerpo.max.x - cuerpo.min.x, cuerpo.max.z - cuerpo.min.z) * 1.25;
  sombra.scale.set(tam, tam * .8, 1); sombra.position.set(c.x, .003, c.z);
  aro.scale.setScalar(tam * .5); aro.position.set(c.x, .002, c.z);
}
function ponerCamara() {
  const d = radio / Math.sin(RAD(camara.fov / 2)) * (camara.aspect < 1 ? .97 / Math.min(1, camara.aspect * 1.2) : .82) * vista.zoom;
  camara.position.set(centro.x + Math.sin(vista.yaw) * Math.cos(vista.pitch) * d, centro.y + Math.sin(vista.pitch) * d, centro.z + Math.cos(vista.yaw) * Math.cos(vista.pitch) * d);
  camara.lookAt(centro);
}
/* el mismo recorrido que la ficha de la app: 2,8 s, ida hasta 0,45, pausa arriba, vuelta desde 0,55 */
const animU = x => x < .45 ? x / .45 : x < .55 ? 1 : 1 - (x - .55) / .45;
const facil = u => u * u * (3 - 2 * u);

function tam() {
  const r = caja.getBoundingClientRect(); render.setSize(r.width, r.height, false);
  camara.aspect = r.width / r.height; camara.updateProjectionMatrix(); pedir();
}
new ResizeObserver(tam).observe(caja);

let ultimo = 0, raf = 0;
function cuadro(now) {
  raf = 0; if (window.__quieto) return; const dt = ultimo ? Math.min(.05, (now - ultimo) / 1000) : 0; ultimo = now;
  if (play) t = (t + dt) % PERIODO;
  const u = facil(animU(t / PERIODO));
  aplicarPose(poseEn(actual, u), actual);
  uni.uE.value = .12 + .22 * u;
  ponerCamara(); render.render(escena, camara);
  if (play) pedir();
}
function pedir() { if (!raf && !document.hidden) raf = requestAnimationFrame(cuadro); }
document.addEventListener('visibilitychange', () => { ultimo = 0; pedir(); });

const dedosEnPantalla = new Map(); let gesto = null;
const movida = () => caja.classList.toggle('movida', Math.abs(vista.yaw - vistaInicial().yaw) > .02 || Math.abs(vista.pitch - vistaInicial().pitch) > .02 || Math.abs(vista.zoom - 1) > .02);
function empezarGesto() {
  const p = [...dedosEnPantalla.values()];
  gesto = p.length >= 2 ? { dos: true, dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, zoom: vista.zoom }
    : p.length === 1 ? { dos: false, x: p[0].x, y: p[0].y, yaw: vista.yaw, pitch: vista.pitch } : null;
}
lienzo.addEventListener('pointerdown', e => {
  dedosEnPantalla.set(e.pointerId, { x: e.clientX, y: e.clientY });
  caja.classList.add('girando'); empezarGesto();
  try { lienzo.setPointerCapture(e.pointerId); } catch (_) { /* sin captura igual anda */ }
});
lienzo.addEventListener('pointermove', e => {
  if (!dedosEnPantalla.has(e.pointerId)) return;
  dedosEnPantalla.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!gesto) return;
  const w = caja.clientWidth || 300, h = caja.clientHeight || 400;
  if (gesto.dos) {
    const p = [...dedosEnPantalla.values()], dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
    vista.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, gesto.zoom * gesto.dist / dist));
  } else {
    vista.yaw = gesto.yaw - (e.clientX - gesto.x) / w * Math.PI * 1.3;
    vista.pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, gesto.pitch + (e.clientY - gesto.y) / h * Math.PI * .9));
  }
  movida(); pedir();
});
const soltar = e => {
  dedosEnPantalla.delete(e.pointerId); empezarGesto();
  if (!dedosEnPantalla.size) caja.classList.remove('girando');
};
lienzo.addEventListener('pointerup', soltar); lienzo.addEventListener('pointercancel', soltar); lienzo.addEventListener('lostpointercapture', soltar);
lienzo.addEventListener('wheel', e => { e.preventDefault(); vista.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, vista.zoom * Math.exp(e.deltaY * .0015))); movida(); pedir(); }, { passive: false });
/* Safari: el pellizco del sistema (gesturestart) no tiene que achicar la página */
for (const ev of ['gesturestart', 'gesturechange']) lienzo.addEventListener(ev, e => e.preventDefault());
lienzo.addEventListener('keydown', e => {
  const k = e.key; let ok = true;
  if (k === 'ArrowLeft') vista.yaw += .3; else if (k === 'ArrowRight') vista.yaw -= .3;
  else if (k === 'ArrowUp') vista.pitch = Math.min(PITCH_MAX, vista.pitch + .2); else if (k === 'ArrowDown') vista.pitch = Math.max(PITCH_MIN, vista.pitch - .2);
  else if (k === '+' || k === '=') vista.zoom = Math.max(ZOOM_MIN, vista.zoom / 1.15); else if (k === '-') vista.zoom = Math.min(ZOOM_MAX, vista.zoom * 1.15);
  else if (k === '0' || k === 'Home') Object.assign(vista, vistaInicial()); else ok = false;
  if (ok) { e.preventDefault(); movida(); pedir(); }
});
$('#recentrar').addEventListener('click', () => { Object.assign(vista, vistaInicial()); movida(); pedir(); });

/* ---------- interfaz ---------- */
const FUENTES_DE = { sentadilla: [0, 1], banca: [2, 3], dominadas: [4] };
const grupoDe = id => GRUPOS.find(g => g.vars.includes(id));
const lista = ks => ks.map(k => MUSCULOS[k]).join(', ');
function elegir(id) {
  actual = id; t = 0;
  const e = EJ[id], g = grupoDe(id);
  document.querySelectorAll('[data-grupo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.grupo === g.id ? 'true' : 'false'));
  const vars = $('#variantes'); vars.textContent = '';
  for (const v of g.vars) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = EJ[v].corto; b.dataset.ej = v;
    b.setAttribute('aria-pressed', v === id ? 'true' : 'false'); b.addEventListener('click', () => { if (v !== actual) elegir(v); });
    vars.append(b);
  }
  $('#titulo').textContent = e.n;
  $('#prin').textContent = lista(e.m.p); $('#secu').textContent = lista(e.m.s); $('#esta').textContent = lista(e.m.e);
  const tec = $('#tecnica'); tec.textContent = '';
  for (const [k, v] of e.tec) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; tec.append(dt, dd); }
  $('#porque').textContent = e.por;
  const f = $('#fuentes'); f.textContent = '';
  for (const i of FUENTES_DE[g.id]) { const li = document.createElement('li'), a = document.createElement('a'); a.href = FUENTES[i][1]; a.textContent = FUENTES[i][0]; a.target = '_blank'; a.rel = 'noopener'; li.append(a); f.append(li); }
  lienzo.setAttribute('aria-label', e.n + ' en 3D. Trabajan sobre todo ' + lista(e.m.p) + '; también ayudan ' + lista(e.m.s) + '; estabilizan ' + lista(e.m.e) + '.');
  armarEquipo(id); pintar(id); encuadrar(id);
  Object.assign(vista, vistaInicial()); movida();
  if (history.replaceState) history.replaceState(null, '', '?ej=' + id + (location.search.includes('dbg') ? '&dbg' : ''));
  ultimo = 0; pedir();
}
document.querySelectorAll('[data-grupo]').forEach(b => b.addEventListener('click', () => { const g = GRUPOS.find(x => x.id === b.dataset.grupo); if (!g.vars.includes(actual)) elegir(g.vars[0]); }));
const bPlay = $('#play');
bPlay.addEventListener('click', () => {
  play = !play; bPlay.setAttribute('aria-label', play ? 'Pausa' : 'Reproducir'); bPlay.dataset.on = play ? '1' : '0'; ultimo = 0; pedir();
});

const t0 = performance.now();
cargarModelo().then(() => {
  const pedido = new URLSearchParams(location.search).get('ej');
  tam(); elegir(EJ[pedido] ? pedido : 'squat');
  caja.classList.add('listo');
  window.__listo = Math.round(performance.now() - t0);
}).catch(err => { console.error(err); $('#estado').textContent = 'No se pudo cargar el muñeco. Recargá la página.'; caja.classList.add('error'); });

/* ---------- solo para revisar (con ?dbg) ---------- */
if (new URLSearchParams(location.search).has('dbg')) window.__dbg = {
  /* primer plano de un hueso (o del centro) en un momento y ángulo dados */
  foto(id, u, hueso, yaw, pitch, dist) {
    window.__quieto = true; play = false; if (actual !== id) elegir(id);
    aplicarPose(poseEn(id, u), id);
    const c = hueso ? pos(B[hueso]) : centro.clone(), y = RAD(yaw), p = RAD(pitch);
    camara.position.set(c.x + Math.sin(y) * Math.cos(p) * dist, c.y + Math.sin(p) * dist, c.z + Math.cos(y) * Math.cos(p) * dist);
    camara.lookAt(c); render.render(escena, camara);
  },
  /* pinta un solo músculo (o vuelve al ejercicio con null) */
  zona(k) { pintar(actual, k || undefined); },
  /* la pose de fábrica, para revisar las zonas */
  reposo(yaw = 0, pitch = 0, dist = 3.2) {
    window.__quieto = true; rig.position.set(0, 0, 0); barra.visible = false; equipo.visible = false;
    for (const k in B) B[k].quaternion.copy(REPOSO_LOCAL[k]);
    rig.updateMatrixWorld(true);
    const c = new THREE.Vector3(0, H * .5, 0), y = RAD(yaw), p = RAD(pitch);
    camara.position.set(c.x + Math.sin(y) * Math.cos(p) * dist, c.y + Math.sin(p) * dist, c.z + Math.cos(y) * Math.cos(p) * dist);
    camara.lookAt(c); render.render(escena, camara);
  },
  /* la mano izquierda: hacia dónde van los dedos y la palma, y dónde está respecto de la barra */
  mano(id, u) {
    aplicarPose(poseEn(id, u), id); const r = v => v.toArray().map(x => +x.toFixed(2));
    const M = pos(B.LeftHand), dedosV = pos(B.LeftHandMiddle1).sub(M).normalize();
    const palmaV = new THREE.Vector3(0, -1, 0).applyQuaternion(B.LeftHand.getWorldQuaternion(new THREE.Quaternion()).multiply(REPOSO.LeftHand.clone().invert()));
    return { dedos: r(dedosV), palma: r(palmaV), muneca: r(M), barra: barra.visible ? r(barra.position) : null, codo: r(pos(B.LeftForeArm)), hombro: r(pos(B.LeftArm)) };
  },
  RACK, vista, eqLift: () => eqLift, escala: () => escala,
};
