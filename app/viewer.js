import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finishes } from './design.js';

export function createViewer(element) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-label', 'Rotatable motion lamp model');
  element.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 15);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 0.24;
  controls.maxDistance = 1.1;
  controls.maxPolarAngle = Math.PI / 1.92;
  controls.enablePan = false;
  scene.add(new THREE.HemisphereLight(0xfff3de, 0x4e617a, 2.2));
  const key = new THREE.DirectionalLight(0xffedd8, 3.1);
  key.position.set(0.45, 0.7, 0.5);
  const rim = new THREE.DirectionalLight(0x9ab7d4, 2.0);
  rim.position.set(-0.4, 0.2, -0.3);
  const bulb = new THREE.PointLight(0xffaa54, 0, 0.65, 2);
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.173, 0.006, 96), new THREE.MeshStandardMaterial({ color: 0x303a43, roughness: 0.85 }));
  platform.position.y = -0.0031;
  scene.add(platform, key, rim, bulb);
  const loader = new GLTFLoader();
  let model;
  let glowMaterial;
  let lightOn = false;
  let targetHeight = 0.105;

  function resetView() {
    controls.target.set(0, targetHeight, 0);
    camera.position.set(0.30, targetHeight + 0.095, 0.38);
    controls.update();
  }

  function render() { renderer.render(scene, camera); }
  controls.addEventListener('change', render);
  const reflow = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = element;
    if (!height || !width) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  });
  reflow.observe(element);
  resetView();

  function setLight(on) {
    lightOn = on;
    bulb.intensity = on ? 0.9 : 0;
    if (glowMaterial) glowMaterial.emissiveIntensity = on ? 1.8 : 0;
    render();
  }

  function replace(root, design) {
    if (model) {
      scene.remove(model);
      model.traverse((node) => { if (node.isMesh) { node.geometry.dispose(); node.material.dispose(); } });
    }
    glowMaterial = null;
    root.traverse((node) => {
      if (!node.isMesh) return;
      const part = `${node.name} ${node.parent?.name ?? ''}`.toLowerCase();
      const color = part.includes('trim') ? 0x776446 : part.includes('sensor') ? 0x383e40 : finishes[design.finish];
      const oldMaterial = node.material;
      node.material = part.includes('diffuser')
        ? (glowMaterial = new THREE.MeshStandardMaterial({ color: 0xffdec0, emissive: 0xffa446, roughness: 0.7 }))
        : new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 });
      oldMaterial?.dispose();
    });
    model = root;
    scene.add(model);
    const bounds = new THREE.Box3().setFromObject(model);
    const originalTarget = targetHeight;
    targetHeight = (bounds.max.y - bounds.min.y) * 0.49;
    controls.target.y = targetHeight;
    camera.position.y += targetHeight - originalTarget;
    controls.update();
    bulb.position.set(0, bounds.max.y * 0.71, 0.01);
    setLight(lightOn);
  }

  function preview(design) {
    const root = new THREE.Group();
    const diameter = design.shadeMm / 1000;
    const height = design.heightMm / 1000;
    const shadeHeight = Math.min(Math.round(design.shadeMm * 0.35), 68) / 1000;
    const top = height - shadeHeight;
    function add(name, geometry, x, y, z = 0) {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
      mesh.position.set(x, y, z);
      mesh.name = name;
      root.add(mesh);
      return mesh;
    }
    add('Base', new THREE.CylinderGeometry(0.052, 0.055, 0.025, 96), 0, 0.0125);
    add('Trim', new THREE.CylinderGeometry(0.055, 0.055, 0.002, 96), 0, 0.005);
    add('Stem', new THREE.CylinderGeometry(0.0115, 0.0115, top - 0.024, 64), 0, (top + 0.024) / 2);
    add('Shade', new THREE.SphereGeometry(diameter / 2, 96, 40, 0, Math.PI * 2, 0, Math.PI / 2), 0, top).scale.y = shadeHeight / (diameter / 2);
    add('Diffuser', new THREE.CylinderGeometry(diameter / 2 - 0.004, diameter / 2 - 0.004, 0.004, 96), 0, top - 0.001);
    add('Sensor', new THREE.SphereGeometry(0.007, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), 0.03, 0.024, 0.028).scale.y = 0.7;
    replace(root, design);
  }

  function parse(bytes) { return loader.parseAsync(Uint8Array.from(bytes).buffer, ''); }

  return { preview, parse, replace, setLight, resetView };
}
