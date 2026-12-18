const TRACK_POINTS = [
  [-176, -94], [-137, -144], [-48, -166], [62, -159], [145, -130],
  [181, -77], [162, -30], [102, -15], [143, 22], [177, 80],
  [147, 132], [65, 147], [18, 115], [-18, 169], [-106, 164],
  [-171, 126], [-188, 63], [-146, 22], [-198, -12], [-193, -62]
];

const HALF_WIDTH = 10;
const SAMPLE_COUNT = 900;
const DRS_ZONES = [[0.08, 0.19], [0.54, 0.65]];

function makeRibbon(THREE, curve, length, offset, width, y, colorForSegment) {
  const positions = [];
  const colors = [];
  const indices = [];
  const count = SAMPLE_COUNT;
  for (let i = 0; i <= count; i += 1) {
    const distance = (i / count) * length;
    const point = curve.getPointAt(i / count);
    const tangent = curve.getTangentAt(i / count).normalize();
    const normalX = -tangent.z;
    const normalZ = tangent.x;
    const centerX = point.x + normalX * offset;
    const centerZ = point.z + normalZ * offset;
    positions.push(
      centerX - normalX * width / 2, y, centerZ - normalZ * width / 2,
      centerX + normalX * width / 2, y, centerZ + normalZ * width / 2
    );
    if (colorForSegment) {
      const color = new THREE.Color(colorForSegment(i, distance));
      colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }
    if (i < count) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  if (colors.length) geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addRibbon(THREE, scene, curve, length, options) {
  const geometry = makeRibbon(
    THREE, curve, length, options.offset, options.width, options.y ?? 0.02, options.colorForSegment
  );
  const material = options.material ?? new THREE.MeshStandardMaterial({
    color: options.color ?? "#30343a",
    emissive: options.emissive ?? "#000000",
    emissiveIntensity: options.emissiveIntensity ?? 0,
    roughness: options.roughness ?? 0.82,
    metalness: options.metalness ?? 0.12,
    vertexColors: Boolean(options.colorForSegment)
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = options.receiveShadow ?? true;
  mesh.castShadow = options.castShadow ?? false;
  scene.add(mesh);
  return mesh;
}

function addBox(THREE, parent, x, y, z, width, height, depth, material, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  if (options.rotation) mesh.rotation.y = options.rotation;
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  parent.add(mesh);
  return mesh;
}

function addInstances(THREE, scene, geometry, material, transforms, options = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  const matrix = new THREE.Matrix4();
  for (let index = 0; index < transforms.length; index += 1) {
    const [position, rotation, scale] = transforms[index];
    matrix.compose(position, new THREE.Quaternion().setFromEuler(rotation), scale);
    mesh.setMatrixAt(index, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? false;
  scene.add(mesh);
  return mesh;
}

function makeWindowTexture(THREE, seed, tint) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#101923";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let state = seed >>> 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let row = 0; row < 17; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      const lit = random() > 0.28;
      ctx.fillStyle = lit ? (random() > 0.78 ? tint : "#8faab6") : "#24303a";
      ctx.fillRect(7 + col * 17, 7 + row * 14, 8, 7);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addBillboard(THREE, scene, point, tangent, title, subtitle, color) {
  const group = new THREE.Group();
  const angle = Math.atan2(tangent.x, tangent.z);
  group.position.set(point.x, 7, point.z);
  group.rotation.y = angle;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 4.5),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(THREE, title, subtitle, color), side: THREE.DoubleSide })
  );
  board.position.y = 5;
  group.add(board);
  const postMaterial = new THREE.MeshStandardMaterial({ color: "#28323b", metalness: .65, roughness: .5 });
  for (const x of [-5.4, 5.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.13, .17, 6, 8), postMaterial);
    post.position.set(x, 1.4, 0);
    group.add(post);
  }
  scene.add(group);
}

function makeSignTexture(THREE, title, subtitle, accent) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#09121b";
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 9, 160);
  ctx.font = "700 39px Arial";
  ctx.fillStyle = "#f3f6f7";
  ctx.fillText(title, 30, 72);
  ctx.font = "500 18px monospace";
  ctx.fillStyle = accent;
  ctx.fillText(subtitle, 32, 113);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addGrandstand(THREE, scene, point, tangent, side, seatMaterial) {
  const angle = Math.atan2(tangent.x, tangent.z);
  const group = new THREE.Group();
  group.position.set(point.x, 0, point.z);
  group.rotation.y = angle;
  const outward = side * 1;
  const structure = new THREE.MeshStandardMaterial({ color: "#27323c", roughness: .72, metalness: .28 });
  const roof = new THREE.MeshStandardMaterial({ color: "#111b24", roughness: .6, metalness: .32 });
  addBox(THREE, group, outward * 16, 1.2, 0, 34, 2.4, 12, structure);
  for (let row = 0; row < 5; row += 1) {
    addBox(THREE, group, outward * (7.5 + row * 1.85), 2 + row * .68, 0, 2.1, 1.1, 11, seatMaterial, { castShadow: false });
  }
  addBox(THREE, group, outward * 12.5, 6.8, 0, 4, .45, 14, roof);
  for (const x of [-5.5, 5.5]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, 7, 8), structure);
    beam.position.set(outward * 12.4, 3.2, x);
    group.add(beam);
  }
  scene.add(group);
}

