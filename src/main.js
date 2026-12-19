/* Swole · prototipo del muñeco 3D (three.js + maniquí X Bot de Mixamo).
   Las poses son las mismas de la app (js/macaco3d-ej.js): se sacan como posiciones de articulaciones (tools/sacar-poses.js) y acá
   se pasan al esqueleto del maniquí: cada hueso apunta hacia su articulación siguiente y gira según la bisagra del codo o la rodilla.
   Los músculos se pintan sin texturas: cada vértice sabe de qué hueso depende (pesos del esqueleto) y hacia dónde mira; con eso se arman
   las zonas (cuádriceps = muslo de frente, isquios = muslo de atrás, etc.). Mundo: x = izquierda de la figura, y = arriba, z = adelante. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import POSES from './poses.json';

const EJ = {
  squat: { n: 'Sentadilla con barra', p: ['cuadriceps', 'gluteos'], s: ['isquios', 'lumbar', 'abs'], apoyo: ['A'], barra: true, palma: 'fwdC', agarre: 1.5 },
  pushup: { n: 'Flexiones', p: ['pecho'], s: ['triceps', 'hombros', 'abs'], apoyo: ['T'], manosPiso: true, barra: false, palma: 'abajo', agarre: 0, cam: { yaw: 62, pitch: 8 } },
};
const NOMBRE = { cuadriceps: 'Cuádriceps', gluteos: 'Glúteos', isquios: 'Isquiotibiales', lumbar: 'Espalda baja', abs: 'Abdominales', pecho: 'Pecho', triceps: 'Tríceps', hombros: 'Hombros' };
const ACENTO = new THREE.Color('#7A66FF'), SUAVE = new THREE.Color('#B4A9FF');
const PERIODO = 2.8, GIRO_MAX = THREE.MathUtils.degToRad(70);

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
let piel = [], H = 1, escala = 1, mat = null;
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
    if (esJunta) { m.material = new THREE.MeshStandardMaterial({ color: 0x2b2f42, roughness: .45, metalness: .35 }); continue; }
    m.material = mat = materialMusculos();
  }
  prepararZonas();
}

/* ---------- músculos ---------- */
const uni = { cP: { value: ACENTO.clone() }, cS: { value: SUAVE.clone() }, uE: { value: 0.15 } };
function materialMusculos() {
  const m = new THREE.MeshStandardMaterial({ color: 0xc9ccd8, roughness: .5, metalness: .05 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = 'attribute vec2 mus;\nvarying vec2 vMus;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMus = mus;');
    sh.fragmentShader = 'uniform vec3 cP;\nuniform vec3 cS;\nuniform float uE;\nvarying vec2 vMus;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, cS, vMus.y * .7);\ndiffuseColor.rgb = mix(diffuseColor.rgb, cP, vMus.x * .95);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cP * vMus.x * uE + cS * vMus.y * uE * .35;');
  };
  return m;
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let ZONAS = null; // por malla: { nombreZona: Float32Array }
function prepararZonas() {
  const hipY = pos(B.Hips).y;
  const brazoL = pos(B.LeftArm), brazoR = pos(B.RightArm);
  ZONAS = new Map();
  for (const m of piel) {
    if (m.material !== mat) continue;
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    const huesos = m.skeleton.bones.map(b => b.name.replace(/^mixamorig:?/, '').replace(/^(Left|Right)/, ''));
    const n = P.count, z = {}; for (const k in NOMBRE) z[k] = new Float32Array(n);
    /* el lugar y la normal de cada vértice en la pose de fábrica, con el esqueleto aplicado (los datos vienen en otro sistema) */
    const p = new THREE.Vector3(), nn = new THREE.Vector3(), q = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      o.fromBufferAttribute(P, i); p.copy(o); m.applyBoneTransform(i, p); p.applyMatrix4(m.matrixWorld);
      nn.fromBufferAttribute(N, i); q.copy(o).addScaledVector(nn, o.length() * .002 + 1e-3); m.applyBoneTransform(i, q); q.applyMatrix4(m.matrixWorld);
      nn.subVectors(q, p).normalize();
      const w = {}; for (let j = 0; j < 4; j++) { const h = huesos[SI.getComponent(i, j)], v = SW.getComponent(i, j); if (v) w[h] = (w[h] || 0) + v; }
      const W = k => w[k] || 0, fr = sm(.05, .45, nn.z), at = sm(.05, .45, -nn.z), y = (p.y - hipY) / H, ax = Math.abs(p.x) / H;
      const dBrazo = Math.min(p.distanceTo(brazoL), p.distanceTo(brazoR)) / H;
      z.cuadriceps[i] = W('UpLeg') * fr * sm(.0, .05, -y);
      z.isquios[i] = W('UpLeg') * at * sm(.1, .14, -y);
      z.gluteos[i] = (W('Hips') + W('UpLeg')) * at * (1 - sm(.1, .14, -y)) * (1 - sm(.03, .06, y));
      z.lumbar[i] = (W('Spine') + W('Hips') + W('Spine1')) * at * sm(.03, .06, y) * (1 - sm(.14, .17, y)) * (1 - sm(.06, .08, ax));
      z.abs[i] = (W('Spine') + W('Spine1') + W('Hips')) * fr * sm(-.01, .02, y) * (1 - sm(.15, .17, y)) * (1 - sm(.06, .075, ax));
      z.pecho[i] = (W('Spine2') + W('Spine1') + W('Shoulder')) * sm(.2, .6, nn.z) * sm(.15, .18, y) * (1 - sm(.27, .29, y)) * (1 - sm(.11, .13, ax));
      z.hombros[i] = (W('Arm') + W('Shoulder') * .6) * (1 - sm(.05, .075, dBrazo)) * sm(.2, .5, nn.y + Math.abs(nn.x) * .6);
      z.triceps[i] = W('Arm') * sm(.05, .45, -nn.z) * sm(.05, .08, dBrazo);
    }
    for (const k in z) for (let i = 0; i < n; i++) z[k][i] = Math.min(1, z[k][i]);
    ZONAS.set(m, z);
    g.setAttribute('mus', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
}
function pintar(id) {
  const e = EJ[id];
  for (const [m, z] of ZONAS) {
    const a = m.geometry.attributes.mus, arr = a.array;
    for (let i = 0; i < arr.length / 2; i++) {
      let pp = 0, ss = 0; for (const k of e.p) pp = Math.max(pp, z[k][i]); for (const k of e.s) ss = Math.max(ss, z[k][i]);
      arr[i * 2] = pp; arr[i * 2 + 1] = ss * (1 - pp);
    }
    a.needsUpdate = true;
  }
}

/* ---------- la barra ---------- */
const barra = (() => {
  const g = new THREE.Group();
  const acero = new THREE.MeshStandardMaterial({ color: 0xd9dbe3, metalness: .9, roughness: .25 });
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
function aplicarPose(J, id) {
  rig.position.set(0, 0, 0); rig.updateMatrixWorld(true);
  const objetivo = {};
  const dir = (a, b) => new THREE.Vector3().subVectors(J[b], J[a]).normalize();
  for (const [l, s] of [['Left', 'L'], ['Right', 'R']]) {
    const ua = dir('S' + s, 'E' + s), fa = dir('E' + s, 'W' + s), ejeB = bisagra(ua, fa, new THREE.Vector3().crossVectors(ua, J.fwdC));
    const th = dir('H' + s, 'K' + s), sh = dir('K' + s, 'A' + s), pie = dir('L' + s, 'T' + s), ejeP = bisagra(th, sh, new THREE.Vector3().crossVectors(pie, th));
    objetivo[l + 'Shoulder'] = [dir('C' + s, 'S' + s), J.up];
    objetivo[l + 'Arm'] = [ua, ejeB]; objetivo[l + 'ForeArm'] = [fa, ejeB]; objetivo[l + 'Hand'] = [dir('W' + s, 'G' + s), ejeB];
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
  const esBrazo = b => /(Arm|ForeArm|Hand)$/.test(b);
  for (const [b] of CADENA) { if (!esBrazo(b)) orientar(b, objetivo[b]); }
  /* los pies: si apoya la planta (sentadilla) el pie queda plano y solo gira hacia donde apunta; si apoya las puntas
     (flexiones) el pie va como en la app y los dedos se doblan hasta quedar planos en el piso, hacia la cabeza */
  for (const [l, s] of [['Left', 'L'], ['Right', 'R']]) {
    if (e.apoyo.includes('A')) {
      ponerMundo(B[l + 'Foot'], girarEnPiso(dir('A' + s, 'T' + s), J.fwdC).multiply(REPOSO[l + 'Foot']));
      B[l + 'ToeBase'].quaternion.copy(REPOSO_LOCAL[l + 'ToeBase']); B[l + 'ToeBase'].updateMatrixWorld(true);
    } else if (e.apoyo.includes('T')) {
      ponerMundo(B[l + 'ToeBase'], girarEnPiso(new THREE.Vector3().subVectors(J.P, J['A' + s]), J.fwdC).multiply(REPOSO[l + 'ToeBase']));
    }
  }
  /* apoyo: los pies (o las puntas) quedan donde los pone la app */
  const obj = new THREE.Vector3(), act = new THREE.Vector3(); let n = 0;
  const hueso = { A: ['LeftFoot', 'RightFoot'], G: ['LeftHandMiddle1', 'RightHandMiddle1'], T: ['LeftToe_End', 'RightToe_End'] };
  for (const k of e.apoyo) for (const [i, s] of [[0, 'L'], [1, 'R']]) { obj.add(J[k + s].clone().multiplyScalar(escala)); act.add(pos(B[hueso[k][i]])); n++; }
  rig.position.copy(obj.sub(act).divideScalar(n)); rig.updateMatrixWorld(true);
  /* los brazos: llegan (IK de dos huesos) a la muñeca de la app, con el codo hacia donde lo pone la app */
  /* la barra: en el mismo lugar respecto del cuello que en la app; las manos van a agarrarla */
  let barC = null, barAx = null;
  if (e.barra && J.barC) {
    barC = pos(B.Neck).add(new THREE.Vector3().subVectors(J.barC, J.N).multiplyScalar(escala)).add(J.fwdC.clone().multiplyScalar(-.01 * H));
    barAx = J.barAx.clone();
  }
  const palmaN = e.palma === 'abajo' ? new THREE.Vector3(0, -1, 0) : J.fwdC.clone();
  for (const [l, s] of [['Left', 'L'], ['Right', 'R']]) {
    const S = pos(B[l + 'Arm']), a = LARGO[l + 'Arm'], b2 = LARGO[l + 'ForeArm'];
    /* la muñeca, medida desde el hombro (el maniquí no tiene el torso del mismo largo que la figura de la app); si la mano se
       apoya en el piso, va al piso */
    const T = barC
      /* la barra cruza la palma justo debajo de los nudillos (8 cm sobre la muñeca) y queda delante de la palma, no adentro */
      ? barC.clone().add(barAx.clone().multiplyScalar(J['G' + s].clone().sub(J.barC).dot(barAx) * escala))
        .add(new THREE.Vector3().subVectors(J['W' + s], J['G' + s]).normalize().multiplyScalar(.08)).add(J.fwdC.clone().multiplyScalar(-.03))
      : S.clone().add(new THREE.Vector3().subVectors(J['W' + s], J['S' + s]).multiplyScalar(escala));
    if (e.manosPiso) T.y = .012 * H;   /* la muñeca a la altura de media palma: la mano queda apoyada */
    const st = T.clone().sub(S); let d = st.length(); st.normalize(); d = Math.min(d, (a + b2) * .999);
    const fs = J['S' + s], fe = new THREE.Vector3().subVectors(J['E' + s], fs), fw = new THREE.Vector3().subVectors(J['W' + s], fs).normalize();
    const polo = fe.sub(fw.clone().multiplyScalar(fe.dot(fw))); polo.sub(st.clone().multiplyScalar(polo.dot(st)));
    if (polo.lengthSq() < 1e-6) polo.copy(J.fwdC).negate(); polo.normalize();
    const x = (a * a - b2 * b2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    const E = S.clone().add(st.clone().multiplyScalar(x)).add(polo.multiplyScalar(h)), W = S.clone().add(st.clone().multiplyScalar(d));
    const ua = E.clone().sub(S).normalize(), fa = W.clone().sub(E).normalize();
    const eje = bisagra(ua, fa, new THREE.Vector3().crossVectors(ua, J.fwdC));
    orientar(l + 'Arm', [ua, eje]); orientar(l + 'ForeArm', [fa, eje]);
    /* la mano: los dedos hacia donde van en la app y la palma según el ejercicio */
    const dm = new THREE.Vector3().subVectors(J['G' + s], J['W' + s]).normalize();
    /* mano apoyada: los dedos en horizontal (si apuntan al piso, la palma no puede mirar abajo y la mano se dobla) */
    if (e.manosPiso) { dm.y = 0; if (dm.lengthSq() < 1e-6) dm.set(J.fwdC.x, 0, J.fwdC.z); dm.normalize(); }
    orientar(l + 'Hand', [dm, l === 'Left' ? palmaN : palmaN.clone().negate()]);
    cerrarDedos(l, dm, palmaN, e.agarre);   /* también sin agarre: si no, al cambiar de ejercicio los dedos quedan cerrados */
  }
  /* que nada quede debajo del piso */
  rig.updateMatrixWorld(true);
  let bajo = Infinity; for (const k of ['LeftToe_End', 'RightToe_End', 'LeftFoot', 'RightFoot', 'LeftHandMiddle1', 'RightHandMiddle1']) bajo = Math.min(bajo, pos(B[k]).y);
  const suelo = .012 * H;
  rig.position.y += suelo - bajo; rig.updateMatrixWorld(true);
  if (e.barra) {
    barra.visible = true; barra.position.copy(barC).add(new THREE.Vector3(0, suelo - bajo, 0));
    barra.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), barAx);
  } else barra.visible = false;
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
function ponerMundo(b, qMundo) {
  b.parent.getWorldQuaternion(tq2); b.quaternion.copy(tq2.invert().multiply(qMundo)); b.updateMatrixWorld(true);
}

/* ---------- cámara, giro y animación ---------- */
let actual = 'squat', t = 0, play = true, giro = 0, giroVel = 0, arrastre = null, centro = new THREE.Vector3(), radio = 1;
function encuadrar(id) {
  const caja3 = new THREE.Box3(), cuerpo = new THREE.Box3();
  for (const u of [0, .25, .5, .75, 1]) {
    aplicarPose(poseEn(id, u), id);
    for (const k in B) cuerpo.expandByPoint(pos(B[k]));
  }
  cuerpo.expandByScalar(.07 * H); caja3.copy(cuerpo);
  /* la barra entra a lo ancho, pero no agranda el encuadre del cuerpo de más */
  if (barra.visible) { const c = cuerpo.getCenter(new THREE.Vector3()); caja3.expandByPoint(c.clone().setX(c.x - .75)).expandByPoint(c.clone().setX(c.x + .75)); }
  caja3.getCenter(centro); radio = caja3.getSize(new THREE.Vector3()).length() / 2;
  const tam = Math.max(cuerpo.max.x - cuerpo.min.x, cuerpo.max.z - cuerpo.min.z) * 1.25;
  sombra.scale.set(tam, tam * .8, 1); sombra.position.set(centro.x, .003, centro.z);
  aro.scale.setScalar(tam * .5); aro.position.set(centro.x, .002, centro.z);
}
function ponerCamara() {
  const c = EJ[actual].cam || POSES[actual].cam, yaw = THREE.MathUtils.degToRad(c.yaw) + giro, pitch = THREE.MathUtils.degToRad(Math.max(10, c.pitch));
  const d = radio / Math.sin(THREE.MathUtils.degToRad(camara.fov / 2)) * (camara.aspect < 1 ? .97 / Math.min(1, camara.aspect * 1.2) : .82);
  camara.position.set(centro.x + Math.sin(yaw) * Math.cos(pitch) * d, centro.y + Math.sin(pitch) * d, centro.z + Math.cos(yaw) * Math.cos(pitch) * d);
  camara.lookAt(centro);
}
/* el mismo recorrido que la ficha de la app: 2,8 s, ida hasta 0,45, pausa arriba, vuelta desde 0,55 */
const animU = x => x < .45 ? x / .45 : x < .55 ? 1 : 1 - (x - .55) / .45;
const facil = u => u * u * (3 - 2 * u);

function tam() {
  const r = caja.getBoundingClientRect(); render.setSize(r.width, r.height, false);
  camara.aspect = r.width / r.height; camara.updateProjectionMatrix();
}
new ResizeObserver(tam).observe(caja);

let ultimo = 0, raf = 0;
function cuadro(now) {
  raf = 0; if (window.__quieto) return; const dt = ultimo ? Math.min(.05, (now - ultimo) / 1000) : 0; ultimo = now;
  if (play) t = (t + dt) % PERIODO;
  const u = facil(animU(t / PERIODO));
  aplicarPose(poseEn(actual, u), actual);
  uni.uE.value = .12 + .22 * u;
  if (!arrastre) { /* vuelve solo a la vista recomendada, como un resorte suave */
    giroVel += (-giro * 60 - giroVel * 11) * dt; giro += giroVel * dt;
    if (Math.abs(giro) < 1e-4 && Math.abs(giroVel) < 1e-3) { giro = 0; giroVel = 0; }
  }
  ponerCamara(); render.render(escena, camara);
  pedir();
}
function pedir() { if (!raf && !document.hidden) raf = requestAnimationFrame(cuadro); }
document.addEventListener('visibilitychange', () => { ultimo = 0; pedir(); });

/* giro con el dedo: solo de costado, con tope, y al soltar vuelve */
lienzo.addEventListener('pointerdown', e => { arrastre = { x: e.clientX, g: giro }; lienzo.setPointerCapture(e.pointerId); caja.classList.add('girando'); });
lienzo.addEventListener('pointermove', e => {
  if (!arrastre) return; const w = caja.clientWidth || 300;
  const g = arrastre.g - (e.clientX - arrastre.x) / w * Math.PI;
  giro = Math.max(-GIRO_MAX, Math.min(GIRO_MAX, g)); giroVel = 0;
});
const soltar = () => { arrastre = null; caja.classList.remove('girando'); };
lienzo.addEventListener('pointerup', soltar); lienzo.addEventListener('pointercancel', soltar);
lienzo.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { giro = Math.max(-GIRO_MAX, Math.min(GIRO_MAX, giro + (e.key === 'ArrowLeft' ? .35 : -.35))); e.preventDefault(); } });

/* ---------- interfaz ---------- */
function elegir(id) {
  actual = id; t = 0; giro = 0; giroVel = 0;
  document.querySelectorAll('[data-ej]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ej === id ? 'true' : 'false'));
  const e = EJ[id];
  $('#titulo').textContent = e.n;
  $('#prin').textContent = e.p.map(k => NOMBRE[k]).join(', ');
  $('#secu').textContent = e.s.map(k => NOMBRE[k]).join(', ');
  lienzo.setAttribute('aria-label', e.n + ' en 3D. Trabajan sobre todo ' + e.p.map(k => NOMBRE[k]).join(' y ') + '; también ' + e.s.map(k => NOMBRE[k]).join(', ') + '.');
  pintar(id); encuadrar(id); pedir();
}
document.querySelectorAll('[data-ej]').forEach(b => b.addEventListener('click', () => elegir(b.dataset.ej)));
const bPlay = $('#play');
bPlay.addEventListener('click', () => {
  play = !play; bPlay.setAttribute('aria-label', play ? 'Pausa' : 'Reproducir'); bPlay.dataset.on = play ? '1' : '0'; ultimo = 0; pedir();
});

const t0 = performance.now();
cargarModelo().then(() => {
  tam(); elegir(new URLSearchParams(location.search).get('ej') === 'pushup' ? 'pushup' : 'squat');
  caja.classList.add('listo');
  window.__listo = Math.round(performance.now() - t0);
}).catch(err => { console.error(err); $('#estado').textContent = 'No se pudo cargar el muñeco. Recargá la página.'; caja.classList.add('error'); });

/* ---------- solo para revisar (con ?dbg): primer plano de un hueso en un momento y ángulo dados ---------- */
if (new URLSearchParams(location.search).has('dbg')) window.__dbg = {
  foto(id, u, hueso, yaw, pitch, dist) {
    window.__quieto = true; play = false; if (actual !== id) elegir(id);
    aplicarPose(poseEn(id, u), id);
    const c = hueso ? pos(B[hueso]) : centro.clone(), y = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(pitch);
    camara.position.set(c.x + Math.sin(y) * Math.cos(p) * dist, c.y + Math.sin(p) * dist, c.z + Math.cos(y) * Math.cos(p) * dist);
    camara.lookAt(c); render.render(escena, camara);
  },
  reposo() {
    window.__quieto = true; rig.position.set(0, 0, 0);
    for (const k in B) B[k].quaternion.copy(REPOSO_LOCAL[k]);
    rig.updateMatrixWorld(true); const r = {};
    for (const k in B) if (/^Left(Hand|Foot|Toe)/.test(k)) r[k] = pos(B[k]).toArray().map(v => +v.toFixed(3));
    return r;
  },
  med() { const r = {}; for (const k of ['LeftHand', 'LeftHandMiddle1', 'LeftHandMiddle4', 'LeftFoot', 'LeftToeBase', 'LeftToe_End', 'LeftForeArm', 'LeftLeg', 'Head', 'HeadTop_End', 'Neck']) if (B[k]) r[k] = pos(B[k]).toArray().map(v => +v.toFixed(3)); return { H, r }; },
};
