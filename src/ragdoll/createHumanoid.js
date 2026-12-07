import { Ragdoll } from './Ragdoll.js';
import { StandingComponent } from './components/Standing.js';
import { BalanceComponent } from './components/Balance.js';
import { WalkComponent } from './components/Walk.js';

/** Build a humanoid ragdoll with the standard set of active components. */
export function createHumanoid(world, opts = {}) {
  const r = new Ragdoll(world, opts);
  r.addComponent(new StandingComponent());
  r.addComponent(new BalanceComponent());
  r.addComponent(new WalkComponent());
  return r;
}
