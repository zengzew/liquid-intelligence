import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  MathUtils,
  type Mesh,
  type PlaneGeometry,
  type ShaderMaterial,
  type Texture,
} from "three";
import waterLightGlsl from "../../water/shaders/waterLight.glsl";
import type { WaterSurface } from "../../water/useWaterSurface";
import { dampThemeMix, type LiquidWorldProps } from "./shared";

const oceanVertex = /* glsl */ `
  uniform float uTime;
  varying vec3 vSea;

  void main() {
    // Pack the grid near the viewer and stretch the last rows to the horizon.
    float reach = uv.y * (32.0 + 560.0 * uv.y * uv.y);
    vec2 p = vec2((uv.x - 0.5) * (42.0 + 2.8 * reach), -reach);
    float swell =
      sin(0.82 * p.y + 0.25 * p.x + uTime * 0.62) * 0.061 +
      sin(1.72 * p.y - 0.33 * p.x + uTime * 0.85) * 0.034 +
      sin(0.46 * p.y - 0.51 * p.x - uTime * 0.27) * 0.043;
    vSea = vec3(p.x, -0.64 + swell * exp(-0.025 * reach), p.y + cameraPosition.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(vSea, 1.0);
    // Only the unoccluded, distant water goes beyond the scene's far plane.
    gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);
  }
`;

const oceanFragment = /* glsl */ `
  uniform float uAdvance;
  uniform float uTheme;
  uniform float uTime;
  uniform sampler2D uNormals;
  varying vec3 vSea;
  ${waterLightGlsl}

  void main() {
    vec3 view = vSea - cameraPosition;
    float reach = length(view.xz);
    float front = mix(125.0, -24.0, uAdvance);
    float tide = smoothstep(front - 35.0, front + 12.0, reach);
    vec3 ray = normalize(view);
    vec2 p = vSea.xz * vec2(1.0, -1.0);
    vec2 slope = waterSlope(uNormals, p, uTime);
    vec3 normal = normalize(cross(dFdx(vSea), dFdy(vSea)));
    slope += normal.xz * 0.52;
    slope += impactSlope(vSea.xz, uTime);
    vec3 color = waterLight(ray, slope, p, 0.0, 1.0, uTime, uTheme);
    vec3 haze = skyLight(ray, uTheme);
    color = mix(color, haze, 0.58 * smoothstep(24.0, 190.0, reach));
    color += (grain(gl_FragCoord.xy) - 0.5) * 0.014;
    gl_FragColor = sRGBTransferEOTF(vec4(color, tide * smoothstep(0.0, 0.42, uAdvance)));
    #include <colorspace_fragment>
  }
`;

export default function OceanWorld({
  surface,
  normals,
  progressRef,
  reducedMotion,
  theme,
}: LiquidWorldProps & { normals: Texture; surface: WaterSurface }) {
  const mesh = useRef<Mesh<PlaneGeometry, ShaderMaterial>>(null);
  const themeMix = useRef(theme === "morning" ? 1 : 0);
  const initialUniforms = useMemo(
    () => ({
      uNormals: { value: normals },
      uImpact: surface.uImpact,
      uTime: { value: 0 },
      uTheme: { value: themeMix.current },
      uAdvance: { value: 0 },
    }),
    [normals, surface],
  );

  useFrame(({ clock }, delta) => {
    if (!mesh.current) return;
    const uniforms = mesh.current.material.uniforms;
    const advance = MathUtils.smoothstep(
      progressRef.current.current,
      0.625,
      0.88,
    );
    uniforms.uTheme.value = dampThemeMix(themeMix, theme, reducedMotion, delta);
    uniforms.uTime.value = reducedMotion ? 0 : clock.elapsedTime;
    uniforms.uAdvance.value = advance;
    mesh.current.visible = advance > 0;
  });

  return (
    <mesh ref={mesh} frustumCulled={false} renderOrder={9}>
      <planeGeometry args={[1, 1, 112, 168]} />
      <shaderMaterial
        uniforms={initialUniforms}
        vertexShader={oceanVertex}
        fragmentShader={oceanFragment}
        transparent
        depthTest
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
