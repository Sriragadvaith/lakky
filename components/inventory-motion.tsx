"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { CirclePause, Play, RotateCcw } from "lucide-react";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

const StockroomCanvas = dynamic(() => import("./inventory-motion-canvas"), { ssr: false });

class MotionBoundary extends Component<{ onFailure: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function InventoryMotion() {
  const stage = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [motionAllowed, allowMotion] = useState(false);
  const [inView, setInView] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [run, setRun] = useState(0);
  const [ready, setReady] = useState(false);
  const [ended, setEnded] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onComplete = useCallback(() => { setPlaying(false); setEnded(true); }, []);
  const onFailure = useCallback(() => { setUnavailable(true); setPlaying(false); setReady(false); }, []);
  const start = useCallback(() => {
    if (!started.current) {
      try {
        const context = document.createElement("canvas").getContext("webgl2");
        if (!context) { onFailure(); return; }
        context.getExtension("WEBGL_lose_context")?.loseContext();
      } catch { onFailure(); return; }
    }
    started.current = true;
    setEnded(false);
    setPlaying(true);
    setRun(value => value + 1);
  }, [onFailure]);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => {
      allowMotion(!preference.matches);
      if (preference.matches) {
        setReady(false);
        setPlaying(false);
        setEnded(false);
        setRun(0);
      }
    };
    syncPreference();
    preference.addEventListener("change", syncPreference);

    let intersecting = false;
    const syncVisibility = () => setInView(intersecting && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      intersecting = entry.isIntersecting;
      syncVisibility();
    });
    if (stage.current) observer.observe(stage.current);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      preference.removeEventListener("change", syncPreference);
    };
  }, []);

  useEffect(() => {
    if (!motionAllowed || !inView || started.current || !matchMedia("(min-width: 1000px) and (pointer: fine)").matches) return;
    const device = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
    if (device.connection?.saveData || /2g|3g/.test(device.connection?.effectiveType ?? "") ||
        (device.deviceMemory && device.deviceMemory < 4)) return;
    const timer = window.setTimeout(() => {
      if (!started.current) start();
    }, 620);
    return () => window.clearTimeout(timer);
  }, [motionAllowed, inView, start]);

  const active = motionAllowed && run > 0 && !unavailable;
  const control = !run ? "Play 3D scene" : !ready ? "Loading 3D scene" : ended ? "Replay 3D scene" : playing ? "Pause 3D scene" : "Resume 3D scene";
  const ControlIcon = ended ? RotateCcw : playing && ready ? CirclePause : Play;
  return <div className="inv-motion" ref={stage}>
    <div className="inv-motion-art" aria-hidden="true">
      <Image className={active && ready ? "inv-motion-poster inv-motion-poster-hidden" : "inv-motion-poster"}
        src="/art/inventory-motion/stockroom.webp" alt="" fill unoptimized loading="eager"/>
      {active && <div className={ready ? "inv-motion-canvas inv-motion-ready" : "inv-motion-canvas"}>
        <MotionBoundary onFailure={onFailure}>
          <StockroomCanvas run={run} playing={playing && inView} onReady={onReady} onComplete={onComplete} onFailure={onFailure}/>
        </MotionBoundary>
      </div>}
    </div>
    {motionAllowed && !unavailable && <button className="inv-motion-button" type="button" title={control} aria-label={control}
      disabled={active && !ready} onClick={() => !run || ended ? start() : setPlaying(value => !value)}>
      <ControlIcon size={16} strokeWidth={1.7} aria-hidden/>
      <span>{!run ? "Play 3D" : !ready ? "Loading 3D" : ended ? "Replay" : playing ? "Pause" : "Resume"}</span>
    </button>}
    {unavailable && <span role="status" className="inv-sr-only">Showing the stockroom still image.</span>}
  </div>;
}