function addCity(THREE, scene, curve, length) {
  const palette = ["#23313d", "#293640", "#202d37", "#2c3942", "#27323b"];
  const buildingMaterials = palette.map((color, index) => new THREE.MeshStandardMaterial({
    color,
    map: makeWindowTexture(THREE, 91 + index * 37, index % 2 ? "#f8b969" : "#71d9e8"),
    emissive: "#8094a6",
    emissiveMap: makeWindowTexture(THREE, 209 + index * 11, index % 2 ? "#e5aa5e" : "#66b9c9"),
    emissiveIntensity: .5,
    roughness: .88,
    metalness: .08
  }));
  const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
  const buildingInstances = buildingMaterials.map(() => []);
  const baseInstances = [];
  const baseMaterial = new THREE.MeshStandardMaterial({ color: "#111820", roughness: .95 });
  const random = (seed) => {
    let value = seed >>> 0;
    return () => {
      value = (value * 1103515245 + 12345) >>> 0;
      return value / 4294967296;
    };
  };
  const rng = random(804217);
  const buildingRows = window.innerWidth < 760 ? 22 : 36;
  for (let i = 0; i < buildingRows; i += 1) {
    const t = (i + .16 + rng() * .52) / buildingRows;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const nx = -tangent.z;
    const nz = tangent.x;
    for (const side of [-1, 1]) {
      const distance = 33 + rng() * 37;
      const x = point.x + nx * distance;
      const z = point.z + nz * distance;
      const width = 8 + rng() * 14;
      const depth = 9 + rng() * 14;
      const height = 11 + rng() * 44;
      const rotation = (rng() - .5) * .28 + Math.atan2(tangent.x, tangent.z);
      const materialIndex = Math.floor(rng() * buildingMaterials.length);
      buildingInstances[materialIndex].push([
        new THREE.Vector3(x, height / 2 - .15, z),
        new THREE.Euler(0, rotation, 0),
        new THREE.Vector3(width, height, depth)
      ]);
      baseInstances.push([
        new THREE.Vector3(x, -.28, z),
        new THREE.Euler(),
        new THREE.Vector3(width + 2, .5, depth + 2)
      ]);
    }
  }
  buildingInstances.forEach((transforms, index) => {
    if (transforms.length) addInstances(THREE, scene, buildingGeometry, buildingMaterials[index], transforms, { castShadow: true, receiveShadow: true });
  });
  addInstances(THREE, scene, buildingGeometry, baseMaterial, baseInstances);
  const seatMaterial = new THREE.MeshStandardMaterial({
    color: "#d8dfe4",
    emissive: "#2b373e",
    emissiveIntensity: .3,
    roughness: .75
  });
  for (const t of [.29, .72]) {
    addGrandstand(THREE, scene, curve.getPointAt(t), curve.getTangentAt(t).normalize(), t < .5 ? 1 : -1, seatMaterial);
  }
  for (const t of [.12, .43, .61, .87]) {
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const side = t % .2 > .1 ? 1 : -1;
    const p = point.clone().add(new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(side * 18));
    addBillboard(THREE, scene, p, tangent, "ASAMH RACING", "NIGHT CITY / GRAND PRIX", t % .3 > .15 ? "#d7ff54" : "#65dbed");
  }
}

