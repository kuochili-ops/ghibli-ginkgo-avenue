import * as THREE from 'three';
import {
  createToonGradientMap,
  createFoliageClusterTexture,
  createBarkTexture,
  createSidePathTexture,
  createBuildingFacadeTexture,
  createSpeedSignTexture,
  createNoParkingSignTexture,
  createNoticeBoardTexture,
  createCloudTexture,
} from './textures.js';
import {
  createGhibliFoliageMaterial,
  createWetRoadMaterial,
  createGhibliSkyMaterial,
} from './shaders.js';

/**
 * Deterministic PRNG for consistent artistic placement.
 */
function createRNG(seed = 1337) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Builds a single organic Ghibli-style Ginkgo tree (trunk + overarching branches)
 * and records foliage cluster anchor points for instanced rendering.
 */
function buildGinkgoTree(x, z, side, rng, barkMat, canopyAnchors) {
  const treeGroup = new THREE.Group();
  treeGroup.position.set(x, 0, z);

  const height = 10.5 + rng() * 3.0;
  const baseRadius = 0.36 + rng() * 0.14;
  const leanTowardRoad = -side * (0.45 + rng() * 0.55);

  // Sculpted slightly curved trunk via TubeGeometry
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanTowardRoad * 0.18, height * 0.28, (rng() - 0.5) * 0.25),
    new THREE.Vector3(leanTowardRoad * 0.55, height * 0.62, (rng() - 0.5) * 0.35),
    new THREE.Vector3(leanTowardRoad * 0.95, height, (rng() - 0.5) * 0.4),
  ]);

  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 10, baseRadius, 7, false);
  // Taper the trunk smoothly from flared roots to upper crown
  const posAttr = trunkGeo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const t = THREE.MathUtils.clamp(v.y / height, 0, 1);
    const center = trunkCurve.getPoint(t);
    const flare = t < 0.12 ? 1.0 + (0.12 - t) * 2.6 : 1.0;
    const taper = THREE.MathUtils.lerp(1.0, 0.28, Math.pow(t, 0.85)) * flare;
    v.sub(center).multiplyScalar(taper).add(center);
    posAttr.setXYZ(i, v.x, v.y, v.z);
  }
  trunkGeo.computeVertexNormals();

  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  treeGroup.add(trunkMesh);

  // Arching primary branches reaching over the avenue to form the golden cathedral tunnel
  const branchCount = 6;
  for (let b = 0; b < branchCount; b++) {
    const startT = 0.36 + (b / branchCount) * 0.52;
    const startPt = trunkCurve.getPoint(startT);

    // Bias 3–4 branches strongly toward the center of the road
    const towardRoad = b % 2 === 0 || b === 1;
    const angle = towardRoad
      ? (side < 0 ? 0 : Math.PI) + (rng() - 0.5) * 1.15
      : rng() * Math.PI * 2;
    const reach = (towardRoad ? 4.4 : 2.8) + rng() * 2.4;
    const lift = 1.4 + rng() * 2.5;

    const midPt = new THREE.Vector3(
      startPt.x + Math.cos(angle) * reach * 0.55,
      startPt.y + lift * 0.65,
      startPt.z + Math.sin(angle) * reach * 0.55
    );
    const endPt = new THREE.Vector3(
      startPt.x + Math.cos(angle) * reach,
      startPt.y + lift,
      startPt.z + Math.sin(angle) * reach
    );

    const bCurve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
    const bRadius = baseRadius * THREE.MathUtils.lerp(0.36, 0.18, startT);
    const bGeo = new THREE.TubeGeometry(bCurve, 6, bRadius, 5, false);
    const bPos = bGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      v.fromBufferAttribute(bPos, i);
      // Simple taper toward tip
      const distRatio = THREE.MathUtils.clamp(v.distanceTo(startPt) / Math.max(0.1, endPt.distanceTo(startPt)), 0, 1);
      const cPt = bCurve.getPoint(distRatio);
      const tScale = THREE.MathUtils.lerp(1.0, 0.25, distRatio);
      v.sub(cPt).multiplyScalar(tScale).add(cPt);
      bPos.setXYZ(i, v.x, v.y, v.z);
    }
    bGeo.computeVertexNormals();
    const bMesh = new THREE.Mesh(bGeo, barkMat);
    treeGroup.add(bMesh);

    // Record lush foliage cloud anchors along and around each branch
    const clustersPerBranch = towardRoad ? 19 : 13;
    for (let c = 0; c < clustersPerBranch; c++) {
      const ct = 0.28 + rng() * 0.78;
      const bp = bCurve.getPoint(Math.min(1, ct));
      const spread = 1.55 + rng() * 1.45;
      canopyAnchors.push({
        x: x + bp.x + (rng() - 0.5) * spread * 2.0,
        y: Math.max(3.4, bp.y + (rng() - 0.35) * spread * 1.35),
        z: z + bp.z + (rng() - 0.5) * spread * 2.0,
        scale: 1.9 + rng() * 1.65,
        side,
        isMaple: false,
      });
    }
  }

  // Upper crown fullness
  const crownTop = trunkCurve.getPoint(1);
  for (let c = 0; c < 26; c++) {
    const r = rng() * 3.4;
    const th = rng() * Math.PI * 2;
    canopyAnchors.push({
      x: x + crownTop.x + Math.cos(th) * r,
      y: crownTop.y + (rng() - 0.25) * 3.2,
      z: z + crownTop.z + Math.sin(th) * r,
      scale: 2.1 + rng() * 1.7,
      side,
      isMaple: false,
    });
  }

  return treeGroup;
}

