import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };

// Collision groups: (membership << 16) | filter
export const GROUP_GROUND = 0x0001;
export const GROUP_BODY = 0x0002;
export const GROUP_PROP = 0x0004;

export const groups = (membership, filter = 0xffff) => (membership << 16) | filter;

/** Ray filter that only hits the ground. */
export const GROUND_ONLY_RAY = groups(0xffff, GROUP_GROUND);

export const FIXED_DT = 1 / 60;

let initPromise = null;
export function initPhysics() {
  if (!initPromise) initPromise = RAPIER.init();
  return initPromise;
}

export function createWorld() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = FIXED_DT;
  world.integrationParameters.numSolverIterations = 8;
  return world;
}

export function createGround(world, { halfX = 30, halfZ = 30 } = {}) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  const collider = world.createCollider(
    RAPIER.ColliderDesc.cuboid(halfX, 0.5, halfZ)
      .setFriction(1.0)
      .setCollisionGroups(groups(GROUP_GROUND)),
    body,
  );
  return { body, collider, halfX, halfZ };
}
