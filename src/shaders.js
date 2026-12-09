import * as THREE from 'three';

/**
 * Custom Ghibli-style Ginkgo Foliage ShaderMaterial.
 * Features:
 * - Soft gouache 3-band cel shading
 * - Warm backlit subsurface translucency
 * - Gentle organic wind sway + gust response
 * - Atmospheric golden perspective fog
 */
export function createGhibliFoliageMaterial(clusterTexture, uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: clusterTexture },
      uTime: uniforms.uTime,
      uWindStrength: uniforms.uWindStrength,
      uGust: uniforms.uGust,
      uSunDir: uniforms.uSunDir,
      uSunColor: uniforms.uSunColor,
      uShadowTint: uniforms.uShadowTint,
      uFogColor: uniforms.uFogColor,
      uFogDensity: uniforms.uFogDensity,
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWindStrength;
      uniform float uGust;

      varying vec2 vUv;
      varying vec3 vColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vHeightFactor;

      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0, 0.85, 0.25);
        #endif

        vec4 localPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          vec4 worldCenter = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #else
          vec4 worldCenter = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #endif

        // Organic Miyazaki wind sway
        float phase = worldCenter.x * 0.45 + worldCenter.z * 0.28 + worldCenter.y * 0.35;
        float swayAmp = (0.14 + uGust * 0.32) * uWindStrength;
        float swayX = sin(uTime * 1.45 + phase) * swayAmp + sin(uTime * 3.1 + phase * 1.7) * swayAmp * 0.28;
        float swayY = cos(uTime * 1.15 + phase * 1.3) * swayAmp * 0.42;

        // Displace upper vertices more than lower ones
        float tipWeight = uv.y;
        localPos.x += swayX * tipWeight;
        localPos.y += swayY * tipWeight;
        localPos.z += sin(uTime * 1.8 + phase) * swayAmp * 0.55 * tipWeight;

        #ifdef USE_INSTANCING
          vec4 worldPos = modelMatrix * instanceMatrix * localPos;
          // Approximate spherical canopy normal for soft painterly volume
          vec3 instNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #else
          vec4 worldPos = modelMatrix * localPos;
          vec3 instNormal = normalize(mat3(modelMatrix) * normal);
        #endif

        // Blend upward-biased normal so tree crowns look fluffy like painted clouds
        vec3 fluffNormal = normalize(mix(instNormal, normalize(vec3(position.x, position.y + 0.65, position.z)), 0.55));
        vWorldNormal = fluffNormal;
        vWorldPos = worldPos.xyz;
        vHeightFactor = clamp((worldPos.y - 2.2) / 11.0, 0.0, 1.0);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec2 vUv;
      varying vec3 vColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying float vHeightFactor;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.36) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Soft Ghibli 3-step poster-color lighting
        float ndl = dot(N, L) * 0.5 + 0.5;
        float lit = mix(ndl, vHeightFactor * 0.85 + 0.15, 0.35);

        float band1 = smoothstep(0.28, 0.40, lit);
        float band2 = smoothstep(0.62, 0.76, lit);

        vec3 shadowCol = vColor * uShadowTint;
        vec3 midCol = vColor * 1.04;
        vec3 highCol = mix(vColor * 1.24, uSunColor, 0.28);

        vec3 col = mix(shadowCol, midCol, band1);
        col = mix(col, highCol, band2);

        // Luminous backlit translucency (Komorebi glow)
        float backLight = pow(clamp(dot(V, -L), 0.0, 1.0), 2.5);
        float rim = pow(1.0 - abs(dot(N, V)), 2.2);
        col += vColor * uSunColor * (backLight * 0.32 + rim * 0.14) * (0.45 + vHeightFactor * 0.55);

        // Multiply painterly luminance detail from the cluster brush texture
        col *= mix(vec3(0.76), tex.rgb * 1.12, 0.85);

        // Exponential squared atmospheric fog
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.92));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
}

/**
 * Rain-kissed wet asphalt road shader matching the uploaded photo's
 * reflective golden-yellow puddles and curb-edge fallen leaf scatter.
 */
