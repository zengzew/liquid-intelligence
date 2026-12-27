import { useEffect, useMemo, useState } from "react";
import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from "three";
import type { Project } from "../projects";
import { paperVertex, paperFragment } from "./paper.glsl";
import { cardVertex, cardFragment } from "./cards.glsl";
import { Droplet, type ArtUniforms } from "./Droplet";

function Leaves({
  cards,
  uniforms,
}: {
  cards: boolean;
  uniforms: ArtUniforms;
}) {
  const geometry = useMemo(() => {
    const plane = new PlaneGeometry(1, 1, cards ? 22 : 58, 14);
    const g = new InstancedBufferGeometry();
    g.setIndex(plane.index);
    g.setAttribute("position", plane.attributes.position);
    g.setAttribute("uv", plane.attributes.uv);
    const leaves = cards
      ? [-1, 1, 0]
      : Array.from({ length: 28 }, (_, i) => (i < 14 ? i - 14 : i - 13));
    g.setAttribute(
      "leaf",
      new InstancedBufferAttribute(Float32Array.from(leaves), 1),
    );
    g.instanceCount = leaves.length;
    return g;
  }, [cards]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  // R3F shallow-copies a uniforms prop. Supply constructor parameters so
  // both the water reflection and the main pass read the live values.
  const shader = useMemo(
    () => ({
      uniforms,
      side: DoubleSide,
      vertexShader: cards ? cardVertex : paperVertex,
      fragmentShader: cards ? cardFragment : paperFragment,
      toneMapped: false,
    }),
    [cards, uniforms],
  );
  return (
    <mesh
      geometry={geometry}
      frustumCulled={false}
      rotation={cards ? [0.028, -0.12, -0.05] : [0.28, -0.245, -0.055]}
      position={[0, cards ? 0 : 0.205, 0]}
    >
      <shaderMaterial args={[shader]} />
    </mesh>
  );
}

function Print({
  source,
  uniforms,
}: {
  source: string;
  uniforms: ArtUniforms;
}) {
  const [image, setImage] = useState<Texture | null>(null);
  useEffect(() => {
    let active = true;
    const texture = new TextureLoader().load(
      source,
      (loaded) => {
        if (!active) return;
        loaded.colorSpace = SRGBColorSpace;
        setImage(loaded);
      },
      undefined,
      () => setImage(null),
    );
    return () => {
      active = false;
      texture.dispose();
    };
  }, [source]);
  if (!image) return <Droplet uniforms={uniforms} />;
  const { width, height } = image.image as HTMLImageElement;
  const ratio = width / height;
  const w = Math.min(2.3, 1.85 * ratio);
  return (
    <mesh
      position={[0, w / (2 * ratio) + 0.09, 0]}
      rotation={[-0.08, -0.14, 0.025]}
    >
      <planeGeometry args={[w, w / ratio]} />
      <meshBasicMaterial
        map={image}
        alphaTest={0.1}
        toneMapped={false}
        side={DoubleSide}
      />
    </mesh>
  );
}

export function Form({
  artwork,
  uniforms,
}: {
  artwork: Project["artwork"];
  uniforms: ArtUniforms;
}) {
  if (typeof artwork === "object")
    return (
      <Print key={artwork.image} source={artwork.image} uniforms={uniforms} />
    );
  if (artwork === "drop") return <Droplet uniforms={uniforms} />;
  return <Leaves cards={artwork === "cards"} uniforms={uniforms} />;
}
