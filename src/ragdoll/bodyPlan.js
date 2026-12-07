/**
 * Humanoid body plan (data only).
 *
 * Coordinates are in meters for scale = 1, relative to the point on the ground
 * between the feet. The character faces +Z, its left side is +X.
 * Every part is created with identity rotation, so joint frames line up with
 * body-local axes:  X = lateral (left), Y = up, Z = forward.
 *
 * Sign conventions for rotations about +X:
 *   negative -> limb swings forward (+Z), positive -> limb swings backward.
 */
export const HUMANOID = {
  parts: {
    pelvis: { shape: 'ball', r: 0.15, pos: [0, 0.98, 0], mass: 10, color: 'body' },
    torso: { shape: 'capsule', r: 0.17, half: 0.03, pos: [0, 1.29, 0], mass: 14, color: 'body' },
    head: { shape: 'ball', r: 0.15, pos: [0, 1.66, 0], mass: 4, color: 'skin' },

    upperArmL: { shape: 'capsule', r: 0.055, half: 0.085, pos: [0.29, 1.29, 0], mass: 2, color: 'body' },
    upperArmR: { shape: 'capsule', r: 0.055, half: 0.085, pos: [-0.29, 1.29, 0], mass: 2, color: 'body' },
    forearmL: { shape: 'capsule', r: 0.05, half: 0.08, pos: [0.29, 1.02, 0], mass: 1.5, color: 'skin', hand: 0.06 },
    forearmR: { shape: 'capsule', r: 0.05, half: 0.08, pos: [-0.29, 1.02, 0], mass: 1.5, color: 'skin', hand: 0.06 },

    thighL: { shape: 'capsule', r: 0.08, half: 0.13, pos: [0.1, 0.71, 0], mass: 6, color: 'legs' },
    thighR: { shape: 'capsule', r: 0.08, half: 0.13, pos: [-0.1, 0.71, 0], mass: 6, color: 'legs' },
    // calf includes the foot: a flat box at the bottom
    calfL: { shape: 'capsule', r: 0.07, half: 0.14, pos: [0.1, 0.29, 0], mass: 4, color: 'legs', foot: { half: [0.07, 0.035, 0.12], offset: [0, -0.245, 0.04] } },
    calfR: { shape: 'capsule', r: 0.07, half: 0.14, pos: [-0.1, 0.29, 0], mass: 4, color: 'legs', foot: { half: [0.07, 0.035, 0.12], offset: [0, -0.245, 0.04] } },
  },

  // Limits in radians. Spherical limits are [min, max] for rotation about the
  // body-local X / Y / Z axes. Revolute joints rotate about `axis`.
  joints: [
    { name: 'spine', a: 'pelvis', b: 'torso', type: 'spherical', at: [0, 1.1, 0], limits: { x: [-0.5, 0.4], y: [-0.5, 0.5], z: [-0.35, 0.35] } },
    { name: 'neck', a: 'torso', b: 'head', type: 'spherical', at: [0, 1.5, 0], limits: { x: [-0.6, 0.5], y: [-0.8, 0.8], z: [-0.4, 0.4] } },

    { name: 'shoulderL', a: 'torso', b: 'upperArmL', type: 'spherical', at: [0.29, 1.43, 0], limits: { x: [-3.0, 0.9], y: [-1.2, 1.2], z: [-0.2, 2.8] } },
    { name: 'shoulderR', a: 'torso', b: 'upperArmR', type: 'spherical', at: [-0.29, 1.43, 0], limits: { x: [-3.0, 0.9], y: [-1.2, 1.2], z: [-2.8, 0.2] } },
    { name: 'elbowL', a: 'upperArmL', b: 'forearmL', type: 'revolute', axis: [1, 0, 0], at: [0.29, 1.15, 0], limits: [-2.5, 0] },
    { name: 'elbowR', a: 'upperArmR', b: 'forearmR', type: 'revolute', axis: [1, 0, 0], at: [-0.29, 1.15, 0], limits: [-2.5, 0] },

    { name: 'hipL', a: 'pelvis', b: 'thighL', type: 'spherical', at: [0.1, 0.92, 0], limits: { x: [-1.8, 0.5], y: [-0.4, 0.4], z: [-0.15, 0.7] } },
    { name: 'hipR', a: 'pelvis', b: 'thighR', type: 'spherical', at: [-0.1, 0.92, 0], limits: { x: [-1.8, 0.5], y: [-0.4, 0.4], z: [-0.7, 0.15] } },
    { name: 'kneeL', a: 'thighL', b: 'calfL', type: 'revolute', axis: [1, 0, 0], at: [0.1, 0.5, 0], limits: [0, 2.4] },
    { name: 'kneeR', a: 'thighR', b: 'calfR', type: 'revolute', axis: [1, 0, 0], at: [-0.1, 0.5, 0], limits: [0, 2.4] },
  ],

  legs: {
    L: { thigh: 'thighL', calf: 'calfL', side: 1 },
    R: { thigh: 'thighR', calf: 'calfR', side: -1 },
  },
  arms: {
    L: { upper: 'upperArmL', lower: 'forearmL', side: 1 },
    R: { upper: 'upperArmR', lower: 'forearmR', side: -1 },
  },
  headHeight: 1.66,
  stanceWidth: 0.1,
};