export function createWetRoadMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uSunDir: uniforms.uSunDir,
      uSunColor: uniforms.uSunColor,
      uFogColor: uniforms.uFogColor,
      uFogDensity: uniforms.uFogDensity,
      uSkyZenith: uniforms.uSkyZenith,
      uSkyHorizon: uniforms.uSkyHorizon,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 roadP = vWorldPos.xz;
        float grain = fbm(roadP * 2.4);
        float micro = noise(roadP * 14.0);

        // Damp painterly asphalt base
        vec3 dryAsphalt = vec3(0.30, 0.31, 0.34);
        vec3 wetAsphalt = vec3(0.18, 0.19, 0.22);

        // Tire tracks & organic damp puddles (stronger in mid-road like the photo)
        float puddleNoise = fbm(vec2(roadP.x * 0.38, roadP.y * 0.14) + vec2(1.7, 3.2));
        float centerBias = 1.0 - smoothstep(1.2, 4.2, abs(roadP.x));
        float wetness = smoothstep(0.38, 0.68, puddleNoise + centerBias * 0.14);

        vec3 baseCol = mix(dryAsphalt, wetAsphalt, wetness * 0.85);
        baseCol *= (0.88 + grain * 0.22 + micro * 0.06);

        // Fresnel reflection of golden canopy & bright sky opening
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vec3((grain - 0.5) * 0.08 * (1.0 - wetness * 0.7), 1.0, (micro - 0.5) * 0.06 * (1.0 - wetness * 0.7)));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

        // Canopy reflection color: bright sky strip down center, warm gold on sides
        float sideGold = smoothstep(0.3, 3.6, abs(roadP.x));
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, 0.35);
        vec3 canopyRefl = mix(vec3(0.86, 0.69, 0.22), vec3(0.76, 0.74, 0.20), step(0.0, roadP.x) * 0.55);
        vec3 envRefl = mix(skyRefl, canopyRefl, 0.35 + sideGold * 0.55);

        // Soft sunlit shimmer down the center tunnel
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 28.0) * wetness * 0.45;

        // Subtle wind ripple on puddles
        float ripple = sin(roadP.y * 5.0 + uTime * 1.4 + grain * 6.0) * 0.03 * wetness;
        vec3 col = mix(baseCol, envRefl + ripple, clamp((0.16 + wetness * 0.52) * (0.35 + fresnel * 0.85), 0.0, 0.78));
        col += uSunColor * spec;

        // Curb-edge painterly golden fallen-leaf drift
        float edgeMask = smoothstep(2.55, 4.15, abs(roadP.x));
        float leafPatch = smoothstep(0.46, 0.68, fbm(roadP * 1.9 + 5.1));
        vec3 leafDriftCol = mix(vec3(0.82, 0.62, 0.16), vec3(0.95, 0.78, 0.24), micro);
        col = mix(col, leafDriftCol, edgeMask * leafPatch * 0.78);

        // Atmospheric golden fog
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.94));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Hand-painted Studio Ghibli Sky Dome shader.
 */
export function createGhibliSkyMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSkyZenith: uniforms.uSkyZenith,
      uSkyHorizon: uniforms.uSkyHorizon,
      uSunDir: uniforms.uSunDir,
      uSunColor: uniforms.uSunColor,
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uSkyHorizon, uSkyZenith, pow(h, 0.58));

        // Soft glowing sun halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 14.0) * 0.42;
        col += uSunColor * pow(sunDot, 120.0) * 0.55;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

/**
 * Custom Ghibli translucent ShaderMaterial for 3D falling Ginkgo leaves.
 */
export function createFallingLeafMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: uniforms.uSunDir,
      uSunColor: uniforms.uSunColor,
      uShadowTint: uniforms.uShadowTint,
      uFogColor: uniforms.uFogColor,
      uFogDensity: uniforms.uFogDensity,
    },
    vertexShader: /* glsl */ `
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.98, 0.80, 0.22);
        #endif

        #ifdef USE_INSTANCING
          vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #else
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormal = normalize(mat3(modelMatrix) * normal);
        #endif

        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Two-step cel lighting + warm leaf translucency
        float ndl = dot(N, L) * 0.5 + 0.5;
        float cel = smoothstep(0.32, 0.55, ndl);

        // Subtle base-to-edge gradient on each ginkgo fan
        vec3 leafGrad = mix(vColor * 0.84, vColor * 1.12, smoothstep(0.0, 1.0, vUv.y));
        vec3 col = mix(leafGrad * uShadowTint, leafGrad * 1.08, cel);

        // Backlit golden glow
        float trans = pow(clamp(dot(V, -L), 0.0, 1.0), 2.0) * 0.35 + 0.12;
        col += leafGrad * uSunColor * trans;

        // Atmospheric fog
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.90));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
}
