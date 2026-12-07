// Headless physics test: node scripts/sim-test.mjs
import { initPhysics, createWorld, createGround } from '../src/core/physics.js';
import { createHumanoid } from '../src/ragdoll/createHumanoid.js';
import { WalkComponent } from '../src/ragdoll/components/Walk.js';
import { BalanceComponent } from '../src/ragdoll/components/Balance.js';
import { Vector3 } from 'three';

await initPhysics();
const scenario = process.argv[2] || 'stand';

function run(name, setup, seconds, tick) {
  const world = createWorld();
  createGround(world);
  const r = createHumanoid(world, { position: [0, 0.02, 0] });
  setup?.(r);
  const steps = Math.round(seconds * 60);
  let minHead = Infinity;
  for (let i = 0; i < steps; i++) {
    tick?.(r, i / 60);
    r.update(1 / 60);
    world.step();
    if (i > 60) minHead = Math.min(minHead, r.parts.head.body.translation().y);
    if (i % 30 === 0) {
      const h = r.parts.head.body.translation();
      const up = new Vector3(0, 1, 0).applyQuaternion(r.partRot(r.parts.torso));
      console.log(
        `${name} t=${(i / 60).toFixed(1)} head=(${h.x.toFixed(2)},${h.y.toFixed(2)},${h.z.toFixed(2)}) torsoUp=${up.y.toFixed(2)} feetL=${r.feet.L.y.toFixed(2)} feetR=${r.feet.R.y.toFixed(2)} com=(${r.com.x.toFixed(2)},${r.com.z.toFixed(2)}) v=${r.comVel.length().toFixed(2)} steps=${r.getComponent(WalkComponent).stepCount} balSteps=${r.getComponent(BalanceComponent).stepCount}`,
      );
    }
  }
  console.log(`${name}: min head height after 1s = ${minHead.toFixed(2)}`);
  world.free();
}

if (scenario === 'stand' || scenario === 'all') run('stand', null, 6);
if (scenario === 'push' || scenario === 'all')
  run('push', null, 6, (r, t) => {
    if (Math.abs(t - 2) < 1e-6) r.push({ x: Number(process.argv[3] || 80), y: 0, z: 40 });
  });
if (scenario === 'walk' || scenario === 'all')
  run('walk', (r) => r.getComponent(WalkComponent).setTarget(new Vector3(0, 0, 8)), 8);
if (scenario === 'turn' || scenario === 'all')
  run('turn', (r) => r.getComponent(WalkComponent).setTarget(new Vector3(-6, 0, -4)), 8);
