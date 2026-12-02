"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ACESFilmicToneMapping, DataTexture, MathUtils, PCFShadowMap, PMREMGenerator, SRGBColorSpace,
  TextureLoader, Vector2, Vector3, type ColorRepresentation, type Group, type Material, type Mesh,
  type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type Texture, type WebGLRenderer
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { sceneSpots, type SpotId } from "@/lib/scene-spots";

const modelUrl = "/art/showroom/store-v2.glb.gz";
const atlasUrl = "/art/showroom/packaging-v2.webp";
type SceneEvents = {
  paused: boolean;
  onReady: () => void;
  onLoss: () => void;
  onSpot: (id: SpotId, x: number, y: number) => void;
};

function disposeModel(model: Object3D) {
  const materials = new Set<Material>();
  model.traverse(object => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  materials.forEach(material => material.dispose());
}

function refreshShadows(renderer: WebGLRenderer) {
  renderer.shadowMap.needsUpdate = true;
}

async function fetchModel(signal: AbortSignal) {
  const response = await fetch(modelUrl, { signal });
  if (!response.ok) throw new Error("Showroom asset unavailable");
  const bytes = await response.arrayBuffer();
  return new GLTFLoader().parseAsync(bytes, "");
}

function contactTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const offset = (y * size + x) * 4;
    const distance = Math.hypot((x + .5) * 2 / size - 1, (y + .5) * 2 / size - 1);
    data[offset] = 4;
    data[offset + 1] = 11;
    data[offset + 2] = 8;
    data[offset + 3] = Math.round(185 * (1 - MathUtils.smoothstep(distance, .34, .99)));
  }
  const texture = new DataTexture(data, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function Diorama({ paused, onReady, onSpot, onLoss }: SceneEvents) {
  const [model, setModel] = useState<Group | null>(null);
  const [patch, setPatch] = useState<Texture | null>(null);
  const [controls, setControls] = useState({ canvas: 0, shadows: 0 });
  const paper = useRef<Object3D | undefined>(undefined);
  const state = useRef({ onLoss, onReady });
  const projection = useMemo(() => new Vector3(), []);
  const aim = useRef(new Vector2());
  const readyOnce = useRef(false);
  const printTime = useRef(0);
  const controller = useThree();
  const { gl, scene, invalidate, setDpr } = controller;
  const hasAnimated = useRef(false);
  const surface = useThree(current => current.events.connected);

  useEffect(() => { state.current = { onLoss, onReady }; }, [onLoss, onReady]);

  useEffect(() => {
    const aborted = new AbortController();
    let loaded: Group | undefined;
    let atlas: Texture | undefined;
    let studio: ReturnType<PMREMGenerator["fromScene"]> | undefined;
    const shadow = contactTexture();

    function install(results: [PromiseSettledResult<Awaited<ReturnType<typeof fetchModel>>>, PromiseSettledResult<Texture>]) {
      const [sceneResult, imageResult] = results;
      if (sceneResult.status === "fulfilled") loaded = sceneResult.value.scene;
      if (imageResult.status === "fulfilled") atlas = imageResult.value;
      if (aborted.signal.aborted) { if (loaded) disposeModel(loaded); atlas?.dispose(); return; }
      if (!loaded || !atlas) { state.current.onLoss(); return; }
      try {
        const environment = new RoomEnvironment();
        const bake = new PMREMGenerator(gl);
        try { studio = bake.fromScene(environment, .04, .1, 50, { size: 64 }); }
        finally { environment.dispose(); bake.dispose(); }
        scene.environment = studio.texture;
        scene.environmentIntensity = .56;
        atlas.colorSpace = SRGBColorSpace;
        atlas.flipY = false;
        atlas.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
        loaded.traverse(object => {
          const mesh = object as Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const material = mesh.material as MeshStandardMaterial;
          if (material.name.startsWith("PACKAGING_ATLAS_")) { material.map = atlas!; material.needsUpdate = true; }
        });
        paper.current = loaded.getObjectByName("CopierOutput");
        gl.shadowMap.autoUpdate = false;
        refreshShadows(gl);
        setPatch(shadow);
        setModel(loaded);
        invalidate();
      } catch { state.current.onLoss(); }
    }

    void Promise.allSettled([fetchModel(aborted.signal), new TextureLoader().loadAsync(atlasUrl)]).then(install);
    return () => {
      aborted.abort();
      if (loaded) disposeModel(loaded);
      atlas?.dispose();
      shadow.dispose();
      if (studio && scene.environment === studio.texture) scene.environment = null;
      studio?.dispose();
    };
  }, [gl, scene, invalidate]);

  useEffect(() => {
    if (!(surface instanceof HTMLElement)) return;
    const move = (event: PointerEvent) => {
      if (paused || event.pointerType === "touch") return;
      const bounds = surface.getBoundingClientRect();
      aim.current.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
      invalidate();
    };
    const leave = () => { aim.current.set(0, 0); invalidate(); };
    surface.addEventListener("pointermove", move);
    surface.addEventListener("pointerleave", leave);
    invalidate();
    return () => {
      surface.removeEventListener("pointermove", move);
      surface.removeEventListener("pointerleave", leave);
    };
  }, [surface, invalidate, paused]);

  useEffect(() => {
    if (!controls.canvas) return;
    setDpr(controls.canvas);
    refreshShadows(gl);
    invalidate();
  }, [controls.canvas, gl, invalidate, setDpr]);

  useFrame(({ camera, size }, delta) => {
    if (!model) return;
    const view = camera as PerspectiveCamera;
    const fov = Math.max(28, MathUtils.radToDeg(2 * Math.atan(6.3 / (14.2 * size.width / size.height))));
    if (Math.abs(view.fov - fov) > .05) { view.fov = fov; view.updateProjectionMatrix(); }
    const targetX = 3.12 + aim.current.x * .46;
    const targetY = 5.49 + aim.current.y * .21;
    if (!paused) {
      const elapsed = Math.min(delta, .05);
      camera.position.x = MathUtils.damp(camera.position.x, targetX, 6, elapsed);
      camera.position.y = MathUtils.damp(camera.position.y, targetY, 6, elapsed);
      if (printTime.current < 1.5) {
        printTime.current += elapsed;
        if (paper.current) paper.current.position.z = 1.43 + MathUtils.smoothstep(printTime.current, .2, 1.5) * .27;
        if (!hasAnimated.current && printTime.current > .36 && delta > .055) {
          hasAnimated.current = true;
          setControls({ canvas: 1, shadows: 1 });
        }
      }
      if (Math.abs(camera.position.x - targetX) + Math.abs(camera.position.y - targetY) > .009 || printTime.current < 1.5) invalidate();
    }
    camera.lookAt(0, 1.28, 0);
    camera.updateMatrixWorld();
    for (const { id, position } of sceneSpots) {
      projection.set(position[0], position[1], position[2]).project(camera);
      onSpot(id, MathUtils.clamp((projection.x + 1) * 50, 5, 95), MathUtils.clamp((1 - projection.y) * 50, 6, 94));
    }
    if (!readyOnce.current) {
      refreshShadows(gl);
      readyOnce.current = true;
      state.current.onReady();
    }
  });

  const shade: ColorRepresentation = "#111914";
  return <>
    <hemisphereLight intensity={.37} color="#ffecd8" groundColor="#6e7b6d"/>
    <directionalLight color="#ffebd5" intensity={1.87} position={[-3.35, 7.4, 7.4]} castShadow
      shadow-mapSize={controls.shadows ? [512, 512] : [1024, 1024]} shadow-camera-left={-7.4} shadow-camera-right={7.4}
      shadow-camera-top={5.1} shadow-camera-bottom={-5.1} shadow-bias={-.00024} shadow-normalBias={.027}/>
    <directionalLight color="#d9ebeb" intensity={.51} position={[4, 3.8, -4]}/>
    {patch && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[.02, -.466, .05]}>
      <planeGeometry args={[13.7, 6.6]}/>
      <meshBasicMaterial map={patch} color="#c0cfbd" transparent depthWrite={false} toneMapped={false}/>
    </mesh>}
    {model && <primitive object={model} dispose={null}/>}
    {model && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -.465, 0]} receiveShadow>
      <planeGeometry args={[13.1, 6.2]}/><shadowMaterial color={shade} opacity={.17} depthWrite={false}/>
    </mesh>}
  </>;
}

export default function ThreeStore(props: SceneEvents) {
  const wrapper = useRef<HTMLDivElement>(null);
  const onLoss = useRef(props.onLoss);
  useEffect(() => { onLoss.current = props.onLoss; }, [props.onLoss]);
  useEffect(() => {
    const node = wrapper.current;
    const lost = (event: Event) => { event.preventDefault(); onLoss.current(); };
    node?.addEventListener("webglcontextlost", lost, true);
    return () => node?.removeEventListener("webglcontextlost", lost, true);
  }, []);
  return <div ref={wrapper} className="scene-canvas">
    <Canvas dpr={[1, 1.25]} shadows={{ type: PCFShadowMap }} frameloop="demand"
      gl={{ antialias: true, alpha: true, powerPreference: "low-power", toneMapping: ACESFilmicToneMapping, toneMappingExposure: .91 }}
      camera={{ position: [3.12, 5.49, 14.2], fov: 34, near: .1, far: 48 }}>
      <Diorama {...props}/>
    </Canvas>
  </div>;
}
