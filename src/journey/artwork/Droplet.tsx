import { useMemo } from "react";
import atmosphere from "../../experience/atmosphere.glsl";

export type ArtUniforms = Record<"uDay" | "uOpen" | "uTime", { value: number }>;

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpen;
  uniform float uTaper;
  varying vec3 vView;
  varying vec3 vNormal;
  varying vec3 vInner;

  void main() {
    float t = position.y;
    float taper = uTaper * (0.56 + 0.05 * sin(uTime * 1.5) - uOpen * 0.18);
    float width = 1.0 - t * taper;
    vec3 p = vec3(position.x * width, t, position.z * width);
    p.x += taper * (0.12 * t * t + 0.06 * sin(3.0 * t + uTime));
    vInner = p;
    // Derivative of the tapered sphere's radius along its meridian.
    vec3 n = vec3(position.x, t * width + taper * (1.0 - t * t), position.z);
    vNormal = normalMatrix * normalize(n);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uDay;
  uniform float uOpen;
  uniform float uTime;
  varying vec3 vView;
  varying vec3 vNormal;
  varying vec3 vInner;
  ${atmosphere}

  void main(){
    vec3 n = normalize(vNormal);
    vec3 eye = normalize(vView);
    vec3 r = reflect(-eye, n);
    vec3 lens = refract(-eye, n, 0.75);
    float facing = clamp(dot(n, eye), 0., 1.);
    float rim = pow(1.0 - facing, 2.1);

    // The far horizon is inverted through the drop. The compressed, bright
    // path beneath it opens as the viewer reads the project.
    vec2 p = vInner.xy + 1.58 * lens.xy;
    float wave = terrainNoise(7.0 * p + uTime * 0.17);
    float horizon = p.y + 0.24 - uOpen * 0.18 + 0.09 * wave;
    float bend = p.x + 0.30 * sin(6.2 * p.y + 0.6 * sin(uTime * 0.6)) + 0.04 * wave;
    float path = abs(bend) / max(0.05, 0.06 + 0.37 * horizon);
    vec3 deep = mix(vec3(0.004, 0.05, 0.12), vec3(0.015, 0.19, 0.21), uDay);
    vec3 ice = mix(vec3(0.69, 0.935, 1.), vec3(1., 0.907, 0.66), uDay);
    vec3 pool = mix(deep, vec3(0.12, 0.62, 0.65), 0.78 * wave);
    vec3 land = mix(deep, pool + 0.37 * ice * wave, 1.0 - smoothstep(0.72, 1.03, path));
    float veins = sin(29.0 * abs(bend) + wave * 2.0 + uTime * 0.39);
    land += ice * (0.03 + 0.17 * pow(0.5 + 0.5 * veins, 8.0));
    vec3 sky = skyRadiance(normalize(vec3(p.x, -horizon, -1.0)), uDay);
    vec3 color = mix(sky, land, smoothstep(-0.03, 0.01, horizon));
    color += ice * 0.27 * exp(-36.0 * abs(horizon));
    vec3 sheen = skyRadiance(r, uDay);
    float band = exp(-16.0 * abs(r.y + 0.18 * r.x - 0.04));
    color = mix(color, mix(deep, sheen, smoothstep(-0.08, 0.5, r.y)), 0.2 + 0.62 * rim);
    color += ice * (0.57 * band + 0.83 * rim + 0.46 * exp(-38.0 * abs(facing - 0.4)));
    float light = max(dot(r, normalize(vec3(-0.76, 0.58, 0.25))), 0.0);
    color += vec3(1.0) * (0.6 * pow(light, 18.0) + pow(light, 165.0));
    gl_FragColor = sRGBTransferEOTF(vec4(color, 1.0));
    #include <colorspace_fragment>
  }
`;

export function Droplet({
  uniforms,
  spring = false,
}: {
  uniforms: ArtUniforms;
  spring?: boolean;
}) {
  const shader = useMemo(
    () => ({
      vertexShader,
      fragmentShader,
      uniforms: { ...uniforms, uTaper: { value: spring ? 0.1 : 1 } },
      toneMapped: false,
    }),
    [uniforms, spring],
  );
  return (
    <mesh
      position-y={spring ? 0 : 1.09}
      scale={spring ? 1 : [0.67, 1.07, 0.67]}
    >
      <sphereGeometry args={[1, 64, 48]} />
      <shaderMaterial args={[shader]} />
    </mesh>
  );
}
