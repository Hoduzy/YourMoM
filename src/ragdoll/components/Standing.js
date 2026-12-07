import { Vector3, Quaternion } from 'three';
import { makeCurve } from '../curve.js';
import { tuning } from '../tuning.js';

const UP = new Vector3(0, 1, 0);
const _p = new Vector3();
const _f = new Vector3();
const _axis = new Vector3();
const _w = new Vector3();
const _q = new Quaternion();

/**
 * Keeps the ragdoll up: measures head-to-ground distance with a ray and pushes
 * head and torso upward with a force taken from a "distance -> force" curve.
 * Also applies an upright torque to torso, pelvis and head.
 */
export class StandingComponent {
  constructor(params = tuning.standing) {
    this.params = params;
    this.curve = makeCurve(params.curve);
    this._curveSrc = params.curve;
    this.lastDistance = 0;
    this.lastForce = 0;
  }

  get enabled() {
    return this.params.enabled;
  }

  update(dt) {
    const r = this.ragdoll;
    if (!r.isActive) {
      this.lastForce = 0;
      return;
    }
    if (this._curveSrc !== this.params.curve) {
      this.curve = makeCurve(this.params.curve);
      this._curveSrc = this.params.curve;
    }
    const P = this.params;
    const weight = r.totalMass * 9.81;
    const head = r.parts.head;
    const torso = r.parts.torso;

    r.partPos(head, _p);
    const dist = r.groundDistance(_p, r.naturalHeadHeight * 2);
    this.lastDistance = dist;
    r.headHeightAboveGround = dist;
    const x = dist / r.naturalHeadHeight;
    let mul = Number.isFinite(dist) ? this.curve(x) : 0;
    let up = weight * mul * P.strength;
    // vertical damping on the whole body (only while supported)
    if (mul > 0) up -= r.totalMass * r.comVel.y * P.verticalDamping;
    up = Math.max(0, up);
    this.lastForce = up;

    r.force(head, _f.set(0, up * P.headShare, 0), dt);
    r.force(r.parts.pelvis, _f.set(0, up * P.pelvisShare, 0), dt);
    r.force(torso, _f.set(0, up * (1 - P.headShare - P.pelvisShare), 0), dt);

    // upright torque (strongest on torso)
    this._upright(torso, P.uprightStrength, dt);
    this._upright(r.parts.pelvis, P.uprightStrength * 0.6, dt);
    this._upright(head, P.uprightStrength * 0.3, dt);
  }

  _upright(part, k, dt) {
    const r = this.ragdoll;
    const P = this.params;
    r.partRot(part, _q);
    _axis.set(0, 1, 0).applyQuaternion(_q).cross(UP); // rotation axis * sin(angle)
    const av = part.body.angvel();
    _w.set(av.x, 0, av.z); // damp only tilting
    // torque = I * (k * error - d * omega): gains are angular accelerations
    _f.copy(_axis).multiplyScalar(k).addScaledVector(_w, -P.uprightDamping).multiplyScalar(part.inertia);
    r.torque(part, _f, dt);
  }
}
