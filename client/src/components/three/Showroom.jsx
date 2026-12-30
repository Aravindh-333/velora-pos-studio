import { useEffect, useRef } from 'react';
import * as THREE from 'three';

// A turning rail of menswear, drawn entirely in code: no model files to download or license.

const HANGER_Y = 1.45;

function shape(points) {
  const outline = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  return outline;
}

const cloth = (color, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 });
const brass = () => new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.85, roughness: 0.28 });

function extrude(points, depth, material, z = 0) {
  const geometry = new THREE.ExtrudeGeometry(shape(points), {
    depth,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 3,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.z = z - depth / 2;
  return mesh;
}

function button(x, y, z) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), brass());
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

const TORSO = [
  [-0.22, 1.05],
  [-0.7, 0.88],
  [-0.98, -0.2],
  [-0.72, -0.28],
  [-0.56, 0.32],
  [-0.56, -0.9],
  [0.56, -0.9],
  [0.56, 0.32],
  [0.72, -0.28],
  [0.98, -0.2],
  [0.7, 0.88],
  [0.22, 1.05],
  [0, 0.82],
];

function shirt(color) {
  const group = new THREE.Group();
  group.add(extrude(TORSO, 0.14, cloth(color)));
  for (const side of [-1, 1]) {
    group.add(
      extrude(
        [
          [0, 0.82],
          [side * 0.22, 1.08],
          [side * 0.34, 0.78],
        ],
        0.04,
        cloth('#fff6e8'),
        0.14,
      ),
    );
  }
  [0.55, 0.25, -0.05, -0.35, -0.65].forEach((y) => group.add(button(0, y, 0.13)));
  return group;
}

function blazer(color) {
  const group = new THREE.Group();
  group.add(extrude(TORSO, 0.2, cloth(color, 0.85)));
  group.add(
    extrude(
      [
        [-0.2, 1],
        [0.2, 1],
        [0, 0.15],
      ],
      0.03,
      cloth('#fff6e8'),
      0.13,
    ),
  );
  group.add(
    extrude(
      [
        [-0.05, 0.85],
        [0.05, 0.85],
        [0.09, 0.35],
        [0, 0.2],
        [-0.09, 0.35],
      ],
      0.03,
      cloth('#e8a317', 0.35),
      0.16,
    ),
  );
  for (const side of [-1, 1]) {
    group.add(
      extrude(
        [
          [side * 0.22, 1.05],
          [side * 0.36, 0.62],
          [side * 0.26, 0.55],
          [side * 0.3, 0.45],
          [0, 0.1],
        ],
        0.03,
        cloth(color, 0.4),
        0.17,
      ),
    );
    group.add(
      extrude(
        [
          [side * 0.2, -0.38],
          [side * 0.46, -0.38],
          [side * 0.46, -0.45],
          [side * 0.2, -0.45],
        ],
        0.02,
        cloth(color, 0.4),
        0.15,
      ),
    );
  }
  [-0.05, -0.3].forEach((y) => group.add(button(0.06, y, 0.17)));
  return group;
}

function trousers(color) {
  const group = new THREE.Group();
  const legs = [
    [-0.46, 0.85],
    [0.46, 0.85],
    [0.52, -1.15],
    [0.12, -1.15],
    [0, 0.15],
    [-0.12, -1.15],
    [-0.52, -1.15],
  ];
  group.add(extrude(legs, 0.14, cloth(color, 0.8)));
  group.add(
    extrude(
      [
        [-0.47, 0.86],
        [0.47, 0.86],
        [0.47, 0.72],
        [-0.47, 0.72],
      ],
      0.02,
      cloth('#3a2418', 0.4),
      0.11,
    ),
  );
  group.add(button(0, 0.79, 0.14));
  return group;
}

