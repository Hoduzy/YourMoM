import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/** Renderer, camera, lights, controls and the static scenery. */
export class Stage {
  constructor(container) {
    this.container = container;
    const isMobile = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: !isMobile || devicePixelRatio < 2, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fd8ff);
    this.scene.fog = new THREE.Fog(0x9fd8ff, 30, 70);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    this.camera.position.set(5, 4.5, 7);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1, 0);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 40;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x7fae6a, 1.4);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(6, 12, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -12;
    sc.right = 12;
    sc.top = 12;
    sc.bottom = -12;
    sc.near = 1;
    sc.far = 40;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  addGround(halfX, halfZ) {
    // chunky low-poly ground slab with a slightly irregular top
    const geo = new THREE.BoxGeometry(halfX * 2, 1, halfZ * 2, 24, 1, 24);
    const pos = geo.attributes.position;
    const colors = [];
    const c1 = new THREE.Color(0x7ccf6a);
    const c2 = new THREE.Color(0x6abd5b);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      tmp.copy(y > 0 ? (Math.random() < 0.5 ? c1 : c2) : new THREE.Color(0x8a6a4a));
      colors.push(tmp.r, tmp.g, tmp.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const ground = new THREE.Mesh(
      geo.toNonIndexed(),
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }),
    );
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;

    // a ring of low-poly trees around the edge, for scale
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, flatShading: true });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f9b4a, flatShading: true });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const rr = Math.min(halfX, halfZ) - 2 - Math.random() * 3;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 6), trunkMat);
      trunk.position.y = 0.6;
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2, 7), leafMat);
      leaves.position.y = 2;
      tree.add(trunk, leaves);
      tree.traverse((o) => o.isMesh && (o.castShadow = true));
      tree.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      tree.scale.setScalar(0.8 + Math.random() * 0.6);
      this.scene.add(tree);
    }
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.controls.update();
    // keep the shadow camera around what we're looking at
    this.sun.position.copy(this.controls.target).add(new THREE.Vector3(6, 12, 5));
    this.sun.target.position.copy(this.controls.target);
    this.renderer.render(this.scene, this.camera);
  }
}