function addStreetLighting(THREE, scene, curve, length) {
  const poleMaterial = new THREE.MeshStandardMaterial({ color: "#313b45", metalness: .72, roughness: .4 });
  const lampMaterial = new THREE.MeshBasicMaterial({ color: "#d9f9ff" });
  const glowMaterial = new THREE.MeshBasicMaterial({ color: "#5fdff7", transparent: true, opacity: .46 });
  const poleGeometry = new THREE.CylinderGeometry(.12, .22, 8.5, 7);
  const armGeometry = new THREE.BoxGeometry(2.4, .14, .14);
  const lampGeometry = new THREE.BoxGeometry(1.05, .18, .48);
  const haloGeometry = new THREE.CircleGeometry(1.15, 16);
  const poleInstances = [];
  const armInstances = [];
  const lampInstances = [];
  const haloInstances = [];
  const count = window.innerWidth < 760 ? 30 : 48;
  for (let i = 0; i < count; i += 1) {
    const t = i / count;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const side = i % 2 === 0 ? 1 : -1;
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
    const position = point.clone().addScaledVector(normal, side * 14);
    const polePosition = new THREE.Vector3(position.x, 4.25, position.z);
    const armPosition = new THREE.Vector3(position.x - normal.x * side * 1.1, 8.3, position.z - normal.z * side * 1.1);
    const armRotation = Math.atan2(tangent.x, tangent.z);
    poleInstances.push([polePosition, new THREE.Euler(), new THREE.Vector3(1, 1, 1)]);
    armInstances.push([armPosition, new THREE.Euler(0, armRotation, 0), new THREE.Vector3(1, 1, 1)]);
    lampInstances.push([new THREE.Vector3(armPosition.x, 8.2, armPosition.z), new THREE.Euler(0, armRotation, 0), new THREE.Vector3(1, 1, 1)]);
    haloInstances.push([new THREE.Vector3(armPosition.x, .06, armPosition.z), new THREE.Euler(-Math.PI / 2, 0, 0), new THREE.Vector3(1, 1, 1)]);
  }
  addInstances(THREE, scene, poleGeometry, poleMaterial, poleInstances, { castShadow: true });
  addInstances(THREE, scene, armGeometry, poleMaterial, armInstances);
  addInstances(THREE, scene, lampGeometry, lampMaterial, lampInstances);
  addInstances(THREE, scene, haloGeometry, glowMaterial, haloInstances);
  const lightSpots = window.innerWidth < 760
    ? [.08, .31, .56, .82]
    : [.04, .16, .27, .39, .51, .63, .76, .89];
  for (const t of lightSpots) {
    const point = curve.getPointAt(t);
    const light = new THREE.PointLight(t < .5 ? 0x54d8f2 : 0xffcb71, 20, 72, 1.8);
    light.position.set(point.x, 13, point.z);
    scene.add(light);
  }
}

function makeBarrier(THREE, scene, curve, length, offset, color, y) {
  const barrier = new THREE.Mesh(
    makeRibbon(THREE, curve, length, offset, .34, y, null),
    new THREE.MeshStandardMaterial({ color, roughness: .48, metalness: .48 })
  );
  barrier.castShadow = true;
  barrier.receiveShadow = true;
  scene.add(barrier);
  const rail = new THREE.Mesh(
    makeRibbon(THREE, curve, length, offset, .18, y + .95, null),
    new THREE.MeshStandardMaterial({ color: "#aebac3", roughness: .35, metalness: .76 })
  );
  scene.add(rail);
}

