"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowDownRight, ArrowRight, CalendarDays, Check, ChevronRight, ClipboardCheck, Database, LayoutDashboard, ListChecks, Package, PackageX, Plus, Printer, ShoppingBag, Wheat, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { inventoryDepartments, printDepartment, purchaseList, stockStatus, type InventoryAction, type InventorySnapshot, type StockItem } from "@/lib/inventory";
import { InventoryRegister, ItemEditor, type ItemChange, type StockFilter } from "./inventory-register";
import { InventoryPurchases } from "./inventory-purchases";
import { InventoryWeather } from "./inventory-weather";
import { InventoryMotion } from "./inventory-motion";
import { useHydrated } from "./store";

const views = {
  overview: { label: "Overview", title: "Inventory overview", description: "Check stock, verify today’s counts and plan your next purchase.", icon: LayoutDashboard },
  inventory: { label: "Stock register", title: "Stock register", description: "Count and update every product and pack in your shop.", icon: Package },
  daily: { label: "Daily check", title: "Daily stock check", description: "Work through the register and confirm the quantities you counted today.", icon: ClipboardCheck },
  purchase: { label: "Purchase list", title: "Purchase list", description: "Replenish out-of-stock and low-stock items to their target levels.", icon: ShoppingBag },
  printing: { label: "Print supplies", title: "Xerox & printing supplies", description: "Track the paper, toner, ink and finishing supplies used at the print counter.", icon: Printer }
} as const;
type View = keyof typeof views;
const viewUrl = (view: View) => view === "overview" ? "/" : `/?view=${view}`;
const isView = (value: string | null): value is View => value !== null && Object.hasOwn(views, value);
const prettyDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "UTC" });
type SaveResult = { error?: string; item?: StockItem; settings?: InventorySnapshot["settings"]; today?: string };

