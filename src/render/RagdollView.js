import * as THREE from 'three';

const PALETTE = {
  body: 0x4a90e2,
  skin: 0xffd29d,
  legs: 0x2f5d9c,
};

const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const GRAVITY = new THREE.Vector3(0, -9.81, 0);

function mat(color) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.75, metalness: 0 });
}

const sharedMats = new Map();
function getMat(color) {
  if (!sharedMats.has(color)) sharedMats.set(color, mat(color));
  return sharedMats.get(color);
}

/**
 * Googly eye: a white ball with a pupil that is simulated as a little mass on
 * a weak spring inside the eye. It is driven by the head's acceleration (in
 * head space) so it sloshes around whenever the head moves.
 */
class GooglyEye {
  constructor(radius, gain) {
    this.radius = radius;
    this.gain = gain;
    this.p = new THREE.Vector2(); // normalized pupil offset (|p| <= 1)
    this.v = new THREE.Vector2();
    this.group = new THREE.Group();
    const white = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), getMat(0xffffff));
    white.scale.z = 0.55;
    this.group.add(white);
    this.pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.45, 8, 6), getMat(0x111111));
    this.pupil.scale.z = 0.4;
    this.group.add(this.pupil);
    this.maxOffset = radius * 0.5;
  }

  update(dt, accelLocal) {
    // a = gain * (gravity - headAccel) in eye plane, - spring - damping
    const k = 90;
    const c = 3.5;
    const ax = accelLocal.x * this.gain - k * this.p.x - c * this.v.x;
    const ay = accelLocal.y * this.gain - k * this.p.y - c * this.v.y;
    this.v.x += ax * dt;
    this.v.y += ay * dt;
    this.p.x += this.v.x * dt;
    this.p.y += this.v.y * dt;
    const len = this.p.length();
    if (len > 1) {
      // bounce off the rim of the eye
      this.p.multiplyScalar(1 / len);
      const n = this.p;
      const vn = this.v.dot(n);
      if (vn > 0) this.v.addScaledVector(n, -vn * 1.6);
    }
    this.pupil.position.set(this.p.x * this.maxOffset, this.p.y * this.maxOffset, this.radius * 0.42);
  }
}

/** Low-poly meshes that follow a ragdoll's rigid bodies. */
export class RagdollView {
  constructor(ragdoll, scene, { colors = {} } = {}) {
    this.ragdoll = ragdoll;
    this.scene = scene;
    this.root = new THREE.Group();
    this.meshes = [];
    this.eyes = [];
    this.prevHeadVel = new THREE.Vector3();
    const s = ragdoll.scale;
    const palette = { ...PALETTE, ...colors };

    for (const part of ragdoll.partList) {
      const def = part.def;
      const group = new THREE.Group();
      const m = getMat(palette[def.color] ?? 0xcccccc);
      let geo;
      if (def.shape === 'ball') geo = new THREE.IcosahedronGeometry(def.r * s, 1);
      else geo = new THREE.CapsuleGeometry(def.r * s, def.half * 2 * s, 2, 7);
      const mesh = new THREE.Mesh(geo, m);
      group.add(mesh);
      if (def.foot) {
        const [hx, hy, hz] = def.foot.half;
        const [ox, oy, oz] = def.foot.offset;
        const foot = new THREE.Mesh(new THREE.BoxGeometry(hx * 2 * s, hy * 2 * s, hz * 2 * s), getMat(0x3b2a20));
        foot.position.set(ox * s, oy * s, oz * s);
        group.add(foot);
      }
      if (def.hand) {
        const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(def.hand * s, 0), getMat(palette.skin));
        hand.position.y = -(def.half + def.r) * s;
        group.add(hand);
      }
      if (part.name === 'head') this._buildFace(group, def.r * s);
      group.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.userData.part = part;
        }
      });
      this.root.add(group);
      this.meshes.push({ part, group });
    }
    scene.add(this.root);
    this.sync(0);
  }

  _buildFace(head, r) {
    const er = r * 0.36;
    const gains = [0.9, 1.15]; // slightly different so the eyes disagree
    [-1, 1].forEach((side, i) => {
      const eye = new GooglyEye(er, gains[i]);
      eye.group.position.set(side * r * 0.4, r * 0.22, r * 0.82);
      head.add(eye.group);
      this.eyes.push(eye);
    });
    // tiny mouth
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(r * 0.35, r * 0.06, r * 0.08), getMat(0x7a2b2b));
    mouth.position.set(0, -r * 0.35, r * 0.93);
    head.add(mouth);
  }

  sync(dt) {
    for (const { part, group } of this.meshes) {
      const t = part.body.translation();
      const r = part.body.rotation();
      group.position.set(t.x, t.y, t.z);
      group.quaternion.set(r.x, r.y, r.z, r.w);
    }
    if (dt > 0 && this.ragdoll.parts.head) {
      const head = this.ragdoll.parts.head.body;
      const lv = head.linvel();
      _v.set(lv.x, lv.y, lv.z);
      _a.subVectors(_v, this.prevHeadVel).divideScalar(Math.max(dt, 1 / 240));
      this.prevHeadVel.copy(_v);
      _a.clampLength(0, 300);
      // relative acceleration felt by the pupil (gravity - head accel), head space
      _a.multiplyScalar(-1).add(GRAVITY);
      const hr = head.rotation();
      _qi.set(hr.x, hr.y, hr.z, hr.w).invert();
      _a.applyQuaternion(_qi);
      // a spinning head flings the pupils outward as well
      const av = head.angvel();
      _a.x += av.y * 0.6;
      _a.y += -av.x * 0.6;
      // the eyes never get huge timesteps
      const h = Math.min(dt, 1 / 30);
      const sub = 4;
      for (const eye of this.eyes) for (let i = 0; i < sub; i++) eye.update(h / sub, _a);
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
  }
}
