import GUI from 'lil-gui';
import * as THREE from 'three';
import { tuning } from '../ragdoll/tuning.js';
import { StandingComponent } from '../ragdoll/components/Standing.js';
import { BalanceComponent } from '../ragdoll/components/Balance.js';
import { WalkComponent } from '../ragdoll/components/Walk.js';

/** lil-gui panel for live-tuning the controllers, plus debug line drawing. */
export function createDebugUI(app) {
  const gui = new GUI({ title: '디버그 / 힘 조절' });
  if (window.innerWidth < 900 || matchMedia('(pointer: coarse)').matches) gui.close();

  const sim = gui.addFolder('시뮬레이션');
  sim.add(app.settings, 'timeScale', 0.05, 2, 0.05).name('시간 배율');
  sim.add(app.settings, 'paused').name('일시정지');
  sim.add(app.settings, 'debugDraw').name('디버그 표시');
  sim.add(app.settings, 'wander').name('자동 배회').listen();
  sim.add(app.settings, 'follow').name('카메라 따라가기');

  const st = gui.addFolder('서기 (Standing)');
  st.add(tuning.standing, 'enabled').name('켜기');
  st.add(tuning.standing, 'strength', 0, 2, 0.01).name('위로 미는 힘 배율');
  st.add(tuning.standing, 'headShare', 0, 1, 0.01).name('머리 비중');
  st.add(tuning.standing, 'pelvisShare', 0, 1, 0.01).name('골반 비중');
  st.add(tuning.standing, 'verticalDamping', 0, 15, 0.1).name('상하 감쇠');
  st.add(tuning.standing, 'uprightStrength', 0, 400, 1).name('똑바로 서기 토크');
  st.add(tuning.standing, 'uprightDamping', 0, 40, 0.5).name('똑바로 서기 감쇠');
  const curveF = st.addFolder('거리→힘 커브 (x몸무게)');
  tuning.standing.curve.forEach((pt, i) => {
    const proxy = {
      get v() {
        return pt[1];
      },
      set v(val) {
        pt[1] = val;
        tuning.standing.curve = tuning.standing.curve.slice(); // rebuild curve
      },
    };
    curveF.add(proxy, 'v', 0, 3, 0.01).name(`높이 ${Math.round(pt[0] * 100)}%`);
  });
  curveF.close();

  const bal = gui.addFolder('균형 (Balance)');
  bal.add(tuning.balance, 'enabled').name('켜기');
  bal.add(tuning.balance, 'footDown', 0, 1, 0.01).name('발 누르기');
  bal.add(tuning.balance, 'footSpring', 0, 200, 1).name('발 당김');
  bal.add(tuning.balance, 'footDamping', 0, 30, 0.5).name('발 감쇠');
  bal.add(tuning.balance, 'stepThreshold', 0.02, 0.5, 0.01).name('발 디딤 기준(m)');
  bal.add(tuning.balance, 'stepDuration', 0.08, 0.6, 0.01).name('디딤 시간');
  bal.add(tuning.balance, 'stepLift', 0, 5, 0.05).name('발 들기 힘');
  bal.add(tuning.balance, 'stepOvershoot', 0, 2, 0.05).name('디딤 오버슈트');
  bal.add(tuning.balance, 'predict', 0, 0.6, 0.01).name('속도 예측(s)');
  bal.add(tuning.balance, 'hipCatch', 0, 20, 0.1).name('골반 복원');

  const walk = gui.addFolder('걷기 (Walk)');
  walk.add(tuning.walk, 'enabled').name('켜기');
  walk.add(tuning.walk, 'speed', 0, 5, 0.05).name('속도(m/s)');
  walk.add(tuning.walk, 'accel', 0, 10, 0.1).name('가속');
  walk.add(tuning.walk, 'stepDuration', 0.1, 0.8, 0.01).name('한 걸음 시간');
  walk.add(tuning.walk, 'stepLength', 0, 1, 0.01).name('보폭');
  walk.add(tuning.walk, 'hipTorque', 0, 200, 1).name('엉덩이 토크(사인)');
  walk.add(tuning.walk, 'kneeTorque', 0, 120, 1).name('무릎 토크');
  walk.add(tuning.walk, 'stanceTorque', 0, 120, 1).name('지지발 토크');
  walk.add(tuning.walk, 'lift', 0, 5, 0.05).name('발 들기');
  walk.add(tuning.walk, 'turnStrength', 0, 300, 1).name('회전 힘');
  walk.add(tuning.walk, 'armSwing', 0, 60, 1).name('팔 흔들기');
  walk.close();

  const actions = gui.addFolder('동작');
  actions.add(app.actions, 'push').name('살짝 밀기');
  actions.add(app.actions, 'shove').name('세게 밀기');
  actions.add(app.actions, 'addRagdoll').name('인형 추가');
  actions.add(app.actions, 'reset').name('초기화');

  return gui;
}

