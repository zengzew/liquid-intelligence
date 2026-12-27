import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferAttribute,
  BufferGeometry,
  MathUtils,
  Vector3,
  type CatmullRomCurve3,
  type Mesh,
  type ShaderMaterial,
} from "three";
import { SimplexNoise } from "three/addons/math/SimplexNoise.js";
import {
  getBankOffset,
  getRevealFrontier,
  RIVER_SEGMENTS,
  tributaryAt,
} from "../water/riverGeometry";
import type { LiquidWorldProps } from "../journey/worlds/shared";
import atmosphereGlsl from "./atmosphere.glsl";

function createBanks(curve: CatmullRomCurve3) {
  // Stable terrain on either trip through the valley, including a reload.
  let seed = 73;
  const noise = new SimplexNoise({
    random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  });
  const rows = RIVER_SEGMENTS;
  const columns = 112;
  const stride = columns + 1;
  const count = (rows + 1) * stride;
  const positions = new Float32Array(2 * count * 3);
  const uvs = new Float32Array(2 * count * 2);
  const indices = new Uint32Array(12 * rows * columns);
  const center = new Vector3();
  let index = 0;

  for (const side of [1, -1]) {
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      curve.getPointAt(t, center);
      const edge = center.x - getBankOffset(t, side);
      const channel = tributaryAt(t, side);
      const scale = 1 + 3.8 * t;
      const foothills = 1 - MathUtils.smoothstep(t, 0.65, 1);
      for (let i = 0; i <= columns; i++) {
        // Pack vertices close to the waterline and let the outer slopes
        // spread into the distance without twisting around a tight bend.
        const u = i / columns;
        const distance = (3 * u + 18 * u ** 2 + 47 * u ** 5 - 0.08) * scale;
        const x = edge - side * distance;
        const z = center.z;
        const d = distance / scale;
        const rise = 1 - Math.exp(-Math.max(0, d) * 0.61);
        const fold = noise.noise(x * 0.14, z * 0.105);
        const ridge = noise.noise(x * 0.36 + fold * 0.4, z * 0.19);
        const strata = noise.noise(d * 0.8 + fold, z * 0.25);
        const shoulder = 0.64 + 0.42 * fold + 0.24 * ridge + 0.13 * strata;
        const canyon =
          MathUtils.smoothstep(t, 0.12, 0.27) *
          (1 - MathUtils.smoothstep(t, 0.32, 0.54));
        const peaks =
          (1.3 + noise.noise(x * 0.052, z * 0.047)) *
          (1 + canyon * (side > 0 ? 0.61 : 0.9));
        const channelDistance =
          Math.abs(x - (center.x - channel.offset)) - channel.width;
        const channelRise = MathUtils.smoothstep(channelDistance, -0.36, 3.1);
        const erosion = noise.noise(x * 1.37, z * 1.05) * 0.078;
        const height =
          (rise * shoulder +
            MathUtils.smoothstep(d, 2, 10) * peaks +
            MathUtils.clamp(d * 0.74, -0.1, 0.095) +
            erosion -
            0.014) *
          scale *
          foothills;

        const k = (side === 1 ? 0 : count) + row * stride + i;
        positions[k * 3] = x;
        positions[k * 3 + 1] =
          center.y + MathUtils.lerp(-0.23, height, channelRise);
        positions[k * 3 + 2] = z;
        uvs[k * 2] = Math.min(d, channelDistance / scale);
        uvs[k * 2 + 1] = t;

        if (i === columns || row === rows) continue;
        const a = k + (side === 1 ? stride : 1);
        const b = k + (side === 1 ? 1 : stride);
        indices[index++] = k;
        indices[index++] = a;
        indices[index++] = b;
        indices[index++] = a;
        indices[index++] = k + stride + 1;
        indices[index++] = b;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

const bankVertex = /* glsl */ `
  uniform float uProgress;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vBank;

  void main() {
    vPosition = position;
    vPosition.y -= 26.0 * smoothstep(0.78, 0.90, uProgress);
    vNormal = normal;
    // Keep the mineral strata fixed to the rock as the coast recedes.
    vBank = vec3(uv, position.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vPosition, 1.0);
  }
`;

const bankFragment = /* glsl */ `
  uniform float uProgress;
  uniform float uTheme;
  uniform float uReveal;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vBank;
  ${atmosphereGlsl}

  void main() {
    vec3 view = vPosition - cameraPosition;
    float d = max(vBank.x, 0.0);
    vec2 p = vPosition.xz;
    vec3 n = normalize(vNormal);
    float scale = 1.0 + 3.8 * vBank.y;
    float h = (vBank.z - 0.27 + vBank.y) / scale;
    float fold = terrainNoise(p * 0.65);
    float fault = terrainNoise(p * 1.8 + fold * 2.5);
    float sand = terrainNoise(p * 8.0 + fault * 4.0);
    float stone = terrainNoise(p * 24.0 + sand);
    // Mineral seams bend with the shoreline, then peel away over the ridges.
    float layer = h * 5.5 + d * 2.1 + fold * 1.6 + fault * 0.4 + sand * 0.09;
    float footprint = max(fwidth(layer), 0.001);
    float seam = abs(fract(layer) - 0.5);
    float thread = (1.0 - smoothstep(0.008, 0.025 + footprint, seam)) *
                   (1.0 - smoothstep(0.09, 0.44, footprint));
    float beds = 0.5 + 0.5 * cos(6.28318 * layer);
    float nearBank = exp(-d * 0.61);
    float stoneLight = dot(n, normalize(vec3(-0.78, 0.38, -0.58)));
    float sun = smoothstep(-0.05, 0.95, stoneLight + (sand - 0.5) * 0.23);
    float exposure = 0.56 + 0.44 * terrainNoise(p * 0.28 + fold * 0.24);
    float relief = sun * exposure + 0.044 * beds + 0.085 * sand + 0.06 * stone;
    float veins = smoothstep(0.15, 0.85, fault + 0.24 * sand);
    vec3 night = mix(vec3(0.009, 0.021, 0.047), vec3(0.156, 0.224, 0.265), relief);
    vec3 morning = mix(vec3(0.356, 0.345, 0.36), vec3(1.0, 0.963, 0.864), 0.23 + relief * 0.77);
    vec3 bank = mix(night, morning, uTheme);
    float wet = exp(-d * 6.0);
    bank *= 1.0 - wet * mix(0.44, 0.32, uTheme);
    bank += mix(vec3(0.005, 0.086, 0.102), vec3(0.14, 0.112, 0.066), uTheme)
          * nearBank * (0.2 + 0.8 * fault);
    vec3 mineral = mix(vec3(0.85, 0.74, 0.53), vec3(0.99, 0.894, 0.666), uTheme);
    float glint = smoothstep(0.38, 0.8, fold * 0.56 + sand * 0.44);
    bank += mineral * (0.022 + 0.47 * glint) * thread * (0.22 + 0.78 * nearBank);
    bank += mineral * wet * (0.05 + 0.27 * veins) * (0.3 + 0.7 * glint);
    bank += mineral * wet * smoothstep(0.51, 0.86, 0.46 * stone + 0.54 * fault) * 0.49;
    bank += mineral * nearBank * smoothstep(0.63, 0.87, sand * 0.38 + stone * 0.62)
            * (grain(floor(p * 104.0)) - 0.32) * 0.53;
    vec3 ray = normalize(view);
    vec3 air = skyLight(ray, uTheme);
    float beam = gorgeLight(ray, uProgress);
    float mist = max(valleyMist(length(view.xz), uProgress),
      smoothstep(uReveal - 0.14, uReveal, vBank.y));
    vec3 color = mix(bank, air, mist);
    color += lightColor(uTheme) * beam * (1.0 - 0.27 * uTheme) *
             (0.08 + 0.21 * mist + 0.14 * sun * veins);
    color += (grain(gl_FragCoord.xy) - 0.5) * 0.022;
    gl_FragColor = sRGBTransferEOTF(vec4(color, 1.0));
    #include <colorspace_fragment>
  }
`;

export default function RiverBanks({
  curve,
  progressRef,
  theme,
}: LiquidWorldProps) {
  const mesh = useRef<Mesh<BufferGeometry, ShaderMaterial>>(null);
  const geometry = useMemo(() => createBanks(curve), [curve]);
  const initialUniforms = useMemo(
    () => ({
      uTheme: { value: theme === "morning" ? 1 : 0 },
      uProgress: { value: 0 },
      uReveal: { value: 0 },
    }),
    [],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((_, delta) => {
    const progress = progressRef.current.current;
    if (!mesh.current) return;
    const uniforms = mesh.current.material.uniforms;
    uniforms.uProgress.value = progress;
    uniforms.uReveal.value = getRevealFrontier(progress);
    uniforms.uTheme.value = MathUtils.damp(
      uniforms.uTheme.value,
      theme === "morning" ? 1 : 0,
      2.5,
      delta,
    );
    mesh.current.visible = progress < 0.91;
  });
  return (
    <mesh ref={mesh} geometry={geometry}>
      <shaderMaterial
        uniforms={initialUniforms}
        vertexShader={bankVertex}
        fragmentShader={bankFragment}
        toneMapped={false}
      />
    </mesh>
  );
}
