import { useLayoutEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { MirroredRepeatWrapping, TextureLoader, type Texture } from "three";
import highlands from "./terrain/highlands.webp";
import moss from "./terrain/moss.webp";
import summit from "./terrain/summit.webp";
import delta from "./terrain/delta.webp";
import headland from "./terrain/headland.webp";
import sand from "./terrain/sand.webp";
// Lunar albedo, NASA's Scientific Visualization Studio / Ernie Wright,
// LROC (NASA/GSFC/Arizona State University), https://svs.gsfc.nasa.gov/4720/
import moon from "./terrain/moon.webp";

const maps = {
  uHighlands: highlands,
  uMoss: moss,
  uSummit: summit,
  uMoon: moon,
  uDelta: delta,
  uHeadland: headland,
  uSand: sand,
};
const names = Object.keys(maps) as (keyof typeof maps)[];

// Load each layer independently. Even a slow or missing texture must leave
// the procedural sky, current and scroll interaction available immediately.
export function useLandscape(motion: MediaQueryList) {
  const layers = useMemo(
    () =>
      names.map((name) => ({
        name,
        texture: null as Texture | null,
        sampler: { value: null as Texture | null },
        fade: { value: 0 },
      })),
    [],
  );
  const uniforms = useMemo(
    () =>
      Object.fromEntries(
        layers.flatMap(({ name, sampler, fade }) => [
          [name, sampler],
          [name + "Mix", fade],
        ]),
      ),
    [layers],
  );
  useLayoutEffect(() => {
    const loader = new TextureLoader();
    for (const layer of layers) {
      const texture = loader.load(maps[layer.name]);
      if (layer.name === "uMoss" || layer.name === "uSand") {
        texture.wrapS = texture.wrapT = MirroredRepeatWrapping;
        texture.anisotropy = 4;
      }
      layer.texture = texture;
    }
    return () => {
      for (const layer of layers) {
        layer.texture?.dispose();
        layer.texture = null;
        layer.sampler.value = null;
        layer.fade.value = 0;
      }
    };
  }, [layers]);

  useFrame((_, delta) => {
    // Bind at most one new map per frame, even when every image is cached.
    // This spreads GPU uploads across frames without delaying the downloads.
    let uploaded = false;
    for (const { texture, sampler, fade } of layers) {
      if (fade.value === 1 || !texture?.image) continue;
      if (!sampler.value) {
        if (uploaded) continue;
        sampler.value = texture;
        uploaded = true;
      }
      fade.value = motion.matches ? 1 : Math.min(1, fade.value + delta * 1.9);
    }
  }, -2);
  return uniforms;
}