/**
 * Creates a stylized Ghibli bicycle parked near the university building.
 */
function createBicycle(toonGrad) {
  const bike = new THREE.Group();
  const frameMat = new THREE.MeshToonMaterial({ color: 0x3b4d5e, gradientMap: toonGrad });
  const tireMat = new THREE.MeshToonMaterial({ color: 0x262422, gradientMap: toonGrad });

  const wheelGeo = new THREE.TorusGeometry(0.32, 0.032, 6, 16);
  const w1 = new THREE.Mesh(wheelGeo, tireMat);
  w1.position.set(-0.48, 0.32, 0);
  const w2 = new THREE.Mesh(wheelGeo, tireMat);
  w2.position.set(0.48, 0.32, 0);
  bike.add(w1, w2);

  const barGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.92, 6);
  const bar = new THREE.Mesh(barGeo, frameMat);
  bar.rotation.z = Math.PI * 0.45;
  bar.position.set(0, 0.62, 0);
  bike.add(bar);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 6), frameMat);
  handle.rotation.x = Math.PI * 0.5;
  handle.position.set(0.36, 0.88, 0);
  bike.add(handle);

  return bike;
}

/**
 * Builds the entire Studio Ghibli Ginkgo Avenue scene.
 */
export function buildAvenueScene(scene, sharedUniforms) {
  const rng = createRNG(202611);
  const toonGrad = createToonGradientMap();
  const barkTex = createBarkTexture();
  const sidePathTex = createSidePathTexture();
  const foliageTex = createFoliageClusterTexture();
  const cloudTex = createCloudTexture();

  // 1. Sky Dome
  const skyGeo = new THREE.SphereGeometry(220, 32, 20);
  const skyMat = createGhibliSkyMaterial(sharedUniforms);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // 2. Fluffy Ghibli Cumulus Clouds drifting above the golden avenue
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.SpriteMaterial({
    map: cloudTex,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    fog: false,
  });
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const sprite = new THREE.Sprite(cloudMat);
    const sx = (rng() - 0.5) * 140;
    const sy = 34 + rng() * 28;
    const sz = -40 - rng() * 110;
    const scale = 22 + rng() * 26;
    sprite.position.set(sx, sy, sz);
    sprite.scale.set(scale * 1.45, scale * 0.9, 1);
    cloudGroup.add(sprite);
    clouds.push({ sprite, speed: 0.25 + rng() * 0.35, baseX: sx });
  }
  scene.add(cloudGroup);

  // 3. Rain-kissed Wet Asphalt Road
  const roadLength = 150;
  const roadWidth = 8.4;
  const roadGeo = new THREE.PlaneGeometry(roadWidth, roadLength, 1, 1);
  roadGeo.rotateX(-Math.PI / 2);
  const roadMat = createWetRoadMaterial(sharedUniforms);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.position.set(0, 0.0, -52);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // 4. Granite Curbs on both sides
  const curbMat = new THREE.MeshToonMaterial({
    color: 0xa7a194,
    gradientMap: toonGrad,
  });
  const curbGeo = new THREE.BoxGeometry(0.32, 0.18, roadLength);
  const leftCurb = new THREE.Mesh(curbGeo, curbMat);
  leftCurb.position.set(-roadWidth / 2 - 0.14, 0.08, -52);
  leftCurb.receiveShadow = true;
  const rightCurb = new THREE.Mesh(curbGeo, curbMat);
  rightCurb.position.set(roadWidth / 2 + 0.14, 0.08, -52);
  rightCurb.receiveShadow = true;
  scene.add(leftCurb, rightCurb);

  // 5. Leaf-Carpeted Side Walkways & Extended Campus Grounds
  const sideMat = new THREE.MeshToonMaterial({
    map: sidePathTex,
    gradientMap: toonGrad,
  });
  const sideGeo = new THREE.PlaneGeometry(36, roadLength);
  sideGeo.rotateX(-Math.PI / 2);

  const leftWalk = new THREE.Mesh(sideGeo, sideMat);
  leftWalk.position.set(-roadWidth / 2 - 18.2, 0.06, -52);
  leftWalk.receiveShadow = true;

  const rightWalk = new THREE.Mesh(sideGeo, sideMat);
  rightWalk.position.set(roadWidth / 2 + 18.2, 0.06, -52);
  rightWalk.receiveShadow = true;
  scene.add(leftWalk, rightWalk);

  // 6. Orange Rope Guard Stakes along the curbs (authentic detail from the photo!)
  const stakeMat = new THREE.MeshToonMaterial({ color: 0x8b6a46, gradientMap: toonGrad });
  const ropeMat = new THREE.MeshToonMaterial({ color: 0xd96e2c, gradientMap: toonGrad });
  const stakeGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.72, 6);

  [-1, 1].forEach((side) => {
    const sx = side * (roadWidth / 2 + 0.52);
    let prevPt = null;
    for (let z = 14; z >= -98; z -= 4.8) {
      const stake = new THREE.Mesh(stakeGeo, stakeMat);
      stake.position.set(sx, 0.4, z);
      scene.add(stake);

      const topPt = new THREE.Vector3(sx, 0.68, z);
      if (prevPt) {
        const mid = prevPt.clone().lerp(topPt, 0.5);
        mid.y -= 0.12;
        const ropeCurve = new THREE.QuadraticBezierCurve3(prevPt, mid, topPt);
        const ropeGeo = new THREE.TubeGeometry(ropeCurve, 6, 0.012, 4, false);
        scene.add(new THREE.Mesh(ropeGeo, ropeMat));
      }
      prevPt = topPt;
    }
  });

  // 7. Majestic Overarching Ginkgo Trees (14 pairs = 28 trees)
  const barkMat = new THREE.MeshToonMaterial({
    map: barkTex,
    color: 0x706150,
    gradientMap: toonGrad,
  });

  const canopyAnchors = [];
  const treePairs = 14;
  for (let i = 0; i < treePairs; i++) {
    const z = 14 - i * 8.2;
    const jitterL = (rng() - 0.5) * 0.7;
    const jitterR = (rng() - 0.5) * 0.7;

    const leftTree = buildGinkgoTree(-roadWidth / 2 - 1.55 + jitterL * 0.35, z + jitterL, -1, rng, barkMat, canopyAnchors);
    const rightTree = buildGinkgoTree(roadWidth / 2 + 1.55 + jitterR * 0.35, z + jitterR, 1, rng, barkMat, canopyAnchors);
    scene.add(leftTree, rightTree);
  }

  // 8. Accent Red Autumn Maples peeking behind the Ginkgo trunks (just like the photo!)
  const maplePositions = [
    [-11.5, -2.0],
    [-13.0, -24.0],
    [11.2, -16.0],
    [12.8, -42.0],
  ];
  maplePositions.forEach(([mx, mz]) => {
    const mTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 5.2, 6), barkMat);
    mTrunk.position.set(mx, 2.6, mz);
    scene.add(mTrunk);

    for (let k = 0; k < 22; k++) {
      canopyAnchors.push({
        x: mx + (rng() - 0.5) * 4.5,
        y: 4.0 + rng() * 3.8,
        z: mz + (rng() - 0.5) * 4.5,
        scale: 1.7 + rng() * 1.2,
        side: Math.sign(mx),
        isMaple: true,
      });
    }
  });

  // 9. Instanced Painterly Ghibli Foliage Canopy (thousands of crossed foliage clusters)
  // Using a 2-plane crossed card geometry gives rich 3D volume from every camera angle
  const cardGeo1 = new THREE.PlaneGeometry(1.0, 1.0);
  const cardGeo2 = new THREE.PlaneGeometry(1.0, 1.0);
  cardGeo2.rotateY(Math.PI * 0.5);
  const clusterGeo = mergeSimpleGeometries([cardGeo1, cardGeo2]);

  const foliageMat = createGhibliFoliageMaterial(foliageTex, sharedUniforms);
  const foliageMesh = new THREE.InstancedMesh(clusterGeo, foliageMat, canopyAnchors.length);
  foliageMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Left side: radiant Miyazaki gold & cadmium yellow
  // Right side: golden yellow blending into fresh chartreuse/lime green (faithful to photo!)
  canopyAnchors.forEach((a, idx) => {
    dummy.position.set(a.x, a.y, a.z);
    dummy.rotation.set(
      (rng() - 0.5) * 0.45,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 0.45
    );
    dummy.scale.setScalar(a.scale);
    dummy.updateMatrix();
    foliageMesh.setMatrixAt(idx, dummy.matrix);

    if (a.isMaple) {
      color.setHSL(0.02 + rng() * 0.04, 0.76, 0.44 + rng() * 0.1);
    } else if (a.side < 0) {
      // Left golden ginkgo trees
      const h = 0.118 + rng() * 0.028; // warm gold -> bright yellow
      const s = 0.78 + rng() * 0.16;
      const l = 0.50 + rng() * 0.12;
      color.setHSL(h, s, l);
    } else {
      // Right yellow-green transition ginkgo trees (greener higher & slightly outward)
      const greenBias = THREE.MathUtils.clamp((a.x - 4.0) / 7.0, 0, 1) * 0.55 + rng() * 0.45;
      const h = THREE.MathUtils.lerp(0.132, 0.205, greenBias);
      const s = 0.68 + rng() * 0.18;
      const l = 0.46 + rng() * 0.13;
      color.setHSL(h, s, l);
    }
    foliageMesh.setColorAt(idx, color);
  });

  foliageMesh.instanceMatrix.needsUpdate = true;
  if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
  scene.add(foliageMesh);

  // 10. Japanese Road Signs & Campus Notice Board (matching photo left & right foreground)
  const poleMat = new THREE.MeshToonMaterial({ color: 0xcbd0d4, gradientMap: toonGrad });

  // Left: "25" Speed Limit + No Parking Pole
  const leftSignGroup = new THREE.Group();
  leftSignGroup.position.set(-roadWidth / 2 - 0.9, 0, 4.5);
  const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 3.6, 8), poleMat);
  poleL.position.y = 1.8;
  leftSignGroup.add(poleL);

  const speedSign = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 24),
    new THREE.MeshBasicMaterial({ map: createSpeedSignTexture(), side: THREE.DoubleSide })
  );
  speedSign.position.set(0, 3.35, 0.05);
  leftSignGroup.add(speedSign);

  const noParkSign = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 24),
    new THREE.MeshBasicMaterial({ map: createNoParkingSignTexture(), side: THREE.DoubleSide })
  );
  noParkSign.position.set(0, 2.66, 0.05);
  leftSignGroup.add(noParkSign);

  const subPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.18, 0.02),
    new THREE.MeshToonMaterial({ color: 0xf4f0e6, gradientMap: toonGrad })
  );
  subPlate.position.set(0, 2.18, 0.04);
  leftSignGroup.add(subPlate);
  scene.add(leftSignGroup);

  // Left Foreground: "お願い Notice to Visitors" Campus Map Board
  const boardGroup = new THREE.Group();
  boardGroup.position.set(-roadWidth / 2 - 2.35, 0, 9.6);
  boardGroup.rotation.y = 0.08;

  const legGeo = new THREE.BoxGeometry(0.07, 1.9, 0.07);
  const leg1 = new THREE.Mesh(legGeo, poleMat);
  leg1.position.set(-0.46, 0.95, 0);
  const leg2 = new THREE.Mesh(legGeo, poleMat);
  leg2.position.set(0.46, 0.95, 0);
  boardGroup.add(leg1, leg2);

  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 1.48, 0.06),
    new THREE.MeshToonMaterial({ color: 0xe8e2d4, gradientMap: toonGrad })
  );
  boardFrame.position.set(0, 1.42, 0);
  boardGroup.add(boardFrame);

  const boardFront = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 1.42),
    new THREE.MeshBasicMaterial({ map: createNoticeBoardTexture() })
  );
  boardFront.position.set(0, 1.42, 0.035);
  boardGroup.add(boardFront);
  scene.add(boardGroup);

  // Right Foreground: Triangular Japanese Sign Back-plate Pole (matching photo right edge)
  const rightSignGroup = new THREE.Group();
  rightSignGroup.position.set(roadWidth / 2 + 2.45, 0, 11.2);
  const poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 3.8, 8), poleMat);
  poleR.position.y = 1.9;
  rightSignGroup.add(poleR);

  const triShape = new THREE.Shape();
  triShape.moveTo(0, -0.36);
  triShape.lineTo(0.42, 0.36);
  triShape.lineTo(-0.42, 0.36);
  triShape.closePath();
  const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.025, bevelEnabled: false });
  const triBack = new THREE.Mesh(triGeo, new THREE.MeshToonMaterial({ color: 0x9aa0a4, gradientMap: toonGrad }));
  triBack.position.set(0, 3.35, -0.05);
  rightSignGroup.add(triBack);

  const rectBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.24, 0.03),
    new THREE.MeshToonMaterial({ color: 0xb2b6b8, gradientMap: toonGrad })
  );
  rectBack.position.set(0, 2.75, -0.04);
  rightSignGroup.add(rectBack);
  scene.add(rightSignGroup);

  // 11. Campus University Buildings (Left & Right backgrounds)
  const leftBldgTex = createBuildingFacadeTexture('left');
  leftBldgTex.repeat.set(2, 1);
  const leftBldg = new THREE.Mesh(
    new THREE.BoxGeometry(10, 8.5, 28),
    new THREE.MeshToonMaterial({ map: leftBldgTex, gradientMap: toonGrad })
  );
  leftBldg.position.set(-20.5, 4.25, -4);
  scene.add(leftBldg);

  const rightBldgTex = createBuildingFacadeTexture('right');
  rightBldgTex.repeat.set(2.5, 1);
  const rightBldg = new THREE.Mesh(
    new THREE.BoxGeometry(12, 11.5, 34),
    new THREE.MeshToonMaterial({ map: rightBldgTex, gradientMap: toonGrad })
  );
  rightBldg.position.set(21.5, 5.75, -14);
  scene.add(rightBldg);

  // Parked bicycles near left university building (nice cozy campus touch)
  for (let i = 0; i < 6; i++) {
    const bike = createBicycle(toonGrad);
    bike.position.set(-14.6 + (rng() - 0.5) * 0.4, 0.06, 7.5 - i * 1.15);
    bike.rotation.y = Math.PI * 0.42 + (rng() - 0.5) * 0.25;
    scene.add(bike);
  }

  // 12. Soft Komorebi (木漏れ日) Sunbeam Shafts slanting gently down the avenue
  const sunbeamGroup = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8a6,
    transparent: true,
    opacity: 0.065,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const beams = [];
  for (let i = 0; i < 6; i++) {
    const beamGeo = new THREE.PlaneGeometry(5.5 + rng() * 3.0, 22);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set((rng() - 0.5) * 4.5, 9.5, 2 - i * 14);
    beam.rotation.z = -0.32;
    beam.rotation.y = (rng() - 0.5) * 0.4;
    sunbeamGroup.add(beam);
    beams.push(beam);
  }
  scene.add(sunbeamGroup);

  return {
    clouds,
    sunbeamMat: beamMat,
    update(dt, elapsed) {
      // Drift cumulus clouds gently across the sky
      for (const c of clouds) {
        c.sprite.position.x += c.speed * dt;
        if (c.sprite.position.x > 85) c.sprite.position.x = -85;
      }
      // Subtle breathing shimmer on sunbeams
      beamMat.opacity = sharedUniforms.uSunbeamOpacity.value * (0.85 + Math.sin(elapsed * 0.7) * 0.15);
    },
  };
}

/**
 * Lightweight geometry merger for non-indexed / indexed PlaneGeometries
 * so we don't need an external BufferGeometryUtils import.
 */
function mergeSimpleGeometries(geometries) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vertexOffset = 0;

  for (const geo of geometries) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const idx = geo.index;

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }

    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indices.push(idx.getX(i) + vertexOffset);
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices.push(i + vertexOffset);
      }
    }

    vertexOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}
