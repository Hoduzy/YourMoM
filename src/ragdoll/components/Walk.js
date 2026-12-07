import { Vector3 } from 'three';
import { tuning } from '../tuning.js';
import { BalanceComponent } from './Balance.js';
import { driveFoot, pressFoot, footTarget } from './legs.js';

const _dir = new Vector3();
const _f = new Vector3();
const _t = new Vector3();
const _tq = new Vector3();
const _vel = new Vector3();

/**
 * Walks toward a target. Legs are driven by torques that follow a sine curve
 * over each step; a small state machine decides when a step is finished
 * (swing foot back on the ground after the step time) and starts the next one
 * with the other leg. Also turns the body to face the walking direction.
 */
export class WalkComponent {
  constructor(params = tuning.walk) {
    this.params = params;
    this.target = null; // Vector3 or null
    this.direction = null; // Vector3 (unit) or null - alternative to target
    this.speedMul = 1;
    this.swing = 'L';
    this.stepT = 0;
    this.stepCount = 0;
    this.walking = false;
    this.facing = null; // optional Vector3 to face while standing
  }

  get enabled() {
    return this.params.enabled;
  }

  setTarget(v) {
    this.target = v ? v.clone() : null;
    this.direction = null;
  }

  setDirection(v) {
    this.direction = v ? v.clone().setY(0).normalize() : null;
    this.target = null;
  }

  stop() {
    this.target = null;
    this.direction = null;
  }

  update(dt) {
    const r = this.ragdoll;
    const balance = r.getComponent(BalanceComponent);
    const P = this.params;

    // desired direction
    let want = false;
    if (this.target) {
      _dir.subVectors(this.target, r.com).setY(0);
      const d = _dir.length();
      if (d > P.arriveRadius * r.scale) {
        want = true;
        _dir.divideScalar(d);
      } else {
        this.target = null;
      }
    } else if (this.direction) {
      want = true;
      _dir.copy(this.direction);
    }

    this.walking = want && r.isActive;
    if (balance) balance.suppressStepping = this.walking;
    if (!r.isActive) return;

    // --- turning (yaw torque on pelvis + torso) ---
    const faceDir = this.walking ? _dir : this.facing;
    if (faceDir) {
      const cross = r.forward.x * faceDir.z - r.forward.z * faceDir.x; // sin, about -Y
      const dot = r.forward.x * faceDir.x + r.forward.z * faceDir.z;
      const angle = Math.atan2(-cross, dot); // positive -> turn left (+Y)
      for (const name of ['pelvis', 'torso']) {
        const part = r.parts[name];
        const w = part.body.angvel().y;
        _tq.set(0, (angle * P.turnStrength - w * P.turnDamping) * part.inertia, 0);
        r.torque(part, _tq, dt);
      }
    }

    if (!this.walking) {
      this.stepT = 0;
      return;
    }

    // --- propulsion: accelerate the upper body toward the desired velocity ---
    const speed = P.speed * this.speedMul * Math.sqrt(r.scale);
    _vel.copy(r.comVel).setY(0);
    _f.copy(_dir).multiplyScalar(speed).sub(_vel).multiplyScalar(P.accel * r.totalMass);
    const maxF = r.totalMass * 9.81 * 0.5;
    if (_f.length() > maxF) _f.setLength(maxF);
    r.force(r.parts.pelvis, _f.multiplyScalar(0.5), dt);
    r.force(r.parts.torso, _f, dt);

    // --- gait ---
    const T = P.stepDuration / Math.max(0.4, this.speedMul) * Math.sqrt(r.scale);
    this.stepT += dt;
    const s = this.stepT / T;
    const c = s < 1 ? Math.sin(Math.PI * s) : 0; // the sine curve driving this step
    const swing = this.swing;
    const stance = swing === 'L' ? 'R' : 'L';
    const legMass = (side) => r.parts[r.plan.legs[side].thigh].mass + r.parts[r.plan.legs[side].calf].mass;
    const L = r.lateral; // rotations about +lateral: negative swings the leg forward
    const k = r.scale * r.scale;

    // swing leg: hip flexes forward, knee bends, foot lifts and reaches ahead
    const swThigh = r.parts[r.plan.legs[swing].thigh];
    const swCalf = r.parts[r.plan.legs[swing].calf];
    r.jointTorque(r.parts.pelvis, swThigh, _tq.copy(L).multiplyScalar(-P.hipTorque * c * legMass(swing) * k * 0.1), dt);
    r.jointTorque(swThigh, swCalf, _tq.copy(L).multiplyScalar(P.kneeTorque * c * legMass(swing) * k * 0.1 * (s < 0.6 ? 1 : -0.5)), dt);

    _t.copy(r.com).addScaledVector(_dir, P.stepLength * r.scale * (0.6 + 0.4 * this.speedMul)).addScaledVector(_vel, 0.1);
    _t.y = 0;
    footTarget(r, swing, _t, _t);
    const bal = balance ? balance.params : tuning.balance;
    driveFoot(r, swing, _t, { spring: bal.footSpring * 0.8, damping: bal.footDamping, lift: s < 1 ? c * P.lift : -bal.footDown }, dt);

    // stance leg: pushes back and stays planted
    const stThigh = r.parts[r.plan.legs[stance].thigh];
    r.jointTorque(r.parts.pelvis, stThigh, _tq.copy(L).multiplyScalar(P.stanceTorque * c * legMass(stance) * k * 0.1), dt);
    pressFoot(r, stance, bal.footDown, dt);

    // arms swing opposite to legs (pure flavour)
    if (P.armSwing > 0) {
      for (const side of ['L', 'R']) {
        const arm = r.plan.arms[side];
        if (!arm) continue;
        const sign = side === swing ? 1 : -1; // arm on the swing side goes back
        r.jointTorque(r.parts.torso, r.parts[arm.upper], _tq.copy(L).multiplyScalar(sign * P.armSwing * c * r.parts[arm.upper].mass * k * 0.1), dt);
      }
    }

    // step finished? (time is up and the swing foot is down, or timed out)
    if (s >= 1 && (r.footGrounded[swing] || s > 1.5)) {
      this.swing = stance;
      this.stepT = 0;
      this.stepCount++;
    }
  }
}
