import * as THREE from 'three';

export function createKart({ bodyColor = '#ed4d35', accentColor = '#ffd166', helmetColor = '#e84c3d', driverColor = '#263e55' } = {}) {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.48, metalness: 0.08 });
  const dark = new THREE.MeshStandardMaterial({ color: '#202a31', roughness: 0.82 });
  const driverMaterial = new THREE.MeshStandardMaterial({ color: driverColor, roughness: 0.88 });
  const helmetMaterial = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.4, metalness: 0.05 });
  const visorMaterial = new THREE.MeshStandardMaterial({ color: '#152832', roughness: 0.2, metalness: 0.2 });
  const accent = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.38, metalness: 0.12 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.38, 2.45), red);
  chassis.position.y = 0.63;
  chassis.castShadow = true;
  group.add(chassis);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.2, 0.62), accent);
  nose.position.set(0, 0.76, 1.28);
  nose.castShadow = true;
  group.add(nose);
  const driver = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.38, 4, 8), driverMaterial);
  driver.position.set(0, 1.03, -0.2);
  driver.castShadow = true;
  group.add(driver);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 12), helmetMaterial);
  helmet.position.set(0, 1.6, -0.13);
  helmet.castShadow = true;
  group.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), visorMaterial);
  visor.scale.set(0.95, 0.48, 0.42);
  visor.position.set(0, 1.61, 0.1);
  group.add(visor);

  const wheelGeometry = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 16);
  const wheelPositions = [
    [-0.91, 0.43, 0.82], [0.91, 0.43, 0.82],
    [-0.91, 0.43, -0.82], [0.91, 0.43, -0.82],
  ];
  for (const [x, y, z] of wheelPositions) {
    const wheel = new THREE.Mesh(wheelGeometry, dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, y, z);
    wheel.castShadow = true;
    group.add(wheel);
  }
  const axle = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.12, 0.18), dark);
  axle.position.set(0, 0.48, -0.82);
  group.add(axle);

  group.scale.setScalar(1.1);
  return { group, speed: 0, lateralSpeed: 0, offRoadTime: 0, maxSpeed: 26, reverseSpeed: 8 };
}