export function InventoryWorkspace({ initial }: { initial: InventorySnapshot }) {
  const query = useSearchParams();
  const requestedView = query.get("view");
  const view = isView(requestedView) ? requestedView : "overview";
  const page = views[view];
  const ready = useHydrated();
  const [snapshot, setSnapshot] = useState(initial);
  const [activeFilter, setActiveFilter] = useState<{ view: View; filter: StockFilter }>({ view: "overview", filter: "all" });
  const [editor, setEditor] = useState<StockItem | null | undefined>();
  const [pending, setPending] = useState(0);
  const [failure, setFailure] = useState("");
  const [saved, setSaved] = useState(false);
  const latest = useRef(initial);
  const operations = useRef(0);
  const generation = useRef(0);
  const queue = useRef(new Map<number, Promise<void>>());
  const filter = activeFilter.view === view ? activeFilter.filter : "all";

  useEffect(() => {
    const controller = new AbortController();
    const sync = async () => {
      if (operations.current || document.hidden) return;
      const observed = generation.current;
      try {
        const response = await fetch("/api/inventory", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const updated: InventorySnapshot = await response.json();
        if (!controller.signal.aborted && observed === generation.current) {
          latest.current = updated;
          setSnapshot(updated);
        }
      } catch {
        // The current register stays usable during a failed refresh.
      }
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    const timer = window.setInterval(sync, 2 * 60 * 1000);
    return () => {
      controller.abort();
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
      clearInterval(timer);
    };
  }, []);

  async function send(action: InventoryAction) {
    operations.current++;
    generation.current++;
    setPending(operations.current);
    try {
      const response = await fetch("/api/inventory", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action), keepalive: true
      });
      const result: SaveResult = await response.json();
      if (result.item || result.settings) {
        const next = { ...latest.current };
        if (result.item) {
          const item = result.item;
          next.items = [...next.items.filter(previous => previous.id !== item.id), item];
        }
        if (result.settings) next.settings = result.settings;
        if (result.today) next.today = result.today;
        latest.current = next;
        setSnapshot(next);
      }
      if (!response.ok) throw new Error(result.error ?? "The change could not be saved.");
      setSaved(true);
    } finally {
      operations.current--;
      setPending(operations.current);
    }
  }

  function changeItem(item: StockItem, change: ItemChange): Promise<void> {
    setFailure("");
    const previous = queue.current.get(item.id);
    const task = (previous ?? Promise.resolve()).then(async () => {
      const revision = previous ? latest.current.items.find(row => row.id === item.id)?.revision ?? item.revision : item.revision;
      await send({ ...change, id: item.id, revision });
    });
    queue.current.set(item.id, task);
    return task.catch((error: unknown) => {
      if (change.action !== "edit") setFailure(error instanceof Error ? error.message : "The quantity was not saved. Try again.");
      throw error;
    }).finally(() => {
      if (queue.current.get(item.id) === task) queue.current.delete(item.id);
    });
  }

  function navigate(event: MouseEvent<HTMLAnchorElement>, next: View, stockFilter: StockFilter = "all") {
    if (!ready || event.defaultPrevented || event.button !== 0 || event.shiftKey || event.metaKey || event.altKey || event.ctrlKey) return;
    event.preventDefault();
    setActiveFilter({ view: next, filter: stockFilter });
    if (next !== view) {
      window.history.pushState(null, "", viewUrl(next));
      window.scrollTo({ top: 0 });
    } else if (stockFilter !== "all") {
      document.getElementById("register-title")?.scrollIntoView({ block: "start" });
    }
  }

  const { items, today, settings } = snapshot;
  const missing = items.filter(item => stockStatus(item) === "missing").length;
  const low = items.filter(item => stockStatus(item) === "low").length;
  const counted = items.filter(item => item.quantity !== null).length;
  const checked = items.filter(item => item.verifiedOn === today).length;
  const printItems = items.filter(item => item.department === printDepartment);
  const purchaseCount = missing + low;
  const completion = Math.round(checked / Math.max(1, items.length) * 100);
  const metrics = view === "printing"
    ? [
      { label: "Print supply SKUs", value: printItems.length, icon: Printer, theme: "green", view: "printing", filter: "all" },
      { label: "Out of stock", value: printItems.filter(item => stockStatus(item) === "missing").length, icon: PackageX, theme: "red", view: "printing", filter: "missing" },
      { label: "Low stock", value: printItems.filter(item => stockStatus(item) === "low").length, icon: AlertTriangle, theme: "gold", view: "printing", filter: "low" },
      { label: "Uncounted", value: printItems.filter(item => item.quantity === null).length, icon: ClipboardCheck, theme: "blue", view: "printing", filter: "uncounted" }
    ] as const
    : [
      { label: "Tracked SKUs", value: items.length, icon: Package, theme: "green", view: "inventory", filter: "all" },
      { label: "Out of stock", value: missing, icon: PackageX, theme: "red", view: "inventory", filter: "missing" },
      { label: "Low stock", value: low, icon: AlertTriangle, theme: "gold", view: "inventory", filter: "low" },
      { label: "Checked today", value: `${checked}/${items.length}`, icon: ClipboardCheck, theme: "blue", view: "daily", filter: "checked" }
    ] as const;

  const register = view === "purchase" ? null : <InventoryRegister key={view} items={items} today={today} mode={view} filter={filter}
    onFilter={next => setActiveFilter({ view, filter: next })} ready={ready} onChange={changeItem} onEdit={setEditor}/>;

  return <div className="inv-app">
    <a href="#inventory-content" className="inv-skip">Skip to inventory</a>
    <aside className="inv-sidebar">
      <Link prefetch={false} href="/" className="inv-brand" onClick={event => navigate(event, "overview")}>
        <span className="inv-mark"><Wheat size={26} strokeWidth={1.45} aria-hidden/></span>
        <span><strong>Lakky Shop Ledger</strong><small>Private inventory</small></span>
      </Link>
      <nav aria-label="Workspace" className="inv-nav">
        {(Object.keys(views) as View[]).map(next => {
          const Icon = views[next].icon;
          return <a href={viewUrl(next)} key={next} onClick={event => navigate(event, next)} aria-current={view === next ? "page" : undefined}>
            <Icon size={19} strokeWidth={1.7} aria-hidden/><span>{views[next].label}</span>
            {next === "purchase" && purchaseCount > 0 && <span className="inv-nav-count" aria-label={`${purchaseCount} items to buy`}>{purchaseCount}</span>}
          </a>;
        })}
      </nav>
      <div className="inv-sidebar-footer"><Database size={17} strokeWidth={1.75} aria-hidden/><div><strong>Local workspace</strong><span>Stored on this computer</span></div></div>
    </aside>
    <div className="inv-shell">
      <header className="inv-topbar">
        <span className="inv-breadcrumb">Workspace <ChevronRight size={15} aria-hidden/> <strong>{page.label}</strong></span>
        <span className="inv-date"><CalendarDays size={17} aria-hidden/>{prettyDate.format(new Date(`${today}T12:00:00Z`))}</span>
      </header>
      <main id="inventory-content" className="inv-content" tabIndex={-1}>
        <section className={view === "overview" ? "inv-page-header inv-overview-hero" : "inv-page-header"}>
          <div className={view === "overview" ? "inv-overview-copy" : "inv-page-heading"}>
            <div><h1>{page.title}</h1><p>{page.description}</p></div>
            <div className="inv-page-actions">
              <button type="button" className="inv-button inv-primary" disabled={!ready} onClick={() => setEditor(null)}><Plus size={18} aria-hidden/> Add item</button>
              <span className="inv-save-state" role="status"><Check size={16} aria-hidden/>{pending ? "Saving…" : saved ? "Saved locally" : "Autosave on"}</span>
            </div>
          </div>
          {view === "overview" && <InventoryMotion/>}
        </section>
        {failure && <div className="inv-error inv-save-error" role="alert">
          <span>{failure}</span><button type="button" className="inv-icon-button" aria-label="Dismiss save error" onClick={() => setFailure("")}><X size={16}/></button>
        </div>}

        {(view === "overview" || view === "printing") && <section className="inv-metrics" aria-label="Stock summary">
          {metrics.map(metric => <a key={metric.label} className="inv-card inv-metric" href={viewUrl(metric.view)}
            onClick={event => navigate(event, metric.view, metric.filter)}>
            <div><span className={`inv-metric-icon inv-tone-${metric.theme}`}><metric.icon size={19} strokeWidth={1.75}/></span>
              <ArrowDownRight className="inv-metric-arrow" size={16} aria-hidden/></div>
            <span>{metric.label}</span><strong>{metric.value}</strong>
          </a>)}
        </section>}

        {view === "overview" ? <div className="inv-columns">
          {register}
          <aside className="inv-side-stack">
            <section className="inv-card inv-daily-card">
              <header><div className="inv-side-icon"><ListChecks size={19}/></div><h2>Daily check</h2></header>
              <div className="inv-progress-caption"><span>{checked} of {items.length} verified</span><strong>{completion}%</strong></div>
              <progress value={checked} max={Math.max(1, items.length)} aria-label="Daily verification progress"/>
              <a className="inv-side-link" href={viewUrl("daily")} onClick={event => navigate(event, "daily", "unchecked")}>Open checklist <ArrowRight size={16}/></a>
            </section>
            <InventoryWeather location={settings.weatherLocation} ready={ready} onSave={location => send({ action: "location", location })}/>
            <section className="inv-card inv-reorder-card">
              <header><div className="inv-side-icon"><ShoppingBag size={19}/></div><h2>Purchase list</h2></header>
              <p>{purchaseCount ? `${purchaseCount} ${purchaseCount === 1 ? "item needs" : "items need"} replenishing.` : "Reorder quantities appear as you count stock."}</p>
              {!!purchaseCount && <span className="inv-reorder-total">{purchaseList(items).reduce((sum, item) => sum + item.buy, 0)} packs to buy</span>}
              <a className="inv-side-link" href={viewUrl("purchase")} onClick={event => navigate(event, "purchase")}>View purchase list <ArrowRight size={16}/></a>
            </section>
          </aside>
        </div> : view === "purchase" ? <InventoryPurchases items={items} today={today} supplierPhone={settings.supplierPhone}
          ready={ready} onSave={phone => send({ action: "supplier", phone })}/>
          : <>
            {view === "daily" && <section className="inv-card inv-day-banner" aria-label="Daily verification totals">
              <div><h2>{checked} of {items.length} verified today</h2><p>{items.length - counted} items have never been counted.</p></div>
              <progress value={checked} max={Math.max(1, items.length)} aria-label="Daily verification progress"/>
            </section>}
            {register}
          </>}
      </main>
    </div>
    {editor !== undefined && <ItemEditor item={editor} onClose={() => setEditor(undefined)}
      department={view === "printing" ? printDepartment : inventoryDepartments[0].id}
      onSave={(details, quantity) => editor ? changeItem(editor, { action: "edit", details }) : send({ action: "create", details, quantity })}/>}
  </div>;
}
