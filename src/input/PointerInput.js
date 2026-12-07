import * as THREE from 'three';

const _ndc = new THREE.Vector2();
const _ray = new THREE.Raycaster();
const _plane = new THREE.Plane();
const _p = new THREE.Vector3();
const _f = new THREE.Vector3();
const _q = new THREE.Quaternion();

/**
 * Mouse + touch:
 *  - press on a ragdoll and drag: grab that body part with a spring (fling it!)
 *  - short tap on the ground: `onGroundTap(point)`
 *  - anything else falls through to OrbitControls (rotate / pinch zoom)
 */
export class PointerInput {
  constructor(stage, { getPickables, onGroundTap }) {
    this.stage = stage;
    this.getPickables = getPickables;
    this.onGroundTap = onGroundTap;
    this.grab = null; // { part, local: Vector3, target: Vector3, pointerId }
    this.pointers = new Map();
    this.tap = null;

    const el = stage.renderer.domElement;
    // capture phase so we can disable OrbitControls before it sees the event
    el.parentElement.addEventListener('pointerdown', (e) => this._down(e), { capture: true });
    window.addEventListener('pointermove', (e) => this._move(e));
    window.addEventListener('pointerup', (e) => this._up(e));
    window.addEventListener('pointercancel', (e) => this._up(e, true));
  }

  _setRay(e) {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    _ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    _ray.setFromCamera(_ndc, this.stage.camera);
  }

  _down(e) {
    if (e.target !== this.stage.renderer.domElement) return;
    this.pointers.set(e.pointerId, true);
    if (this.pointers.size > 1) {
      // second finger: this is a pinch, cancel grab / tap
      this._release();
      this.tap = null;
      return;
    }
    this._setRay(e);
    const hits = _ray.intersectObjects(this.getPickables(), false);
    const hit = hits.find((h) => h.object.userData.part);
    if (hit) {
      const part = hit.object.userData.part;
      const t = part.body.translation();
      const r = part.body.rotation();
      _q.set(r.x, r.y, r.z, r.w).invert();
      const local = hit.point.clone().sub(_p.set(t.x, t.y, t.z)).applyQuaternion(_q);
      this.grab = { part, local, target: hit.point.clone(), pointerId: e.pointerId, depthPoint: hit.point.clone() };
      this.stage.controls.enabled = false;
      e.stopPropagation();
      e.preventDefault();
      return;
    }
    this.tap = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  }

  _move(e) {
    if (!this.grab || e.pointerId !== this.grab.pointerId) return;
    this._setRay(e);
    // drag on a camera-facing plane through the original grab point
    const n = this.stage.camera.getWorldDirection(_f).negate();
    _plane.setFromNormalAndCoplanarPoint(n, this.grab.depthPoint);
    if (_ray.ray.intersectPlane(_plane, _p)) {
      _p.y = Math.max(_p.y, 0.05);
      this.grab.target.copy(_p);
    }
  }

  _up(e, cancelled = false) {
    this.pointers.delete(e.pointerId);
    if (this.grab && e.pointerId === this.grab.pointerId) this._release();
    if (this.tap && e.pointerId === this.tap.id && !cancelled) {
      const moved = Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y);
      if (moved < 10 && performance.now() - this.tap.t < 350) {
        this._setRay(e);
        _plane.set(new THREE.Vector3(0, 1, 0), 0);
        if (_ray.ray.intersectPlane(_plane, _p)) this.onGroundTap?.(_p.clone());
      }
    }
    if (this.pointers.size === 0) this.tap = null;
  }

  _release() {
    this.grab = null;
    this.stage.controls.enabled = true;
  }

  /** Called every physics step: spring the grabbed point toward the pointer. */
  applyGrab(dt) {
    const g = this.grab;
    if (!g) return;
    const body = g.part.body;
    const t = body.translation();
    const r = body.rotation();
    _q.set(r.x, r.y, r.z, r.w);
    const world = _p.copy(g.local).applyQuaternion(_q).add(t);
    const v = body.linvel();
    const M = g.part.ragdoll ? g.part.ragdoll.totalMass : body.mass();
    // stiffness/damping use an effective mass capped relative to the grabbed
    // part, otherwise a light hand would get unstable (explicit damping)
    const mEff = Math.min(M, g.part.mass * 4);
    _f.subVectors(g.target, world).multiplyScalar(50 * mEff);
    _f.x -= v.x * 6 * mEff;
    _f.y -= v.y * 6 * mEff;
    _f.z -= v.z * 6 * mEff;
    // partial gravity compensation for the whole body, so you can lift it
    _f.y += M * 9.81 * 0.6;
    const maxF = M * 9.81 * 2.5;
    if (_f.length() > maxF) _f.setLength(maxF);
    body.applyImpulseAtPoint({ x: _f.x * dt, y: _f.y * dt, z: _f.z * dt }, world, true);
  }

  get grabTarget() {
    return this.grab ? this.grab.target : null;
  }
}
