/**
 * Shared, live-tweakable control parameters. The debug UI edits this object
 * directly and every ragdoll reads from it each physics step.
 * Forces are expressed as multiples of the ragdoll's weight (m * g) and
 * torques as multiples of (part mass), so the same numbers work for any size.
 */
export const tuning = {
  standing: {
    enabled: true,
    strength: 1.0, // overall multiplier on the up force
    headShare: 0.15, // fraction of the up force applied to the head
    pelvisShare: 0.25, // fraction applied to the pelvis (rest -> torso)
    // curve input: (head-to-ground distance / natural head height)
    // curve output: up force as a multiple of body weight
    curve: [
      [0.0, 1.5],
      [0.5, 1.35],
      [0.9, 1.15],
      [1.0, 1.0],
      [1.08, 0.4],
      [1.25, 0.0],
    ],
    verticalDamping: 4.0,
    uprightStrength: 150, // torque that keeps torso/pelvis/head upright (rad/s^2 per rad)
    uprightDamping: 20,
  },
  balance: {
    enabled: true,
    footDown: 0.12, // downward force on each foot (x weight)
    footSpring: 60, // horizontal pull of a foot toward its target
    footDamping: 8,
    stepThreshold: 0.13, // COM-to-feet offset that triggers a step (m)
    stepDuration: 0.22,
    stepLift: 2.2, // lift force on the stepping foot (x leg weight)
    stepOvershoot: 0.6, // how far past the COM the foot is placed (x offset)
    predict: 0.25, // seconds of COM velocity to anticipate
    hipCatch: 5.0, // horizontal force on pelvis pulling COM back over the feet
  },
  walk: {
    enabled: true,
    speed: 1.6, // m/s
    accel: 3.0, // horizontal acceleration gain on pelvis/torso
    stepDuration: 0.3,
    stepLength: 0.38,
    hipTorque: 55, // sine-curve thigh torque (x leg mass)
    kneeTorque: 25,
    stanceTorque: 20,
    lift: 1.6, // x leg weight
    turnStrength: 80,
    turnDamping: 15,
    armSwing: 12,
    arriveRadius: 0.6,
  },
  body: {
    linearDamping: 0.1,
    angularDamping: 1.0,
  },
};
