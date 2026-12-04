import * as THREE from 'three';

const ROAD_A = 64;
const ROAD_B = 40;
const ROAD_WIDTH = 18;

function makeOval(a, b, segments = 192, y = 0) {
  const positions = [];
  for (let i = 0; i <= segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    positions.push(Math.cos(angle) * a, y, Math.sin(angle) * b);
  }
  const geometry = new THREE.BufferGeometry();
  // A filled oval uses a center vertex plus a perimeter fan.
  const fanPositions = [0, y, 0, ...positions];
  const fanIndices = [];
  for (let i = 0; i < segments; i += 1) fanIndices.push(0, i + 2, i + 1);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(fanPositions, 3));
  geometry.setIndex(fanIndices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeRoadGeometry() {
  const segments = 256;
  const positions = [];
  const indices = [];
  const outerA = ROAD_A + ROAD_WIDTH / 2;
  const outerB = ROAD_B + ROAD_WIDTH / 2;
  const innerA = ROAD_A - ROAD_WIDTH / 2;
  const innerB = ROAD_B - ROAD_WIDTH / 2;
  for (let i = 0; i <= segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    positions.push(cos * outerA, 0.045, sin * outerB, cos * innerA, 0.045, sin * innerB);
  }
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, c, d, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addCenterMarkers(group) {
  const dashCount = 104;
  for (let i = 0; i < dashCount; i += 2) {
    const start = (i / dashCount) * Math.PI * 2;
    const end = ((i + 0.82) / dashCount) * Math.PI * 2;
    const points = [];
    for (let step = 0; step <= 5; step += 1) {
      const t = start + ((end - start) * step) / 5;
      points.push(new THREE.Vector3(Math.cos(t) * ROAD_A, 0.07, Math.sin(t) * ROAD_B));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const dash = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#e5e0d2', transparent: true, opacity: 0.72 }));
    group.add(dash);
  }
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, ROAD_WIDTH - 0.5), new THREE.MeshStandardMaterial({ color: '#f8f4e9' }));
  line.position.set(0, 0.085, -ROAD_B);
  group.add(line);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, ROAD_WIDTH - 0.5), new THREE.MeshStandardMaterial({ color: '#17212a' }));
  stripe.position.set(0.28, 0.09, -ROAD_B);
  group.add(stripe);
}

function addTrees(group) {
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: '#71543a', roughness: 1 });
  const crownMaterials = ['#235f48', '#2d7452', '#397f58'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  const trunkGeometry = new THREE.CylinderGeometry(0.13, 0.18, 1.05, 6);
  const crownGeometry = new THREE.ConeGeometry(0.78, 1.65, 7);
  for (let i = 0; i < 56; i += 1) {
    const angle = (i / 56) * Math.PI * 2;
    const a = ROAD_A + 17 + (i % 4) * 2;
    const b = ROAD_B + 15 + (i % 5) * 1.6;
    const x = Math.cos(angle) * a;
    const z = Math.sin(angle) * b;
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.set(x, 0.52, z);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);
    const crown = new THREE.Mesh(crownGeometry, crownMaterials[i % crownMaterials.length]);
    crown.position.set(x, 1.83, z);
    crown.castShadow = true;
    group.add(crown);
  }
}

export function createTrack(scene) {
  const ground = new THREE.Mesh(makeOval(ROAD_A * 2.1, ROAD_B * 2.1, 384, -0.12), new THREE.MeshStandardMaterial({ color: '#759b59', roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  const grass = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshStandardMaterial({ color: '#54784a', roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.16;
  grass.receiveShadow = true;
  scene.add(grass);

  const road = new THREE.Mesh(makeRoadGeometry(), new THREE.MeshStandardMaterial({ color: '#3e4549', roughness: 0.94, side: THREE.DoubleSide }));
  road.receiveShadow = true;
  scene.add(road);

  const details = new THREE.Group();
  addCenterMarkers(details);
  addTrees(details);
  scene.add(details);

  return { radiusX: ROAD_A, radiusZ: ROAD_B, halfWidth: ROAD_WIDTH / 2 };
}
