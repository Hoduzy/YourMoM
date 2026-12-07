import * as THREE from 'three';
import { initPhysics, createWorld, createGround, FIXED_DT, RAPIER, GROUP_PROP, groups } from './core/physics.js';
import { createHumanoid } from './ragdoll/createHumanoid.js';
import { WalkComponent } from './ragdoll/components/Walk.js';
import { Stage } from './render/Stage.js';
import { RagdollView } from './render/RagdollView.js';
import { PointerInput } from './input/PointerInput.js';
import { createDebugUI, DebugDraw } from './debug/DebugUI.js';
import './style.css';

const SHIRTS = [0x4a90e2, 0xe2574a, 0xf5b83d, 0x9b59d0, 0x3cc48a, 0xff7fbf];

async function main() {
  await initPhysics();
  const container = document.getElementById('app');
  const stage = new Stage(container);
  const world = createWorld();
  const ground = createGround(world, { halfX: 30, halfZ: 30 });
  stage.addGround(ground.halfX, ground.halfZ);

  const app = {
    world,
    stage,
    ragdolls: [], // { ragdoll, view }
    props: [], // { body, mesh }
    settings: { timeScale: 1, paused: false, debugDraw: true, wander: false, follow: true },
    actions: {},
  };

  // ---------- spawning ----------
  function spawnRagdoll(x, z, yaw = 0) {
    const colorIdx = app.ragdolls.length % SHIRTS.length;
    const ragdoll = createHumanoid(world, { position: [x, 0.02, z], yaw });
    const view = new RagdollView(ragdoll, stage.scene, {
      colors: { body: SHIRTS[colorIdx], legs: new THREE.Color(SHIRTS[colorIdx]).multiplyScalar(0.6).getHex() },
    });
    app.ragdolls.push({ ragdoll, view });
    return ragdoll;
  }

  const crateMat = new THREE.MeshStandardMaterial({ color: 0xc8924f, flatShading: true });
  function spawnCrate(x, y, z, size = 0.5) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z));
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2).setDensity(80).setFriction(0.8).setCollisionGroups(groups(GROUP_PROP)),
      body,
    );
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), crateMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    stage.scene.add(mesh);
    app.props.push({ body, mesh });
  }

  function clearAll() {
    for (const { ragdoll, view } of app.ragdolls) {
      view.dispose();
      ragdoll.destroy();
    }
    app.ragdolls = [];
    for (const { body, mesh } of app.props) {
      world.removeRigidBody(body);
      stage.scene.remove(mesh);
    }
    app.props = [];
  }

  function setupScene() {
    clearAll();
    spawnRagdoll(0, 0, 0);
    spawnCrate(2.2, 0.25, 1.5);
    spawnCrate(2.2, 0.75, 1.5, 0.45);
    spawnCrate(-2, 0.3, -1.2, 0.6);
  }

  function randomPush(strength) {
    for (const { ragdoll } of app.ragdolls) {
      const a = Math.random() * Math.PI * 2;
      const m = ragdoll.totalMass * strength;
      ragdoll.push({ x: Math.cos(a) * m, y: strength * ragdoll.totalMass * 0.15, z: Math.sin(a) * m });
    }
  }

  app.actions = {
    push: () => randomPush(1.5),
    shove: () => randomPush(3.5),
    addRagdoll: () => {
      const a = Math.random() * Math.PI * 2;
      spawnRagdoll(Math.cos(a) * 2.5, Math.sin(a) * 2.5, Math.random() * Math.PI * 2);
    },
    reset: () => setupScene(),
  };

  setupScene();

  // ---------- input ----------
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.35, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }),
  );
  marker.visible = false;
  stage.scene.add(marker);

  const input = new PointerInput(stage, {
    getPickables: () => {
      const list = [];
      for (const { view } of app.ragdolls) view.root.traverse((o) => o.isMesh && list.push(o));
      return list;
    },
    onGroundTap: (p) => {
      marker.position.set(p.x, 0.02, p.z);
      marker.visible = true;
      app.settings.wander = false;
      app.ragdolls.forEach(({ ragdoll }, i) => {
        const offset = new THREE.Vector3((i % 3) - 1, 0, Math.floor(i / 3)).multiplyScalar(0.9);
        ragdoll.getComponent(WalkComponent)?.setTarget(p.clone().add(i ? offset : new THREE.Vector3()));
      });
    },
  });

  // HUD buttons
  document.getElementById('btn-push').onclick = app.actions.push;
  document.getElementById('btn-shove').onclick = app.actions.shove;
  document.getElementById('btn-add').onclick = app.actions.addRagdoll;
  document.getElementById('btn-reset').onclick = app.actions.reset;

  createDebugUI(app);
  const debugDraw = new DebugDraw(stage.scene);

  // ---------- loop ----------
  const fpsEl = document.getElementById('fps');
  let last = performance.now();
  let acc = 0;
  let frames = 0;
  let fpsT = 0;
  const wanderTimers = new Map();

  function physicsStep(dt) {
    for (const { ragdoll } of app.ragdolls) {
      if (app.settings.wander) {
        const walk = ragdoll.getComponent(WalkComponent);
        const t = (wanderTimers.get(ragdoll) ?? 0) - dt;
        if (t <= 0 || !walk.target) {
          const a = Math.random() * Math.PI * 2;
          const d = 3 + Math.random() * 6;
          walk.setTarget(new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d));
          wanderTimers.set(ragdoll, 3 + Math.random() * 4);
        } else wanderTimers.set(ragdoll, t);
      }
      ragdoll.update(dt);
    }
    input.applyGrab(dt);
    world.step();
  }

  function frame(now) {
    const realDt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!app.settings.paused) {
      acc += realDt * app.settings.timeScale;
      // fixed physics step; time scale stretches how often we step
      let n = 0;
      while (acc >= FIXED_DT && n < 4) {
        physicsStep(FIXED_DT);
        acc -= FIXED_DT;
        n++;
      }
      if (n === 4) acc = 0;
    }

    const visDt = app.settings.paused ? 0 : realDt * app.settings.timeScale;
    for (const { view } of app.ragdolls) view.sync(visDt);
    for (const { body, mesh } of app.props) {
      const t = body.translation();
      const r = body.rotation();
      mesh.position.set(t.x, t.y, t.z);
      mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    if (marker.visible) marker.rotation.y += realDt * 2;

    // camera follows the average position of the ragdolls (keeps its offset)
    if (app.settings.follow && app.ragdolls.length && !input.grab) {
      const c = new THREE.Vector3();
      for (const { ragdoll } of app.ragdolls) c.add(ragdoll.com);
      c.divideScalar(app.ragdolls.length);
      c.y = 1;
      const delta = c.sub(stage.controls.target).multiplyScalar(1 - Math.exp(-realDt * 2));
      stage.controls.target.add(delta);
      stage.camera.position.add(delta);
    }

    debugDraw.visible = app.settings.debugDraw;
    debugDraw.begin();
    if (app.settings.debugDraw) {
      for (const { ragdoll } of app.ragdolls) debugDraw.ragdoll(ragdoll);
      if (input.grabTarget) debugDraw.cross(input.grabTarget, 0.15, 0xff3333);
    }
    if (input.grab) {
      const g = input.grab;
      const t = g.part.body.translation();
      debugDraw.line(t, g.target, 0xff3333);
    }
    debugDraw.end();

    stage.render();

    frames++;
    fpsT += realDt;
    if (fpsT >= 0.5) {
      fpsEl.textContent = `${Math.round(frames / fpsT)} fps`;
      frames = 0;
      fpsT = 0;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__app = app; // handy for poking around in the console
}

main().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<pre style="color:red;padding:1em">${err.stack || err}</pre>`);
});
