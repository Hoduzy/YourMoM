import { Vector3 } from 'three';
import { tuning } from '../tuning.js';
import { driveFoot, pressFoot, footTarget } from './legs.js';

const _support = new Vector3();
const _mid = new Vector3();
const _err = new Vector3();
const _t = new Vector3();
const _f = new Vector3();

/**
 * Keeps both feet under the center of mass. When the COM drifts too far from
 * the midpoint of the feet, the foot that is farther from where it should be
 * takes a recovery step toward the side the body is leaning to.
 */
export class BalanceComponent {
  constructor(params = tuning.balance) {
    this.params = params;
    this.stepping = null; // { side, t, target }
    this.cooldown = 0;
    this.offset = 0;
    this.stepCount = 0;
    this.supportPoint = new Vector3();
    /** set by WalkComponent while it is doing the stepping */
    this.suppressStepping = false;
  }

  get enabled() {
    return this.params.enabled;
  }

  update(dt) {
    const r = this.ragdoll;
    if (!r.isActive) {
      this.stepping = null;
      return;
    }
    const P = this.params;

    // where the body will be shortly (simple capture-point style prediction)
    _support.copy(r.com).addScaledVector(r.comVel, P.predict);
    _support.y = 0;
    this.supportPoint.copy(_support);
    _mid.copy(r.feet.L).add(r.feet.R).multiplyScalar(0.5);
    _mid.y = 0;
    _err.subVectors(_support, _mid);
    this.offset = _err.length();

    // a gentle hip correction pulling the COM back over the feet
    _f.copy(_err).multiplyScalar(-P.hipCatch * r.totalMass);
    _f.y = 0;
    r.force(r.parts.pelvis, _f, dt);

    if (this.suppressStepping) {
      this.stepping = null;
      return;
    }

    this.cooldown -= dt;
    if (!this.stepping && this.cooldown <= 0 && this.offset > P.stepThreshold * r.scale) {
      // pick the foot that is farther from its ideal spot
      let best = 'L';
      let bestD = -1;
      for (const side of ['L', 'R']) {
        footTarget(r, side, _support, _t);
        const dd = Math.hypot(_t.x - r.feet[side].x, _t.z - r.feet[side].z);
        if (dd > bestD) {
          bestD = dd;
          best = side;
        }
      }
      this.stepping = { side: best, t: 0 };
      this.stepCount++;
    }

    for (const side of ['L', 'R']) {
      if (this.stepping && this.stepping.side === side) continue;
      pressFoot(r, side, P.footDown, dt);
      // planted feet are mostly held by friction; a weak pull keeps stance tidy
      footTarget(r, side, _mid, _t);
      driveFoot(r, side, _t, { spring: P.footSpring * 0.15, damping: P.footDamping * 0.3 }, dt);
    }

    if (this.stepping) {
      const st = this.stepping;
      st.t += dt;
      const s = st.t / P.stepDuration;
      // overshoot: place the foot beyond the predicted COM
      _t.copy(_support).addScaledVector(_err, P.stepOvershoot);
      footTarget(r, st.side, _t, _t);
      const lift = s < 1 ? Math.sin(Math.PI * s) * P.stepLift : -P.footDown;
      driveFoot(r, st.side, _t, { spring: P.footSpring, damping: P.footDamping, lift }, dt);
      if (s >= 1 && (r.footGrounded[st.side] || s > 1.6)) {
        this.stepping = null;
        this.cooldown = 0.04;
      }
    }
  }
}
