"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Box, ChevronRight, Pause, Play, X } from "lucide-react";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { departmentFor } from "@/lib/departments";
import { sceneSpots, type SpotId } from "@/lib/scene-spots";
import { useStore } from "./store";

const Scene = dynamic(() => import("./three-store"), { ssr: false });
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function Hero() {
  const { settings, lang, t } = useStore();
  const [supported, setSupported] = useState(false);
  const [requested, setRequested] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const startControl = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const projectSpot = useCallback((id: SpotId, x: number, y: number) => {
    ref.current?.style.setProperty(`--spot-${id}-x`, `${x}%`);
    ref.current?.style.setProperty(`--spot-${id}-y`, `${y}%`);
  }, []);
  useEffect(() => {
    if (!requested && restoreFocus.current) {
      restoreFocus.current = false;
      startControl.current?.focus();
    }
  }, [requested]);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const viewport = matchMedia("(min-width: 760px)");
    const device = navigator as Navigator & { connection?: EventTarget & { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
    const showPoster = () => { setSupported(false); setRequested(false); setReady(false); setPaused(false); };
    const check = () => {
      if (motion.matches || !viewport.matches || device.connection?.saveData ||
        ["slow-2g", "2g", "3g"].includes(device.connection?.effectiveType ?? "") ||
        (device.deviceMemory && device.deviceMemory < 4)) { showPoster(); return; }
      try {
        const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
        if (gl) setSupported(true);
        else showPoster();
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
      } catch { showPoster(); }
    };
    const observer = new IntersectionObserver(entries => setVisible(entries[0].isIntersecting && !document.hidden));
    const node = ref.current;
    if (node) observer.observe(node);
    const visibility = () => {
      const bounds = node?.getBoundingClientRect();
      setVisible(Boolean(!document.hidden && bounds && bounds.bottom > 0 && bounds.top < innerHeight));
    };
    check();
    motion.addEventListener("change", check);
    viewport.addEventListener("change", check);
    device.connection?.addEventListener("change", check);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", check);
      viewport.removeEventListener("change", check);
      device.connection?.removeEventListener("change", check);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  const active = requested && supported;
  const [line1, line2] = settings.headline[lang].split("|", 2);
  function stopScene() { setRequested(false); setReady(false); setPaused(false); }
  return <section className="hero">
    <div className="wrap hero-inner">
      <div className="hero-copy">
        <p className="hero-kicker"><span/>{t("subtitle")}</p>
        <h1>{line1}{line2 && <em>{line2}</em>}</h1>
        <p className="hero-description">{settings.subhead[lang]}</p>
        <div className="hero-actions"><Link href="/shop" className="button gold">{t("exploreProducts")}</Link>
          <Link href="/services" className="button outline-light">{t("exploreServices")}</Link></div>
        <Link href="/contact" className="hero-contact">{t("contactStore")} <ChevronRight size={15}/></Link>
      </div>
      <div className="hero-visual" ref={ref}>
        <picture><source media="(max-width: 759px)" srcSet="/art/showroom/poster-mobile-v2.webp"/>
          <Image className={active && ready ? "hero-poster subdued" : "hero-poster"} src="/art/showroom/poster-v2.webp" alt={t("posterAlt")}
            fill loading="eager" fetchPriority="high" unoptimized sizes="(min-width: 1280px) 760px, (min-width: 760px) 57vw, 100vw"/>
        </picture>
        {active && <div className={ready ? "live-scene ready" : "live-scene"} aria-hidden="true">
          <SceneBoundary onError={() => { stopScene(); setSupported(false); }}><Scene paused={paused || !visible}
            onReady={() => setReady(true)} onSpot={projectSpot} onLoss={() => { stopScene(); setSupported(false); }}/></SceneBoundary>
        </div>}
        {active && ready && <p className="showroom-disclosure">{t("illustrativeShowroom")}</p>}
        {active && ready && <div className="scene-hotspots">{sceneSpots.map(({ id, href }) => {
          const department = departmentFor(id);
          const label = department?.short[lang] ?? t(id === "printing" ? "printing" : "online");
          return <Link key={id} href={href} className="hotspot" style={{ left: `var(--spot-${id}-x)`, top: `var(--spot-${id}-y)` }} aria-label={label}>
            <span aria-hidden="true">+</span><small aria-hidden="true">{label}</small></Link>;
        })}</div>}
        {supported && <div className="scene-controls">
          {!active ? <button ref={startControl} type="button" className="scene-button" onClick={() => setRequested(true)}><Box size={16}/>{t("enable3d")}</button>
            : <><button className="scene-button" type="button" onClick={() => setPaused(!paused)} disabled={!ready}>
              {paused ? <Play size={15}/> : <Pause size={15}/>} {t(ready ? paused ? "play3d" : "pause3d" : "loadScene")}</button>
              <button className="scene-button scene-close" type="button" aria-label={t("close3d")} onClick={() => { restoreFocus.current = true; stopScene(); }}><X size={16}/></button></>}
        </div>}
      </div>
    </div>
  </section>;
}