export function createTrack(THREE, scene) {
  const points = TRACK_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(points, true, "catmullrom", .14);
  const length = curve.getLength();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1200, 1000),
    new THREE.MeshStandardMaterial({ color: "#11171d", roughness: 1, metalness: .02 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.72;
  ground.receiveShadow = true;
  scene.add(ground);

  addRibbon(THREE, scene, curve, length, {
    offset: 0, width: HALF_WIDTH * 2, y: -.08, color: "#3b4146",
    emissive: "#0d1317", emissiveIntensity: .55, roughness: .82, metalness: .1
  });
  addRibbon(THREE, scene, curve, length, {
    offset: 0, width: .15, y: -.055, color: "#747b7c", roughness: .9
  });
  for (const side of [-1, 1]) {
    addRibbon(THREE, scene, curve, length, {
      offset: side * 8.7, width: 1.4, y: -.025,
      colorForSegment: (index) => Math.floor(index / 7) % 2 ? "#d8d9d4" : "#df4652",
      roughness: .86
    });
    addRibbon(THREE, scene, curve, length, {
      offset: side * 9.91, width: .12, y: -.045, color: "#e5e6df", roughness: .8
    });
    addRibbon(THREE, scene, curve, length, {
      offset: side * 10.8, width: 1.6, y: -.17, color: "#3c454c", roughness: .9
    });
    makeBarrier(THREE, scene, curve, length, side * 11.65, "#29343b", .36);
  }

  const centerLine = new THREE.MeshStandardMaterial({ color: "#afb4ad", roughness: .9, side: THREE.DoubleSide });
  const centerPositions = [];
  const centerIndices = [];
  for (let i = 0; i < 80; i += 1) {
    const t0 = i / 80;
    const t1 = t0 + .005 * .72;
    const a = curve.getPointAt(t0);
    const b = curve.getPointAt(t1);
    const tangent = curve.getTangentAt(t0).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(.07);
    const offset = centerPositions.length / 3;
    centerPositions.push(
      a.x - normal.x, -.035, a.z - normal.z,
      a.x + normal.x, -.035, a.z + normal.z,
      b.x - normal.x, -.035, b.z - normal.z,
      b.x + normal.x, -.035, b.z + normal.z
    );
    centerIndices.push(offset, offset + 1, offset + 2, offset + 1, offset + 3, offset + 2);
  }
  const centerGeometry = new THREE.BufferGeometry();
  centerGeometry.setAttribute("position", new THREE.Float32BufferAttribute(centerPositions, 3));
  centerGeometry.setIndex(centerIndices);
  centerGeometry.computeVertexNormals();
  scene.add(new THREE.Mesh(centerGeometry, centerLine));

  const start = curve.getPointAt(.995);
  const tangent = curve.getTangentAt(.995).normalize();
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 2.2),
    new THREE.MeshBasicMaterial({ map: makeCheckerTexture(THREE), side: THREE.DoubleSide })
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.rotation.z = Math.atan2(tangent.x, tangent.z);
  startLine.position.set(start.x, -.025, start.z);
  scene.add(startLine);

  const city = addCity(THREE, scene, curve, length);
  addStreetLighting(THREE, scene, curve, length);
  return {
    curve,
    length,
    halfWidth: HALF_WIDTH,
    drsZones: DRS_ZONES,
    pointAt(distance) {
      const t = ((distance % length) + length) % length / length;
      return curve.getPointAt(t);
    },
    tangentAt(distance) {
      const t = ((distance % length) + length) % length / length;
      return curve.getTangentAt(t).normalize();
    },
    normalAt(distance) {
      const tangentAtDistance = this.tangentAt(distance);
      return new THREE.Vector3(-tangentAtDistance.z, 0, tangentAtDistance.x);
    },
    isDrsZone(distance) {
      const t = ((distance % length) + length) % length / length;
      return DRS_ZONES.some(([startT, endT]) => t >= startT && t <= endT);
    },
    speedLimitAt(distance, grip = 1) {
      const sample = 8;
      const first = this.tangentAt(distance - sample * .5);
      const second = this.tangentAt(distance + sample * .5);
      const turnAngle = Math.acos(Math.max(-1, Math.min(1, first.dot(second))));
      const curvature = turnAngle / sample;
      if (curvature < .002) return 36;
      return Math.max(12, Math.min(35, Math.sqrt((25 * grip) / curvature)));
    },
    drawMinimap(ctx, player, rivals) {
      const width = ctx.canvas.width;
      const height = ctx.canvas.height;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(7, 11, 17, .92)";
      ctx.fillRect(0, 0, width, height);
      const mapPoints = curve.getSpacedPoints(240);
      const xs = mapPoints.map((point) => point.x);
      const zs = mapPoints.map((point) => point.z);
      const minX = Math.min(...xs) - 25;
      const maxX = Math.max(...xs) + 25;
      const minZ = Math.min(...zs) - 25;
      const maxZ = Math.max(...zs) + 25;
      const scale = Math.min((width - 22) / (maxX - minX), (height - 20) / (maxZ - minZ));
      const mapPoint = (point) => ({
        x: (width - (maxX - minX) * scale) / 2 + (point.x - minX) * scale,
        y: (height - (maxZ - minZ) * scale) / 2 + (point.z - minZ) * scale
      });
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      mapPoints.forEach((point, index) => {
        const mapped = mapPoint(point);
        if (index === 0) ctx.moveTo(mapped.x, mapped.y);
        else ctx.lineTo(mapped.x, mapped.y);
      });
      ctx.closePath();
      ctx.strokeStyle = "rgba(199, 215, 224, .26)";
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = "#9ca9ad";
      ctx.lineWidth = 3;
      ctx.stroke();
      for (const rival of rivals) {
        const point = this.pointAt(rival.distance).addScaledVector(this.normalAt(rival.distance), rival.lateral);
        const mapped = mapPoint(point);
        ctx.fillStyle = "#ff5264";
        ctx.beginPath();
        ctx.arc(mapped.x, mapped.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (player) {
        const point = this.pointAt(player.distance).addScaledVector(this.normalAt(player.distance), player.lateral);
        const mapped = mapPoint(point);
        ctx.fillStyle = "#d7ff54";
        ctx.shadowColor = "#d7ff54";
        ctx.shadowBlur = 7;
        ctx.beginPath();
        ctx.arc(mapped.x, mapped.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
  };
}

function makeCheckerTexture(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  for (let x = 0; x < 8; x += 1) {
    for (let y = 0; y < 2; y += 1) {
      ctx.fillStyle = (x + y) % 2 ? "#101216" : "#f1f0e9";
      ctx.fillRect(x * 16, y * 8, 16, 8);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
