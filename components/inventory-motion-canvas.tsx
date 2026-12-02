"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { ACESFilmicToneMapping, AnimationClip, AnimationMixer, LoopOnce, Vector3, type AnimationAction, type Group, type Material, type Mesh, type OrthographicCamera } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const worldWidth = 1.93;
const worldHeight = worldWidth * 510 / 960;
const cameraTarget = new Vector3(.012, .124, 0);

type Playback = {
  run: number;
  playing: boolean;
  onReady: () => void;
  onComplete: () => void;
  onFailure: () => void;
};
type Shot = { model: Group; mixer: AnimationMixer; action: AnimationAction; duration: number };

function dispose(model: Group) {
  const materials = new Set<Material>();
  model.traverse(object => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  for (const material of materials) material.dispose();
}

function frameCamera(view: OrthographicCamera, aspect: number) {
  const width = Math.max(worldWidth, aspect * worldHeight);
  const height = Math.max(worldHeight, worldWidth / Math.max(aspect, .01));
  view.left = -width / 2;
  view.right = width / 2;
  view.top = height / 2;
  view.bottom = -height / 2;
  view.lookAt(cameraTarget);
  view.updateProjectionMatrix();
}

function Scene({ run, playing, onReady, onComplete, onFailure }: Playback) {
  const [shot, setShot] = useState<Shot>();
  const ready = useRef(false);
  const complete = useRef(false);
  const { invalidate, camera, size } = useThree();

  useEffect(() => {
    const abort = new AbortController();
    let asset: Shot | undefined;
    async function load() {
      try {
        const response = await fetch("/art/inventory-motion/stockroom.glb.gz", { signal: abort.signal });
        if (!response.ok) throw new Error("3D asset unavailable");
        const { scene: model, animations } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), "");
        if (abort.signal.aborted || !animations.length) {
          dispose(model);
          if (!abort.signal.aborted) onFailure();
          return;
        }
        const duration = Math.max(...animations.map(clip => clip.duration));
        const clip = new AnimationClip("Stockroom scan", duration, animations.flatMap(animation => animation.tracks));
        const mixer = new AnimationMixer(model);
        const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
        action.clampWhenFinished = true;
        asset = { model, mixer, action, duration };
        setShot(asset);
      } catch {
        if (!abort.signal.aborted) onFailure();
      }
    }
    void load();
    return () => {
      abort.abort();
      if (asset) {
        asset.mixer.stopAllAction();
        asset.mixer.uncacheRoot(asset.model);
        dispose(asset.model);
      }
    };
  }, [onFailure]);

  useEffect(() => {
    if (!shot) return;
    frameCamera(camera as OrthographicCamera, size.width / Math.max(size.height, 1));
    invalidate();
  }, [shot, camera, invalidate, size]);

  useEffect(() => {
    if (!shot || !run) return;
    complete.current = false;
    shot.mixer.stopAllAction();
    shot.action.reset().play();
    shot.mixer.update(0);
    invalidate();
  }, [shot, run, invalidate]);

  useEffect(() => { if (playing) invalidate(); }, [playing, invalidate]);

  useFrame((_, delta) => {
    if (!shot) return;
    if (!ready.current) { ready.current = true; onReady(); }
    if (!playing || complete.current) return;
    shot.mixer.update(Math.min(delta, .08));
    if (shot.action.time >= shot.duration) {
      complete.current = true;
      onComplete();
    } else invalidate();
  });

  return <>
    <hemisphereLight args={["#f8f0df", "#466353", .75]}/>
    <directionalLight color="#f5ead3" intensity={1.75} position={[-2.3, 4.1, 3.3]}/>
    <directionalLight color="#fff4d3" intensity={.5} position={[.8, 2.4, -2.5]}/>
    {shot && <primitive object={shot.model} dispose={null}/>}
  </>;
}

export default function InventoryMotionCanvas(props: Playback) {
  const wrapper = useRef<HTMLDivElement>(null);
  const onFailure = props.onFailure;
  useEffect(() => {
    const host = wrapper.current;
    const lost = (event: Event) => { event.preventDefault(); onFailure(); };
    host?.addEventListener("webglcontextlost", lost, true);
    return () => host?.removeEventListener("webglcontextlost", lost, true);
  }, [onFailure]);
  return <div ref={wrapper} className="inv-motion-renderer">
    <Canvas orthographic frameloop="demand" dpr={[1, 1.35]}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power", toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1 }}
      camera={{ position: [1.48, 1.48, 2.43], near: .02, far: 18 }}>
      <Scene {...props}/>
    </Canvas>
  </div>;
}
