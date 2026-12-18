function box(THREE, parent, size, material, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function beam(THREE, parent, start, end, radius, material) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const delta = b.clone().sub(a);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, delta.length(), 7),
    material
  );
  mesh.position.copy(a.add(b).multiplyScalar(.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeBodyGeometry(THREE) {
  const stations = [
    { z: -3.15, width: .56, bottom: .28, top: .56 },
    { z: -2.55, width: .87, bottom: .25, top: .79 },
    { z: -1.72, width: .94, bottom: .24, top: .83 },
    { z: -.95, width: .68, bottom: .23, top: .77 },
    { z: -.12, width: .48, bottom: .25, top: .76 },
    { z: .95, width: .40, bottom: .28, top: .65 },
    { z: 2.23, width: .27, bottom: .31, top: .47 },
    { z: 2.88, width: .17, bottom: .32, top: .39 }
  ];
  const vertices = [];
  const ring = (station) => {
    const side = station.width;
    const shoulder = side * .82;
    return [
      [-side * .68, station.bottom, station.z],
      [-side, station.bottom + .12, station.z],
      [-shoulder, station.top - .06, station.z],
      [-side * .45, station.top, station.z],
      [side * .45, station.top, station.z],
      [shoulder, station.top - .06, station.z],
      [side, station.bottom + .12, station.z],
      [side * .68, station.bottom, station.z]
    ];
  };
  const rings = stations.map(ring);
  const indices = [];
  for (const section of rings) vertices.push(...section.flat());
  for (let station = 0; station < rings.length - 1; station += 1) {
    for (let edge = 0; edge < 8; edge += 1) {
      const a = station * 8 + edge;
      const b = station * 8 + (edge + 1) % 8;
      const c = (station + 1) * 8 + edge;
      const d = (station + 1) * 8 + (edge + 1) % 8;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeNumberTexture(THREE, number, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#101820";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 12, canvas.height);
  ctx.font = "900 77px Arial";
  ctx.fillStyle = "#f4f6f7";
  ctx.fillText(String(number).padStart(2, "0"), 30, 82);
  ctx.font = "600 17px monospace";
  ctx.fillStyle = color;
  ctx.fillText("ASAMH GP", 34, 109);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCar(THREE, { color, number, player = false }) {
  const root = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color,
    metalness: .48,
    roughness: .3,
    clearcoat: .8,
    clearcoatRoughness: .22
  });
  const carbon = new THREE.MeshStandardMaterial({ color: "#11161b", metalness: .42, roughness: .48 });
  const dark = new THREE.MeshStandardMaterial({ color: "#080b0f", metalness: .12, roughness: .78 });
  const metal = new THREE.MeshStandardMaterial({ color: "#a9b5bc", metalness: .82, roughness: .28 });
  const accent = new THREE.MeshStandardMaterial({
    color: player ? "#d7ff54" : color,
    emissive: player ? "#576c18" : color,
    emissiveIntensity: .32,
    metalness: .36,
    roughness: .3
  });
  const headlightMaterial = new THREE.MeshBasicMaterial({ color: "#d9faff" });
  const body = new THREE.Mesh(makeBodyGeometry(THREE), paint);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  if (!player) {
    box(THREE, root, [2.26, .15, .55], carbon, [0, .24, -2.93]);
    box(THREE, root, [2.38, .08, .33], accent, [0, .34, -3.12]);
    box(THREE, root, [2.6, .16, .22], carbon, [0, .32, 2.67]);
    box(THREE, root, [2.45, .11, .38], accent, [0, .38, 2.86]);
    for (const side of [-1, 1]) {
      box(THREE, root, [.42, .29, 1.32], paint, [side * .76, .46, -.7]);
      box(THREE, root, [.13, .57, .17], carbon, [side * 1.13, .62, 2.83]);
      beam(THREE, root, [side * .43, .76, -.93], [side * .22, 1.1, -.28], .045, metal);
      beam(THREE, root, [side * .22, 1.1, -.28], [side * .43, .76, .2], .045, metal);
      box(THREE, root, [.14, .075, .04], headlightMaterial, [side * .54, .45, -3.08]);
    }
    beam(THREE, root, [-.43, .76, .2], [.43, .76, .2], .045, metal);
    box(THREE, root, [.16, .58, .15], carbon, [0, .66, -2.72]);
    box(THREE, root, [1.32, .35, 1.55], paint, [0, .45, -1.92]);
    const cockpit = new THREE.Mesh(
      new THREE.CylinderGeometry(.37, .49, .43, 10),
      new THREE.MeshStandardMaterial({ color: "#10191f", metalness: .3, roughness: .42 })
    );
    cockpit.position.set(0, .75, -.27);
    cockpit.scale.set(1, .7, 1.55);
    root.add(cockpit);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(.24, 10, 8),
      new THREE.MeshStandardMaterial({ color: "#c2ccd1", metalness: .24, roughness: .36 })
    );
    helmet.position.set(0, .88, -.34);
    root.add(helmet);

    root.userData.wheels = [];
    for (const z of [-1.85, 1.82]) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Group();
        wheel.position.set(side * 1.08, .48, z);
        const tire = new THREE.Mesh(
          new THREE.CylinderGeometry(.48, .48, .34, 16),
          new THREE.MeshStandardMaterial({ color: "#101316", roughness: .93, metalness: .02 })
        );
        tire.rotation.z = Math.PI / 2;
        wheel.add(tire);
        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(.25, .25, .355, 12),
          new THREE.MeshStandardMaterial({ color: "#737e86", metalness: .83, roughness: .28 })
        );
        rim.rotation.z = Math.PI / 2;
        wheel.add(rim);
        root.userData.wheels.push(wheel);
        root.add(wheel);
      }
    }
    root.userData.player = false;
    root.userData.paint = paint;
    root.userData.accent = accent;
    root.userData.number = number;
    root.scale.setScalar(.98);
    return root;
  }

  box(THREE, root, [1.32, .35, 1.55], paint, [0, .45, -1.92]);
  box(THREE, root, [1.9, .18, 2.0], carbon, [0, .26, -.28]);
  box(THREE, root, [2.26, .15, .55], carbon, [0, .24, -2.93]);
  box(THREE, root, [2.38, .08, .33], accent, [0, .34, -3.12]);
  for (const side of [-1, 1]) {
    box(THREE, root, [.1, .34, .58], accent, [side * 1.17, .36, -2.95]);
    box(THREE, root, [.42, .29, 1.32], paint, [side * .76, .46, -.7]);
    box(THREE, root, [.08, .1, 1.22], carbon, [side * 1.04, .34, -.72]);
  }

  const cockpit = new THREE.Mesh(
    new THREE.CylinderGeometry(.37, .49, .43, 12, 1, false),
    new THREE.MeshStandardMaterial({ color: "#10191f", metalness: .3, roughness: .42 })
  );
  cockpit.position.set(0, .75, -.27);
  cockpit.scale.set(1, .7, 1.55);
  root.add(cockpit);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(.24, 14, 10),
    new THREE.MeshStandardMaterial({ color: player ? "#e8ff8a" : "#c2ccd1", metalness: .24, roughness: .36 })
  );
  helmet.position.set(0, .88, -.34);
  helmet.scale.set(.86, .9, .9);
  root.add(helmet);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(.19, 12, 8, 0, Math.PI * 2, .45, .55),
    new THREE.MeshStandardMaterial({ color: "#0d1822", metalness: .7, roughness: .18 })
  );
  visor.position.set(0, .91, -.17);
  visor.scale.set(.92, .62, .7);
  root.add(visor);

  for (const side of [-1, 1]) {
    beam(THREE, root, [side * .43, .76, -.93], [side * .22, 1.16, -.28], .045, metal);
    beam(THREE, root, [side * .22, 1.16, -.28], [side * .43, .76, .2], .045, metal);
    beam(THREE, root, [side * .43, .76, .2], [-side * .43, .76, .2], .045, metal);
    beam(THREE, root, [side * .78, .45, -1.98], [side * .73, .78, -.55], .036, metal);
    beam(THREE, root, [side * .78, .45, 1.66], [side * .5, .61, .32], .034, metal);
    beam(THREE, root, [side * 1.04, .54, -1.6], [side * 1.12, .53, 1.45], .025, metal);
  }

  for (const z of [-1.85, 1.82]) {
    for (const side of [-1, 1]) {
      const wheel = new THREE.Group();
      wheel.position.set(side * 1.08, .48, z);
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(.48, .48, .34, 22, 1, false),
        new THREE.MeshStandardMaterial({ color: "#101316", roughness: .93, metalness: .02 })
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      tire.receiveShadow = true;
      wheel.add(tire);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(.265, .265, .355, 16, 1, false),
        new THREE.MeshStandardMaterial({ color: "#737e86", metalness: .83, roughness: .28 })
      );
      rim.rotation.z = Math.PI / 2;
      wheel.add(rim);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(.095, .095, .37, 12),
        new THREE.MeshStandardMaterial({ color: player ? "#d7ff54" : "#c5d0d5", metalness: .82, roughness: .22 })
      );
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(.2, .2, .22, 18),
        new THREE.MeshStandardMaterial({ color: "#3d4750", metalness: .68, roughness: .38 })
      );
      disc.rotation.z = Math.PI / 2;
      disc.position.x = side * .04;
      wheel.add(disc);
      root.add(wheel);
      if (!root.userData.wheels) root.userData.wheels = [];
      root.userData.wheels.push(wheel);
    }
  }

  box(THREE, root, [2.6, .16, .22], carbon, [0, .32, 2.67]);
  box(THREE, root, [2.45, .11, .38], accent, [0, .38, 2.86]);
  box(THREE, root, [.13, .57, .17], carbon, [-1.13, .62, 2.83]);
  box(THREE, root, [.13, .57, .17], carbon, [1.13, .62, 2.83]);
  box(THREE, root, [.16, .58, .15], carbon, [0, .66, -2.72]);
  box(THREE, root, [2.05, .13, .18], paint, [0, .94, -2.73]);
  box(THREE, root, [.11, .16, .1], accent, [-.78, .94, -2.73]);
  box(THREE, root, [.11, .16, .1], accent, [.78, .94, -2.73]);

  const numberMap = makeNumberTexture(THREE, number, player ? "#d7ff54" : color);
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(.76, .38),
      new THREE.MeshBasicMaterial({ map: numberMap, side: THREE.DoubleSide })
    );
    decal.position.set(side * .97, .55, -.44);
    decal.rotation.y = side * Math.PI / 2;
    root.add(decal);
  }
  for (const side of [-1, 1]) {
    box(THREE, root, [.14, .075, .04], headlightMaterial, [side * .54, .45, -3.08]);
  }
  if (player && window.innerWidth > 760) {
    for (const side of [-1, 1]) {
      const target = new THREE.Object3D();
      target.position.set(side * .54, .2, -18);
      root.add(target);
      const headlight = new THREE.SpotLight(0xbdeeff, 30, 34, .34, .65, 1.4);
      headlight.position.set(side * .54, .5, -3.08);
      headlight.target = target;
      headlight.castShadow = false;
      root.add(headlight);
    }
  }
  const rearLight = new THREE.Mesh(
    new THREE.BoxGeometry(.24, .12, .08),
    new THREE.MeshBasicMaterial({ color: "#ff3c4e" })
  );
  rearLight.position.set(0, .55, -3.18);
  root.add(rearLight);

  root.userData.player = player;
  root.userData.paint = paint;
  root.userData.accent = accent;
  root.userData.number = number;
  root.scale.setScalar(player ? 1 : .98);
  return root;
}

export function placeCar(car, track, distance, lateral) {
  const point = track.pointAt(distance);
  const tangent = track.tangentAt(distance);
  const normal = track.normalAt(distance);
  car.position.set(
    point.x + normal.x * lateral,
    .08,
    point.z + normal.z * lateral
  );
  car.rotation.y = Math.atan2(-tangent.x, -tangent.z);
}

export function rollWheels(car, distance) {
  for (const wheel of car.userData.wheels ?? []) wheel.rotation.x = distance * .42;
}
