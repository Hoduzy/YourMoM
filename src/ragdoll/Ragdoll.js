import { Vector3, Quaternion } from 'three';
import { RAPIER, GROUP_BODY, groups, GROUND_ONLY_RAY } from '../core/physics.js';
import { HUMANOID } from './bodyPlan.js';
import { tuning } from './tuning.js';

const UP = new Vector3(0, 1, 0);
const _v = new Vector3();
const _q = new Quaternion();
const _ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

let nextId = 1;

/**
 * A physics ragdoll built from a body plan, driven by pluggable components.
 * Components get `update(dt)` every physics step and read the cached state
 * (com, velocity, facing, feet) that the ragdoll computes first.
 */
export class Ragdoll {
  constructor(world, { plan = HUMANOID, position = [0, 0, 0], yaw = 0, scale = 1, team = 0, colors } = {}) {
    this.id = nextId++;
    this.world = world;
    this.plan = plan;
    this.scale = scale;
    this.team = team;
    this.colors = colors;
    this.parts = {};
    this.partList = [];
    this.joints = [];
    this.components = [];
    this.alive = true;
    /** while > 0 the active controllers are off (knocked down) */
    this.knockedTimer = 0;

    // cached state, refreshed every step
    this.totalMass = 0;
    this.com = new Vector3();
    this.comVel = new Vector3();
    this.forward = new Vector3(0, 0, 1);
    this.lateral = new Vector3(1, 0, 0); // character's left
    this.feet = { L: new Vector3(), R: new Vector3() };
    this.footGrounded = { L: false, R: false };
    this.headHeightAboveGround = 0;
    this.naturalHeadHeight = plan.headHeight * scale;

    this._build(position, yaw);
  }