function kurta(color) {
  const group = new THREE.Group();
  const body = [
    [-0.18, 1.05],
    [-0.68, 0.86],
    [-0.94, -0.3],
    [-0.7, -0.36],
    [-0.52, 0.3],
    [-0.66, -1.2],
    [0.66, -1.2],
    [0.52, 0.3],
    [0.7, -0.36],
    [0.94, -0.3],
    [0.68, 0.86],
    [0.18, 1.05],
    [0, 0.96],
  ];
  group.add(extrude(body, 0.14, cloth(color)));
  group.add(
    extrude(
      [
        [-0.07, 0.96],
        [0.07, 0.96],
        [0.07, 0.15],
        [-0.07, 0.15],
      ],
      0.02,
      cloth('#e8a317', 0.4),
      0.11,
    ),
  );
  [0.82, 0.58, 0.34].forEach((y) => group.add(button(0, y, 0.14)));
  return group;
}

function hanger() {
  const group = new THREE.Group();
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 32, Math.PI * 1.4), brass());
  hook.position.y = HANGER_Y;
  hook.rotation.z = -0.3;
  group.add(hook);
  const curve = new THREE.CatmullRomCurve3(
    [
      [-0.66, 0.9, 0],
      [0, 1.22, 0],
      [0.66, 0.9, 0],
    ].map((p) => new THREE.Vector3(...p)),
    false,
    'catmullrom',
    0.1,
  );
  group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.03, 8), brass()));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 8), brass());
  neck.position.y = 1.28;
  group.add(neck);
  return group;
}

const WARDROBE = [
  [blazer, '#7a1f3d'],
  [shirt, '#1f8a5b'],
  [trousers, '#c9a27a'],
  [kurta, '#e0602c'],
  [blazer, '#2b2226'],
  [shirt, '#f0b429'],
  [kurta, '#7b4bb7'],
  [shirt, '#d9485f'],
];

export default function Showroom({ className = '' }) {
  const host = useRef(null);

  useEffect(() => {
    const element = host.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return undefined; // Old device without 3D: the page still works.
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    element.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight('#fff4e6', '#3a1020', 1.7));
    const keyLight = new THREE.DirectionalLight('#ffe0ad', 2.2);
    keyLight.position.set(3, 5, 6);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight('#ff6f91', 25);
    rimLight.position.set(-5, 2, -1);
    scene.add(rimLight);

    const rail = new THREE.Group();
    const radius = 3;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.04, 12, 160), brass());
    ring.rotation.x = Math.PI / 2;
    ring.position.y = HANGER_Y + 0.13;
    rail.add(ring);
    const pieces = WARDROBE.map(([make, color], i) => {
      const angle = (i / WARDROBE.length) * Math.PI * 2;
      const piece = new THREE.Group();
      piece.add(make(color), hanger());
      piece.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      piece.userData.angle = angle;
      rail.add(piece);
      return piece;
    });
    scene.add(rail);

    const floor = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.7, radius + 0.7, 96),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.65;
    scene.add(floor);

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      // Narrow screens need the camera further back to keep the rail in view.
      const distance = Math.max(10.5, 9.5 / Math.min(camera.aspect, 1.4));
      camera.position.set(0, distance * 0.18, distance);
      camera.lookAt(0, -0.1, 0);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    // Drag to spin; it keeps a little momentum.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cruise = still ? 0 : 0.0032;
    let speed = cruise;
    let dragX = null;
    const down = (e) => {
      dragX = e.clientX;
      element.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (dragX === null) return;
      const delta = (e.clientX - dragX) * 0.006;
      rail.rotation.y += delta;
      speed = delta;
      dragX = e.clientX;
    };
    const up = () => {
      dragX = null;
    };
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);

    renderer.setAnimationLoop((ms) => {
      if (dragX === null) {
        rail.rotation.y += speed;
        speed += (cruise - speed) * 0.04;
      }
      const time = still ? 0 : ms / 1000;
      pieces.forEach((piece, i) => {
        // Each garment turns its face towards the shopper and sways a little on its hanger.
        piece.rotation.y = -rail.rotation.y + Math.sin(piece.userData.angle + rail.rotation.y) * 0.55;
        piece.rotation.z = Math.sin(time * 1.4 + i) * 0.025;
      });
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div className={`showroom ${className}`} ref={host} aria-hidden="true" />;
}
