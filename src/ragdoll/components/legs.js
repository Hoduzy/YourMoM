import { Vector3 } from 'three';

const _f = new Vector3();
const _v = new Vector3();

/**
 * Drive a foot toward a horizontal target, optionally lifting it.
 * `lift` is an up force in multiples of the leg's weight
 * (negative values press the foot down, in multiples of body weight).
 */
export function driveFoot(r, side, target, { spring, damping, lift = 0 }, dt) {
  const calf = r.parts[r.plan.legs[side].calf];
  const foot = r.feet[side];
  r.partVel(calf, _v);
  const m = r.totalMass;
  const legMass = calf.mass + r.parts[r.plan.legs[side].thigh].mass;
  _f.set(
    (target.x - foot.x) * spring * m * 0.1 - _v.x * damping * m * 0.1,
    lift >= 0 ? lift * legMass * 9.81 : lift * m * 9.81,
    (target.z - foot.z) * spring * m * 0.1 - _v.z * damping * m * 0.1,
  );
  r.force(calf, _f, dt);
}

/** Press a foot down onto the ground (multiples of body weight). */
export function pressFoot(r, side, amount, dt) {
  const calf = r.parts[r.plan.legs[side].calf];
  _f.set(0, -amount * r.totalMass * 9.81, 0);
  r.force(calf, _f, dt);
}

/** Target position of a foot under a support point, offset sideways. */
export function footTarget(r, side, center, out) {
  const s = r.plan.legs[side].side;
  return out.copy(center).addScaledVector(r.lateral, s * r.plan.stanceWidth * r.scale * 1.2);
}