  _build(position, yaw) {
    const s = this.scale;
    const rot = new Quaternion().setFromAxisAngle(UP, yaw);
    const origin = new Vector3(...position);
    const colGroups = groups(GROUP_BODY);
    const { linearDamping, angularDamping } = tuning.body;

    for (const [name, def] of Object.entries(this.plan.parts)) {
      const p = new Vector3(...def.pos).multiplyScalar(s).applyQuaternion(rot).add(origin);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x, p.y, p.z)
          .setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w })
          .setLinearDamping(linearDamping)
          .setAngularDamping(angularDamping)
          .setCanSleep(false),
      );
      const mass = def.mass * s * s * s;
      let desc =
        def.shape === 'ball'
          ? RAPIER.ColliderDesc.ball(def.r * s)
          : RAPIER.ColliderDesc.capsule(def.half * s, def.r * s);
      const colliders = [];
      let colMass = def.foot || def.hand ? mass * 0.75 : mass;
      colliders.push(
        this.world.createCollider(desc.setMass(colMass).setFriction(0.6).setCollisionGroups(colGroups), body),
      );
      if (def.foot) {
        const [hx, hy, hz] = def.foot.half;
        const [ox, oy, oz] = def.foot.offset;
        colliders.push(
          this.world.createCollider(
            RAPIER.ColliderDesc.cuboid(hx * s, hy * s, hz * s)
              .setTranslation(ox * s, oy * s, oz * s)
              .setMass(mass * 0.25)
              .setFriction(1.2)
              .setCollisionGroups(colGroups),
            body,
          ),
        );
      }
      if (def.hand) {
        const handY = -(def.half + def.r) * s;
        colliders.push(
          this.world.createCollider(
            RAPIER.ColliderDesc.ball(def.hand * s)
              .setTranslation(0, handY, 0)
              .setMass(mass * 0.25)
              .setFriction(0.8)
              .setCollisionGroups(colGroups),
            body,
          ),
        );
      }
      for (const c of colliders) c.ragdoll = this;
      const part = { name, def, body, colliders, mass, ragdoll: this };
      body.userData = part;
      this.parts[name] = part;
      this.partList.push(part);
      this.totalMass += mass;
    }

    for (const j of this.plan.joints) {
      const a = this.parts[j.a];
      const b = this.parts[j.b];
      const at = new Vector3(...j.at).multiplyScalar(s);
      const pa = new Vector3(...a.def.pos).multiplyScalar(s);
      const pb = new Vector3(...b.def.pos).multiplyScalar(s);
      // bodies are rotated as a whole by `rot`, so local anchors are just offsets
      const anchor1 = at.clone().sub(pa);
      const anchor2 = at.clone().sub(pb);
      let data;
      if (j.type === 'revolute') {
        data = RAPIER.JointData.revolute(anchor1, anchor2, { x: j.axis[0], y: j.axis[1], z: j.axis[2] });
      } else {
        data = RAPIER.JointData.spherical(anchor1, anchor2);
      }
      const joint = this.world.createImpulseJoint(data, a.body, b.body, true);
      joint.setContactsEnabled(false);
      if (j.type === 'revolute' && j.limits) joint.setLimits(j.limits[0], j.limits[1]);
      if (j.type === 'spherical' && j.limits) {
        // The JS wrapper doesn't expose per-axis limits for spherical joints,
        // but the raw set does.
        const raw = joint.rawSet;
        if (j.limits.x) raw.jointSetLimits(joint.handle, RAPIER.JointAxis.AngX, j.limits.x[0], j.limits.x[1]);
        if (j.limits.y) raw.jointSetLimits(joint.handle, RAPIER.JointAxis.AngY, j.limits.y[0], j.limits.y[1]);
        if (j.limits.z) raw.jointSetLimits(joint.handle, RAPIER.JointAxis.AngZ, j.limits.z[0], j.limits.z[1]);
      }
      this.joints.push({ def: j, joint });
    }
  }

  addComponent(component) {
    component.ragdoll = this;
    this.components.push(component);
    component.init?.();
    return component;
  }

  getComponent(Type) {
    return this.components.find((c) => c instanceof Type);
  }

  /** True when standing/balance/walk forces should be applied. */
  get isActive() {
    return this.alive && this.knockedTimer <= 0;
  }

  // ---------- helpers used by components ----------

  /** Apply a force (N) for this step as an impulse. */
  force(part, f, dt) {
    part.body.applyImpulse({ x: f.x * dt, y: f.y * dt, z: f.z * dt }, true);
  }

  forceAt(part, f, point, dt) {
    part.body.applyImpulseAtPoint({ x: f.x * dt, y: f.y * dt, z: f.z * dt }, point, true);
  }

  torque(part, t, dt) {
    part.body.applyTorqueImpulse({ x: t.x * dt, y: t.y * dt, z: t.z * dt }, true);
  }

  /** Equal and opposite torque on two parts (like a muscle across a joint). */
  jointTorque(partA, partB, t, dt) {
    partB.body.applyTorqueImpulse({ x: t.x * dt, y: t.y * dt, z: t.z * dt }, true);
    partA.body.applyTorqueImpulse({ x: -t.x * dt, y: -t.y * dt, z: -t.z * dt }, true);
  }

  partPos(part, out = new Vector3()) {
    const t = part.body.translation();
    return out.set(t.x, t.y, t.z);
  }

  partVel(part, out = new Vector3()) {
    const v = part.body.linvel();
    return out.set(v.x, v.y, v.z);
  }

  partRot(part, out = new Quaternion()) {
    const r = part.body.rotation();
    return out.set(r.x, r.y, r.z, r.w);
  }

  /** World position of the sole of a foot (bottom of the calf's foot box). */
  footPos(side, out) {
    const leg = this.plan.legs[side];
    const part = this.parts[leg.calf];
    const foot = part.def.foot;
    this.partRot(part, _q);
    _v.set(foot.offset[0], foot.offset[1] - foot.half[1], foot.offset[2]).multiplyScalar(this.scale).applyQuaternion(_q);
    return this.partPos(part, out).add(_v);
  }

  /** Distance from `origin` straight down to the ground (Infinity if none). */
  groundDistance(origin, maxDist = 10) {
    _ray.origin.x = origin.x;
    _ray.origin.y = origin.y;
    _ray.origin.z = origin.z;
    const hit = this.world.castRay(_ray, maxDist, true, undefined, GROUND_ONLY_RAY);
    return hit ? hit.timeOfImpact : Infinity;
  }

  // ---------- per step ----------

  _updateState() {
    if (!this._inertiaReady) {
      // average principal inertia, used to scale control torques so that
      // gains mean "angular acceleration" and stay stable at any body size
      this._inertiaReady = true;
      for (const part of this.partList) {
        const I = part.body.principalInertia();
        part.inertia = (I.x + I.y + I.z) / 3;
        if (!(part.inertia > 0)) {
          this._inertiaReady = false;
          part.inertia = 0.4 * part.mass * (part.def.r * this.scale) ** 2;
        }
      }
    }
    this.com.set(0, 0, 0);
    this.comVel.set(0, 0, 0);
    for (const part of this.partList) {
      const t = part.body.translation();
      const v = part.body.linvel();
      this.com.x += t.x * part.mass;
      this.com.y += t.y * part.mass;
      this.com.z += t.z * part.mass;
      this.comVel.x += v.x * part.mass;
      this.comVel.y += v.y * part.mass;
      this.comVel.z += v.z * part.mass;
    }
    this.com.divideScalar(this.totalMass);
    this.comVel.divideScalar(this.totalMass);

    // facing from the pelvis (forward = local +Z), flattened
    this.partRot(this.parts.pelvis, _q);
    this.forward.set(0, 0, 1).applyQuaternion(_q);
    this.forward.y = 0;
    if (this.forward.lengthSq() < 1e-4) this.forward.set(0, 0, 1);
    this.forward.normalize();
    this.lateral.crossVectors(UP, this.forward).normalize();

    for (const side of ['L', 'R']) {
      this.footPos(side, this.feet[side]);
      this.footGrounded[side] = this.groundDistance(this.feet[side], 1) < 0.05 * this.scale + 0.02;
    }
  }

  update(dt) {
    if (this.knockedTimer > 0) this.knockedTimer -= dt;
    this._updateState();
    for (const c of this.components) {
      if (c.enabled !== false) c.update(dt);
    }
  }

  /** Push the whole body (impulse in N*s spread by mass). */
  push(impulse, partName = 'torso') {
    const part = this.parts[partName];
    part.body.applyImpulse({ x: impulse.x, y: impulse.y, z: impulse.z }, true);
  }

  destroy() {
    for (const part of this.partList) this.world.removeRigidBody(part.body);
    this.partList = [];
    this.parts = {};
    this.components = [];
  }
}