/** Collects line segments every frame and shows controller internals. */
export class DebugDraw {
  constructor(scene) {
    this.max = 4000;
    this.positions = new Float32Array(this.max * 3);
    this.colors = new Float32Array(this.max * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
    this.lines.renderOrder = 999;
    this.lines.frustumCulled = false;
    scene.add(this.lines);
    this.n = 0;
    this._c = new THREE.Color();
  }

  begin() {
    this.n = 0;
  }

  line(a, b, color) {
    if (this.n + 2 > this.max) return;
    this._c.set(color);
    for (const p of [a, b]) {
      const i = this.n * 3;
      this.positions[i] = p.x;
      this.positions[i + 1] = p.y;
      this.positions[i + 2] = p.z;
      this.colors[i] = this._c.r;
      this.colors[i + 1] = this._c.g;
      this.colors[i + 2] = this._c.b;
      this.n++;
    }
  }

  cross(p, size, color) {
    const s = size;
    this.line({ x: p.x - s, y: p.y, z: p.z }, { x: p.x + s, y: p.y, z: p.z }, color);
    this.line({ x: p.x, y: p.y, z: p.z - s }, { x: p.x, y: p.y, z: p.z + s }, color);
    this.line({ x: p.x, y: p.y - s, z: p.z }, { x: p.x, y: p.y + s, z: p.z }, color);
  }

  ragdoll(r) {
    const standing = r.getComponent(StandingComponent);
    const balance = r.getComponent(BalanceComponent);
    const walk = r.getComponent(WalkComponent);
    const head = r.parts.head.body.translation();
    // head ray: green = supported, grey = no force
    if (standing) {
      const d = Number.isFinite(standing.lastDistance) ? standing.lastDistance : 0;
      const col = standing.lastForce > 0 ? 0x22ff66 : 0x888888;
      this.line(head, { x: head.x, y: head.y - d, z: head.z }, col);
      // force bar next to the head
      const len = standing.lastForce / (r.totalMass * 9.81) * 0.5;
      this.line({ x: head.x + 0.25, y: head.y, z: head.z }, { x: head.x + 0.25, y: head.y + len, z: head.z }, 0x22ff66);
    }
    // centre of mass and its projection on the ground
    const g = { x: r.com.x, y: 0.01, z: r.com.z };
    this.cross(r.com, 0.08, 0xffee00);
    this.line(r.com, g, 0xffee00);
    this.cross(g, 0.1, 0xffee00);
    if (balance) {
      const sp = balance.supportPoint;
      this.cross({ x: sp.x, y: 0.02, z: sp.z }, 0.12, 0xff8800);
      // feet
      for (const side of ['L', 'R']) {
        const f = r.feet[side];
        const stepping = balance.stepping?.side === side || (walk?.walking && walk.swing === side);
        this.cross(f, 0.07, stepping ? 0xff2222 : 0x2288ff);
      }
      this.line(r.feet.L, r.feet.R, 0x2288ff);
    }
    // facing
    const p = r.parts.pelvis.body.translation();
    this.line(p, { x: p.x + r.forward.x * 0.5, y: p.y, z: p.z + r.forward.z * 0.5 }, 0xff00ff);
    if (walk?.target) this.line(r.com, walk.target, 0xffffff);
  }

  end() {
    const geo = this.lines.geometry;
    geo.setDrawRange(0, this.n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  set visible(v) {
    this.lines.visible = v;
  }
}
