"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Download, Plus, Save, ShieldCheck } from "lucide-react";
import { adminActionSchema, adminSections, exportInventory, importInventory, validateBatch, type AdminData, type AdminSection } from "@/lib/admin";
import { matches, nextOrderStatuses, nextRequestStatuses, posterOptions, rupees } from "@/lib/business";
import { departments } from "@/lib/departments";
import { posterPapers, posterSizes, type Order, type OrderStatus, type Product, type Rates, type RequestStatus, type Service, type ServiceRequest, type Settings, type Variant } from "@/lib/model";
import { useHydrated, useStore } from "./store";
import { z } from "zod";

type Action = z.infer<typeof adminActionSchema>;
type SaveAction = (action: Action) => Promise<boolean>;
const sectionNames = {
  dashboard: ["Dashboard", "డ్యాష్‌బోర్డ్"], products: ["Products", "ఉత్పత్తులు"], inventory: ["Inventory", "నిల్వ"],
  orders: ["Orders", "ఆర్డర్లు"], printing: ["Printing requests", "ప్రింటింగ్ అభ్యర్థనలు"],
  services: ["Service enquiries", "సేవా విచారణలు"], settings: ["Settings", "సెట్టింగులు"]
} as const;
const statusNames = {
  requested: ["Requested", "అభ్యర్థించారు"], confirmed: ["Confirmed", "నిర్ధారించారు"], preparing: ["Preparing", "సిద్ధం చేస్తున్నారు"],
  ready: ["Ready for pickup", "తీసుకోవడానికి సిద్ధం"], "out-for-delivery": ["Out for delivery", "డెలివరీకి బయలుదేరింది"],
  completed: ["Completed", "పూర్తయింది"], cancelled: ["Cancelled", "రద్దు అయింది"], reviewing: ["Reviewing", "పరిశీలనలో ఉంది"]
} as const;
const messages: Record<string, [string, string]> = {
  saved: ["Saved.", "సేవ్ అయింది."], validation: ["Check required fields, values and SKU formats.", "అవసరమైన ఫీల్డ్‌లు, విలువలు, ఎస్‌కేయూ ఆకృతులను తనిఖీ చేయండి."],
  forbidden: ["Staff access is required.", "సిబ్బంది ప్రవేశం అవసరం."], duplicateSku: ["A SKU or barcode is already assigned.", "ఎస్‌కేయూ లేదా బార్‌కోడ్ ఇప్పటికే వాడుకలో ఉంది."],
  saveFailed: ["Couldn’t save the change. Check the values and try again.", "మార్పును సేవ్ చేయలేకపోయాము. విలువలను తనిఖీ చేసి మళ్లీ ప్రయత్నించండి."],
  staleInventory: ["Stock changed while you were editing. Reload and review the latest values.", "మార్చే సమయంలో నిల్వ మారింది. తాజా విలువలను చూడటానికి రీలోడ్ చేయండి."],
  invalidLogin: ["Sign-in failed. Check your staff credentials.", "సైన్ ఇన్ కాలేదు. సిబ్బంది వివరాలను తనిఖీ చేయండి."],
  fileInvalid: ["Choose a JPEG, PNG or WebP image up to 3 MB.", "3 ఎంబీ వరకు JPEG, PNG లేదా WebP చిత్రాన్ని ఎంచుకోండి."],
  rateLimit: ["Too many attempts. Please wait a few minutes.", "చాలా ప్రయత్నాలు జరిగాయి. కొద్ది నిమిషాలు వేచి ఉండండి."]
};
const memberKey = "smart-store-demo-staff";
const immutableSubscription = () => () => {};
const emptyVariant: Variant = { sku: "", size: "", price: 0, stock: 0, lowStock: 5, active: true };
const emptyProduct: Product = { id: "", department: "groceries", subcategory: "", name: { en: "", te: "" }, brand: "", aliases: [], variants: [emptyVariant], active: true, featured: false };
const emptyService: Service = { id: "", name: { en: "", te: "" }, description: { en: "", te: "" }, requires: { en: "", te: "" }, group: "online", active: false, price: 0 };
function useStaffText() {
  const { lang } = useStore();
  const index = lang === "te" ? 1 : 0;
  return {
    label: (en: string, te: string) => index ? te : en,
    sectionTitle: (section: AdminSection) => sectionNames[section][index],
    status: (status: OrderStatus | RequestStatus) => statusNames[status][index],
    message: (code: string) => messages[code]?.[index]
  };
}

export function AdminLogin({ demo }: { demo: boolean }) {
  const hydrated = useHydrated();
  const { label, message } = useStaffText();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (demo) { sessionStorage.setItem(memberKey, "yes"); router.replace("/admin"); return; }
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/staff", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", email: form.get("email"), password: form.get("password") }) });
      if (response.ok) { router.replace("/admin"); router.refresh(); }
      else setError((await response.json()).error);
    } catch { setError("invalidLogin"); }
    finally { setBusy(false); }
  }
  return <div className="wrap page-space"><div className="page-heading"><h1>{label("Staff sign-in", "సిబ్బంది సైన్ ఇన్")}</h1></div>
    <form method="post" className="panel form-section" style={{ maxWidth: 510 }} onSubmit={login}>
      <ShieldCheck size={24}/>
      {demo ? <p className="callout">{label("Demo staff access. Changes stay in this browser.", "నమూనా సిబ్బంది ప్రవేశం. మార్పులు ఈ బ్రౌజర్‌లో ఉంటాయి.")}</p> :
        <><label>{label("Email", "ఇమెయిల్")}<input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
          <label>{label("Password", "పాస్‌వర్డ్")}<input name="password" type="password" autoComplete="current-password" required maxLength={256}/></label></>}
      {error && <p className="form-error" role="alert">{message(error) ?? message("invalidLogin")}</p>}
      <button className="button primary" disabled={!hydrated || busy} type="submit">{demo ? label("Open demo staff area", "నమూనా సిబ్బంది విభాగాన్ని తెరవండి") : label("Sign in", "సైన్ ఇన్")}</button>
    </form></div>;
}

export function StaffPage({ section, live }: { section: AdminSection; live: AdminData }) {
  const store = useStore();
  const { label, sectionTitle, message } = useStaffText();
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoEntered, setDemoEntered] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const demoSession = useSyncExternalStore(immutableSubscription, () => store.demo && sessionStorage.getItem(memberKey) === "yes", () => false);
  const demoAdmitted = demoEntered || demoSession;
  const data: AdminData = store.demo ? { products: store.products, orders: store.changes.orders, requests: store.changes.requests, services: store.services } : live;
  function saveDemo(action: Action) {
    switch (action.action) {
      case "products": {
        if (!validateBatch(action.items, data.products)) { setNotice("duplicateSku"); return false; }
        return store.editDemo({ products: [...data.products.filter(item => !action.items.some(changed => item.id === changed.id)), ...action.items] });
      }
      case "settings": return store.editDemo({ settings: { ...action.item, phone: "", whatsapp: "", uploads: false } });
      case "rates": return store.editDemo({ rates: action.item });
      case "service": return store.editDemo({ services: [...data.services.filter(item => item.id !== action.item.id), action.item] });
      case "order": return store.demoOrderStatus(action.ref, action.status);
      case "request": return store.demoRequestStatus(action.ref, action.status, action.charge);
    }
  }
  async function save(action: Action) {
    const parsed = adminActionSchema.safeParse(action);
    if (!parsed.success) { setNotice("validation"); return false; }
    setBusy(true); setNotice("");
    try {
      if (store.demo) {
        if (!saveDemo(parsed.data)) return false;
      } else {
        const response = await fetch("/api/staff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data) });
        if (!response.ok) { setNotice((await response.json()).error ?? "saveFailed"); return false; }
        router.refresh();
      }
      setNotice("saved"); return true;
    } catch { setNotice("saveFailed"); return false; }
    finally { setBusy(false); }
  }
  async function signOut() {
    if (store.demo) {
      sessionStorage.removeItem(memberKey); setDemoEntered(false); setSignedOut(true);
    } else {
      try {
        const response = await fetch("/api/staff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) });
        if (!response.ok) { setNotice("saveFailed"); return; }
      } catch { setNotice("saveFailed"); return; }
    }
    router.replace("/admin/login"); router.refresh();
  }
  if (store.demo && (!demoAdmitted || signedOut)) return <div className="wrap page-space"><div className="panel form-section" style={{ maxWidth: 520 }}>
    <h1>{label("Staff area", "సిబ్బంది విభాగం")}</h1><p>{label("Demo staff access. Changes stay in this browser.", "నమూనా సిబ్బంది ప్రవేశం. మార్పులు ఈ బ్రౌజర్‌లో ఉంటాయి.")}</p>
    <button className="button primary" type="button" onClick={() => { sessionStorage.setItem(memberKey, "yes"); setDemoEntered(true); setSignedOut(false); }}>
      {label("Open demo staff area", "నమూనా సిబ్బంది విభాగాన్ని తెరవండి")}</button></div></div>;
  return <div className="wrap page-space admin-page">
    <div className="admin-head"><h1>{sectionTitle(section)}</h1><button className="button secondary" onClick={signOut}>{label("Sign out", "సైన్ అవుట్")}</button></div>
    {store.demo && <p className="plain">{label("Demo staff area · sample records in this browser", "నమూనా సిబ్బంది విభాగం · ఈ బ్రౌజర్‌లో నమూనా రికార్డులు")}</p>}
    <nav className="admin-nav" aria-label={store.t("staff")}>{adminSections.map(item => <Link key={item}
      href={item === "dashboard" ? "/admin" : `/admin/${item}`} aria-current={item === section ? "page" : undefined}>{sectionTitle(item)}</Link>)}</nav>
    <div className={notice && notice !== "saved" ? "form-error admin-status" : "admin-status"} role="status">
      {notice ? message(notice) ?? notice : ""}
    </div>
    {section === "dashboard" && <Dashboard data={data}/>}
    {(section === "products" || section === "inventory") && <Inventory key={section} data={data.products} inventoryOnly={section === "inventory"} save={save} busy={busy} notice={setNotice}/>}
    {section === "orders" && <Orders orders={data.orders} save={save} busy={busy}/>}
    {(section === "printing" || section === "services") && <>
      <Requests requests={data.requests.filter(item => item.group === (section === "printing" ? "printing" : "online"))}
        services={data.services} save={save} busy={busy} notice={setNotice}/>
      {section === "printing" && <RatesEditor key={JSON.stringify(store.rates)} rates={store.rates} save={save} busy={busy}/>}
      {section === "services" && <ServiceSettings services={data.services.filter(service => service.group === "online")} save={save} busy={busy}/>}
    </>}
    {section === "settings" && <>
      <SettingsEditor key={JSON.stringify(store.settings)} settings={store.settings} save={save} busy={busy}/>
      <RatesEditor key={JSON.stringify(store.rates)} rates={store.rates} save={save} busy={busy}/>
      <ServiceSettings services={data.services} save={save} busy={busy}/>
    </>}
  </div>;
}

function Dashboard({ data }: { data: AdminData }) {
  const { label } = useStaffText();
  const { lang } = useStore();
  const [days, setDays] = useState(7);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days + 1); cutoff.setHours(0, 0, 0, 0);
  const orders = data.orders.filter(item => new Date(item.createdAt) >= cutoff);
  const requests = data.requests.filter(item => new Date(item.createdAt) >= cutoff);
  const completed = orders.filter(item => item.status === "completed");
  const popularity = new Map<string, number>();
  for (const order of completed) for (const line of order.lines) popularity.set(line.name, (popularity.get(line.name) ?? 0) + line.quantity);
  const popular = [...popularity.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const low = data.products.filter(p => p.active).flatMap(p => p.variants.filter(v => v.active && v.stock <= v.lowStock)
    .map(v => ({ key: v.sku, name: p.name[lang], size: v.size, stock: v.stock })));
  return <>
    <label style={{ maxWidth: 240, marginBottom: 12 }}>{label("Report period", "నివేదిక కాలం")}<select value={days} onChange={event => setDays(Number(event.target.value))}>
      <option value={1}>{label("Today", "ఈ రోజు")}</option><option value={7}>{label("Last 7 days", "గత 7 రోజులు")}</option>
      <option value={30}>{label("Last 30 days", "గత 30 రోజులు")}</option></select></label>
    <div className="dashboard-grid">{[
      [label("Orders", "ఆర్డర్లు"), orders.length], [label("Completed sales", "పూర్తయిన అమ్మకాలు"), rupees(completed.reduce((sum, order) => sum + order.total, 0), lang)],
      [label("Low-stock packs", "తక్కువ నిల్వ ప్యాక్‌లు"), low.length],
      [label("Printing requests", "ప్రింటింగ్ అభ్యర్థనలు"), requests.filter(item => item.group === "printing").length],
      [label("Digital enquiries", "డిజిటల్ విచారణలు"), requests.filter(item => item.group === "online").length]
    ].map(([name, value]) => <div className="panel" key={name}><span>{name}</span><strong>{value}</strong></div>)}</div>
    <div className="panel"><h2>{label("Popular products", "ఎక్కువగా అమ్ముడైన ఉత్పత్తులు")}</h2>
      {popular.length ? <ul>{popular.map(([name, sold]) => <li key={name}>{name} · {sold}</li>)}</ul> : <p>{label("Completed sales will appear here.", "పూర్తయిన అమ్మకాలు ఇక్కడ కనిపిస్తాయి.")}</p>}</div>
    <div className="panel"><h2>{label("Low-stock items", "తక్కువ నిల్వ వస్తువులు")}</h2>
      {low.length ? <div className="table-scroll" tabIndex={0} role="region" aria-label={label("Low-stock product table", "తక్కువ నిల్వ ఉన్న ఉత్పత్తుల పట్టిక")}><table><thead><tr><th>{label("Product", "ఉత్పత్తి")}</th><th>SKU</th><th>{label("Pack", "ప్యాక్")}</th><th>{label("Stock", "నిల్వ")}</th></tr></thead>
        <tbody>{low.map(item => <tr key={item.key}><td>{item.name}</td><td>{item.key}</td><td>{item.size}</td><td>{item.stock}</td></tr>)}</tbody></table></div> :
        <p>{label("No low-stock items.", "తక్కువ నిల్వ వస్తువులు లేవు.")}</p>}</div>
  </>;
}

function Inventory({ data, inventoryOnly, save, busy, notice }: { data: Product[]; inventoryOnly: boolean; save: SaveAction; busy: boolean; notice: (value: string) => void }) {
  const { label } = useStaffText();
  const { lang } = useStore();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [limit, setLimit] = useState(30);
  const shown = data.filter(item => matches(query, item.name.en, item.name.te, item.brand, ...item.variants.map(v => v.sku)));
  async function importFile(file: File) {
    try {
      if (file.size > 512000) throw new Error("Choose a CSV up to 500 KB.");
      const items = importInventory(await file.text()).map(item => {
        const current = data.find(row => row.id === item.id);
        return current ? { ...current, ...item, aliases: current.aliases, updatedAt: current.updatedAt,
          variants: [...item.variants, ...current.variants.filter(variant => !item.variants.some(v => v.sku === variant.sku))] } : item;
      });
      await save({ action: "products", items });
    } catch (error) { notice(error instanceof Error ? error.message : "saveFailed"); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob(["\uFEFF", exportInventory(data)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "inventory.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="panel">
    <label>{label("Search by product, brand or SKU", "ఉత్పత్తి, బ్రాండ్ లేదా ఎస్‌కేయూ ద్వారా వెతకండి")}<input type="search" value={query}
      onChange={event => { setQuery(event.target.value); setLimit(30); }}/></label>
    <div className="admin-actions">
      {!inventoryOnly && <button className="button primary" type="button" onClick={() => setAdding(!adding)}><Plus size={17}/>{label("Add product", "ఉత్పత్తిని జోడించండి")}</button>}
      <button className="button secondary" type="button" onClick={download}><Download size={17}/>{label("Export CSV", "CSV ఎగుమతి")}</button>
      <label>{label("Import CSV", "CSV దిగుమతి")}<input type="file" accept=".csv,text/csv" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0]; if (file) void importFile(file); event.currentTarget.value = "";
      }}/></label>
    </div>
    {adding && <ProductEditor initial={emptyProduct} save={async action => { const done = await save(action); if (done) setAdding(false); return done; }} busy={busy} notice={notice}/>}
    <div className="admin-list">{shown.slice(0, limit).map(item => <details className="admin-item" key={item.id}>
      <summary>{item.name[lang]} · {item.brand} · {item.variants.map(v => v.stock).reduce((a, b) => a + b, 0)} {label("in stock", "నిల్వలో")} {!item.active && ` · ${label("Archived", "ఆర్కైవ్")}`}</summary>
      <ProductEditor key={JSON.stringify(item)} initial={item} inventoryOnly={inventoryOnly} save={save} busy={busy} notice={notice}/>
    </details>)}</div>
    {shown.length > limit && <button className="button secondary more-button" onClick={() => setLimit(limit + 30)}>{label("Show more", "మరిన్ని చూడండి")}</button>}
  </div>;
}

function ProductEditor({ initial, inventoryOnly, save, busy, notice }: { initial: Product; inventoryOnly?: boolean; save: SaveAction; busy: boolean; notice: (value: string) => void }) {
  const { label } = useStaffText();
  const { lang, demo } = useStore();
  const [item, setItem] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const update = (patch: Partial<Product>) => setItem(current => ({ ...current, ...patch }));
  const updatePack = (index: number, patch: Partial<Variant>) => setItem(current => ({ ...current, variants: current.variants.map((v, i) => i === index ? { ...v, ...patch } : v) }));
  async function upload(file: File) {
    setUploading(true);
    try {
      const data = new FormData(); data.set("image", file);
      const response = await fetch("/api/staff/files", { method: "POST", body: data });
      const result = await response.json();
      if (response.ok) update({ image: result.url });
      else notice(result.error);
    } catch { notice("saveFailed"); }
    finally { setUploading(false); }
  }
  return <form method="post" className="form-section" onSubmit={event => {
    event.preventDefault();
    const description = item.description && (item.description.en.trim() || item.description.te.trim()) ? item.description : undefined;
    void save({ action: "products", items: [{ ...item, description, aliases: item.aliases.map(alias => alias.trim()).filter(Boolean),
      variants: item.variants.map(v => ({ ...v, sku: v.sku.trim().toUpperCase() })) }] });
  }}>
    {!inventoryOnly && <>
      <div className="form-row">
        <Text name={label("Product URL ID", "ఉత్పత్తి URL ఐడీ")} value={item.id} set={value => update({ id: value })} readOnly={!!initial.id} required/>
        <label>{label("Department", "విభాగం")}<select value={item.department} onChange={event => update({ department: event.target.value })}>
          {departments.map(dept => <option key={dept.id} value={dept.id}>{dept.name[lang]}</option>)}</select></label>
        <Text name={label("English product name", "ఆంగ్ల ఉత్పత్తి పేరు")} value={item.name.en} set={value => update({ name: { ...item.name, en: value } })} required/>
        <Text name={label("Telugu product name", "తెలుగు ఉత్పత్తి పేరు")} value={item.name.te} set={value => update({ name: { ...item.name, te: value } })} required/>
        <Text name={label("Brand", "బ్రాండ్")} value={item.brand} set={value => update({ brand: value })} required/>
        <Text name={label("Category", "వర్గం")} value={item.subcategory} set={value => update({ subcategory: value })} required/>
        <Text name={label("English description", "ఆంగ్ల వివరణ")} value={item.description?.en ?? ""} set={value => update({ description: { en: value, te: item.description?.te ?? "" } })}/>
        <Text name={label("Telugu description", "తెలుగు వివరణ")} value={item.description?.te ?? ""} set={value => update({ description: { en: item.description?.en ?? "", te: value } })}/>
        <Text name={label("Photo URL", "చిత్రం URL")} value={item.image ?? ""} set={value => update({ image: value })}/>
        <Text name={label("Search aliases, separated by commas", "కామాలతో వేరుచేసిన శోధన పదాలు")} value={item.aliases.join(",")} set={value => update({ aliases: value.split(",") })}/>
      </div>
      {!demo && <label>{label("Upload a product photo", "ఉత్పత్తి చిత్రాన్ని అప్‌లోడ్ చేయండి")}<input type="file" accept=".jpg,.jpeg,.png,.webp" disabled={uploading}
        onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void upload(file); }}/></label>}
      <Check name={label("Active on storefront", "దుకాణంలో చూపించండి")} value={item.active} set={value => update({ active: value })}/>
      <Check name={label("Featured product", "ప్రత్యేక ఉత్పత్తి")} value={item.featured} set={value => update({ featured: value })}/>
    </>}
    {item.variants.map((variant, index) => <fieldset key={index}>
      <legend>{label("Pack", "ప్యాక్")} {index + 1}{variant.size ? ` · ${variant.size}` : ""}</legend>
      <div className="form-row">
        {!inventoryOnly && <>
          <Text name="SKU" value={variant.sku} set={value => updatePack(index, { sku: value })} required readOnly={!!initial.variants[index]?.sku}/>
          <Text name={label("Barcode", "బార్‌కోడ్")} value={variant.barcode ?? ""} set={value => updatePack(index, { barcode: value })}/>
          <Text name={label("Pack size", "ప్యాక్ పరిమాణం")} value={variant.size} set={value => updatePack(index, { size: value })} required/>
          <NumberField name={label("Selling price (paise)", "అమ్మకం ధర (పైసలు)")} value={variant.price} set={value => updatePack(index, { price: value ?? 0 })} required/>
          <NumberField name={label("Verified MRP (paise)", "ధృవీకరించిన MRP (పైసలు)")} value={variant.mrp} set={value => updatePack(index, { mrp: value })}/>
        </>}
        <NumberField name={label("Stock", "నిల్వ")} value={variant.stock} set={value => updatePack(index, { stock: value ?? 0 })} required/>
        <NumberField name={label("Low-stock threshold", "తక్కువ నిల్వ పరిమితి")} value={variant.lowStock} set={value => updatePack(index, { lowStock: value ?? 0 })} required/>
      </div>
      <Check name={label("Pack available for listing", "జాబితాలో ప్యాక్ అందుబాటులో ఉంది")} value={variant.active} set={value => updatePack(index, { active: value })}/>
      {!inventoryOnly && !initial.variants[index]?.sku && item.variants.length > 1 && <button className="text-button" type="button"
        onClick={() => update({ variants: item.variants.filter((_, i) => i !== index) })}>{label("Remove unsaved pack", "సేవ్ చేయని ప్యాక్‌ను తొలగించండి")}</button>}
    </fieldset>)}
    <div className="admin-actions">
      {!inventoryOnly && <button className="button secondary" type="button" onClick={() => update({ variants: [...item.variants, emptyVariant] })} disabled={item.variants.length >= 40}><Plus size={16}/>{label("Add pack", "ప్యాక్ జోడించండి")}</button>}
      <SaveButton busy={busy || uploading}/>
    </div>
  </form>;
}

function Orders({ orders, save, busy }: { orders: Order[]; save: SaveAction; busy: boolean }) {
  const { status, label } = useStaffText();
  const { lang, t } = useStore();
  return <RecordList records={orders} empty={label("No order requests yet.", "ఇంకా ఆర్డర్ అభ్యర్థనలు లేవు.")} render={order => <>
    <summary>{order.reference} · {status(order.status)} · {rupees(order.total, lang)}</summary>
    <div className="form-section">
      <p>{new Date(order.createdAt).toLocaleString(lang === "te" ? "te-IN" : "en-IN", { timeZone: "Asia/Kolkata" })} · {t(order.method === "pickup" ? "pickup" : "delivery")}</p>
      {order.name && <p>{order.name} · {order.phone}</p>}{order.address && <p>{order.address}</p>}{order.notes && <p>{order.notes}</p>}
      <ul>{order.lines.map(line => <li key={line.sku}>{line.quantity} × {line.name} · {line.size} · {rupees(line.price, lang)}</li>)}</ul>
      <p>{t("subtotal")} {rupees(order.subtotal, lang)} · {t("deliveryFee")} {rupees(order.fee, lang)}</p>
      <div className="admin-actions">{nextOrderStatuses(order.status, order.method).map(value => <button type="button" key={value} className="button secondary" disabled={busy}
        onClick={() => void save({ action: "order", ref: order.reference, status: value })}>{status(value)}</button>)}</div>
    </div>
  </>}/>;
}
function Requests({ requests, services, save, busy, notice }: { requests: ServiceRequest[]; services: Service[]; save: SaveAction; busy: boolean; notice: (value: string) => void }) {
  const { label, status } = useStaffText();
  const { t, lang } = useStore();
  const router = useRouter();
  async function remove(reference: string) {
    if (!window.confirm(label("Delete the attached customer file?", "జోడించిన వినియోగదారు ఫైల్‌ను తొలగించాలా?"))) return;
    const form = new FormData(); form.set("reference", reference);
    try {
      const result = await fetch("/api/staff/files", { method: "POST", body: form });
      if (!result.ok) { notice("saveFailed"); return; }
      notice("saved"); router.refresh();
    } catch { notice("saveFailed"); }
  }
  return <RecordList records={requests} empty={label("No service requests yet.", "ఇంకా సేవా అభ్యర్థనలు లేవు.")} render={request => <>
    <summary>{request.reference} · {services.find(service => service.id === request.service)?.name[lang] ?? request.service} · {status(request.status)}</summary>
    <div className="form-section">
      {request.name && <p>{request.name} · {request.phone}</p>}{request.visit && <p>{t("visitTime")} {request.visit}</p>}{request.notes && <p>{request.notes}</p>}
      {request.spec && <p>{request.spec.size.toUpperCase()} · {t(request.spec.colour ? "colourPrint" : "mono")} · {t(request.spec.duplex ? "double" : "single")} · {request.spec.pages} × {request.spec.copies}</p>}
      {request.poster && <p>{request.poster.dimensions} · {request.poster.paper} · {request.poster.quantity} · {t(request.poster.colour === false ? "mono" : "colourPrint")} · {t(request.poster.design === "custom" ? "custom" : "provided")}</p>}
      <p>{t("estimate")} {request.estimate === null ? "—" : rupees(request.estimate, lang)}</p>
      {request.filePath && <div className="admin-actions">
        <a className="button secondary" href={`/api/staff/files?reference=${encodeURIComponent(request.reference)}`}>{label("Download attachment", "ఫైల్ డౌన్‌లోడ్ చేయండి")}</a>
        <button type="button" className="text-button" onClick={() => void remove(request.reference)}>{label("Delete attachment", "ఫైల్ తొలగించండి")}</button>
      </div>}
    </div>
    <form method="post" className="form-section" key={`${request.status}-${request.finalCharge}`} onSubmit={event => {
      event.preventDefault(); const form = new FormData(event.currentTarget); const charge = String(form.get("charge") ?? "");
      void save({ action: "request", ref: request.reference, status: String(form.get("status")) as RequestStatus, charge: charge ? Number(charge) : undefined });
    }}>
      <div className="form-row"><label>{label("Request status", "అభ్యర్థన స్థితి")}<select name="status" defaultValue={request.status}>
        {[request.status, ...nextRequestStatuses(request.status)].map(value => <option key={value} value={value}>{status(value)}</option>)}</select></label>
        <label>{label("Final charge (paise)", "తుది ఛార్జీ (పైసలు)")}<input type="number" name="charge" min={0} step={1} defaultValue={request.finalCharge ?? ""}/></label></div>
      <SaveButton busy={busy}/>
    </form>
  </>}/>;
}
function RecordList<T extends { reference: string; status: string }>({ records, empty, render }: { records: T[]; empty: string; render: (item: T) => ReactNode }) {
  const { label } = useStaffText();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(30);
  const shown = records.filter(item => matches(query, item.reference, item.status));
  return <section className="panel">
    <label>{label("Search by reference or status", "రిఫరెన్స్ లేదా స్థితి ద్వారా వెతకండి")}<input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(30); }}/></label>
    <div className="admin-list">{shown.length ? shown.slice(0, limit).map(record => <details className="admin-item" key={record.reference}>{render(record)}</details>)
      : <p>{records.length ? label("No matching requests.", "సరిపోలే అభ్యర్థనలు లేవు.") : empty}</p>}</div>
    {shown.length > limit && <button className="button secondary more-button" onClick={() => setLimit(limit + 30)}>{label("Show more", "మరిన్ని చూడండి")}</button>}
  </section>;
}

function SettingsEditor({ settings, save, busy }: { settings: Settings; save: SaveAction; busy: boolean }) {
  const { label } = useStaffText();
  const { demo, lang } = useStore();
  const [item, setItem] = useState(settings);
  const update = (patch: Partial<Settings>) => setItem(current => ({ ...current, ...patch }));
  return <form method="post" className="panel form-section" onSubmit={event => { event.preventDefault(); void save({ action: "settings", item }); }}>
    <h2>{label("Shop details", "దుకాణం వివరాలు")}</h2>
    <div className="form-row">
      <Text name={label("Shop name (English)", "దుకాణం పేరు (ఆంగ్లం)")} value={item.name} set={value => update({ name: value })} required/>
      <Text name={label("Shop name (Telugu)", "దుకాణం పేరు (తెలుగు)")} value={item.teluguName} set={value => update({ teluguName: value })} required/>
      <Text name={label("Area or city", "ప్రాంతం లేదా నగరం")} value={item.location} set={value => update({ location: value })} required/>
      <Text name={label("Shop address", "దుకాణం చిరునామా")} value={item.address} set={value => update({ address: value })}/>
      <Text name={label("Opening hours", "పని వేళలు")} value={item.hours} set={value => update({ hours: value })}/>
      <Text name={label("Logo URL", "లోగో URL")} value={item.logo} set={value => update({ logo: value })}/>
      {!demo && <><Text name={label("Shop phone", "దుకాణం ఫోన్")} value={item.phone} set={value => update({ phone: value })}/>
        <Text name={label("WhatsApp number", "వాట్సాప్ నంబర్")} value={item.whatsapp} set={value => update({ whatsapp: value })}/></>}
      <Text name={label("Delivery area", "డెలివరీ ప్రాంతం")} value={item.deliveryArea} set={value => update({ deliveryArea: value })}/>
      <NumberField name={label("Delivery fee (paise)", "డెలివరీ ఛార్జీ (పైసలు)")} value={item.deliveryFee} set={value => update({ deliveryFee: value ?? 0 })} required/>
      <Text name={label("Homepage headline (English)", "హోమ్‌పేజీ శీర్షిక (ఆంగ్లం)")} value={item.headline.en} set={value => update({ headline: { ...item.headline, en: value } })} required/>
      <Text name={label("Homepage headline (Telugu)", "హోమ్‌పేజీ శీర్షిక (తెలుగు)")} value={item.headline.te} set={value => update({ headline: { ...item.headline, te: value } })} required/>
      <Text name={label("Homepage description (English)", "హోమ్‌పేజీ వివరణ (ఆంగ్లం)")} value={item.subhead.en} set={value => update({ subhead: { ...item.subhead, en: value } })} required/>
      <Text name={label("Homepage description (Telugu)", "హోమ్‌పేజీ వివరణ (తెలుగు)")} value={item.subhead.te} set={value => update({ subhead: { ...item.subhead, te: value } })} required/>
      <label>{label("Default language", "డిఫాల్ట్ భాష")}<select value={item.defaultLanguage} onChange={event => update({ defaultLanguage: event.target.value as Settings["defaultLanguage"] })}>
        <option value="en">English</option><option value="te">తెలుగు</option></select></label>
    </div>
    <Check name={label("Accept orders and enquiries", "ఆర్డర్లు, విచారణలను స్వీకరించండి")} value={item.open} set={value => update({ open: value })}/>
    <Check name={label("Offer local delivery", "స్థానిక డెలివరీ ఇవ్వండి")} value={item.delivery} set={value => update({ delivery: value })}/>
    <Check name={label("Enable cash on delivery", "డెలివరీ సమయంలో నగదును ప్రారంభించండి")} value={item.cod} set={value => update({ cod: value })}/>
    {!demo && <Check name={label("Allow private print uploads", "ప్రైవేట్ ప్రింట్ అప్‌లోడ్‌లను అనుమతించండి")} value={item.uploads} set={value => update({ uploads: value })}/>}
    <fieldset><legend>{label("Featured departments", "ప్రత్యేక విభాగాలు")}</legend><div className="form-row">{departments.map(dept => <Check key={dept.id}
      name={dept.name[lang]} value={item.featuredDepartments.includes(dept.id)} set={value => update({ featuredDepartments: value ? [...item.featuredDepartments, dept.id] : item.featuredDepartments.filter(id => id !== dept.id) })}/>)}</div></fieldset>
    <SaveButton busy={busy}/>
  </form>;
}

function RatesEditor({ rates, save, busy }: { rates: Rates; save: SaveAction; busy: boolean }) {
  const { label } = useStaffText();
  const { t } = useStore();
  const [item, setItem] = useState(rates);
  const options = posterOptions(item);
  const fields = [["a4Mono", "A4 B&W"], ["a4Colour", label("A4 colour", "A4 రంగు")], ["a3Mono", "A3 B&W"], ["a3Colour", label("A3 colour", "A3 రంగు")]] as const;
  const paperLabels = { Matte: "matte", Gloss: "gloss", Uncoated: "uncoated" } as const;
  return <form method="post" className="panel form-section" onSubmit={event => { event.preventDefault(); void save({ action: "rates", item }); }}>
    <h2>{label("Printing rates (paise)", "ప్రింటింగ్ ధరలు (పైసలు)")}</h2>
    <div className="form-row">{fields.map(([key, name]) => <NumberField key={key} name={name} value={item[key]} set={value => setItem({ ...item, [key]: value ?? 0 })} required/>)}</div>
    <Check name={label("Charge double-sided prints per physical sheet", "రెండు వైపుల ప్రింటింగ్‌ను ఒక్కో కాగితానికి లెక్కించండి")} value={item.duplexBySheet} set={value => setItem({ ...item, duplexBySheet: value })}/>
    <fieldset><legend>{label("Poster dimensions", "పోస్టర్ కొలతలు")}</legend><div className="form-row">{posterSizes.map(size => <Check key={size}
      name={size === "Custom" ? t("custom") : size} value={options.sizes.includes(size)} set={active => {
        const sizes = active ? [...options.sizes, size] : options.sizes.filter(value => value !== size);
        if (sizes.length) setItem({ ...item, posterSizes: sizes });
      }}/>)}</div></fieldset>
    <fieldset><legend>{label("Poster paper types", "పోస్టర్ కాగితం రకాలు")}</legend><div className="form-row">{posterPapers.map(paper => <Check key={paper}
      name={t(paperLabels[paper])} value={options.papers.includes(paper)} set={active => {
        const papers = active ? [...options.papers, paper] : options.papers.filter(value => value !== paper);
        if (papers.length) setItem({ ...item, posterPapers: papers });
      }}/>)}</div></fieldset>
    <div className="form-row">{(["A3", "A2", "A1"] as const).map(size => <NumberField key={size}
      name={`${size} ${label("poster price (paise)", "పోస్టర్ ధర (పైసలు)")}`} value={item[`poster${size}`]}
      set={value => setItem({ ...item, [`poster${size}`]: value })}/>)}</div>
    <Check name={label("Offer black-and-white poster printing", "నలుపు తెలుపు పోస్టర్ ప్రింటింగ్ అందించండి")} value={options.mono} set={value => setItem({ ...item, posterMono: value })}/>
    <SaveButton busy={busy}/>
  </form>;
}

function ServiceSettings({ services, save, busy }: { services: Service[]; save: SaveAction; busy: boolean }) {
  const { label } = useStaffText();
  const { lang } = useStore();
  return <div className="panel"><h2>{label("Service availability and pricing", "సేవల అందుబాటు మరియు ధరలు")}</h2>
    <details className="admin-item"><summary>{label("Add service", "సేవను జోడించండి")}</summary><ServiceEditor initial={emptyService} save={save} busy={busy}/></details>
    <div className="admin-list">{services.map(item => <details key={item.id} className="admin-item">
      <summary>{item.name[lang]} · {item.active ? label("Available", "అందుబాటులో ఉంది") : label("Inactive", "క్రియారహితం")}</summary>
      <ServiceEditor key={JSON.stringify(item)} initial={item} save={save} busy={busy}/>
    </details>)}</div>
  </div>;
}
function ServiceEditor({ initial, save, busy }: { initial: Service; save: SaveAction; busy: boolean }) {
  const { label } = useStaffText();
  const { t } = useStore();
  const [item, setItem] = useState(initial);
  const fields = [["name", label("Service name", "సేవ పేరు")], ["description", label("Description", "వివరణ")], ["requires", t("required")]] as const;
  return <form method="post" className="form-section" onSubmit={async event => {
    event.preventDefault(); if (await save({ action: "service", item }) && !initial.id) setItem(initial);
  }}>
    <div className="form-row">
      <Text name={label("Service URL ID", "సేవ URL ఐడీ")} value={item.id} set={value => setItem({ ...item, id: value })} readOnly={!!initial.id} required/>
      <label>{t("services")}<select value={item.group} onChange={event => setItem({ ...item, group: event.target.value as Service["group"] })}>
        <option value="printing">{t("printing")}</option><option value="online">{t("online")}</option></select></label>
      {fields.flatMap(([key, title]) => (["en", "te"] as const).map(lng => <Text key={`${key}-${lng}`} name={`${title} (${lng === "en" ? "English" : "తెలుగు"})`}
        value={item[key][lng]} set={value => setItem({ ...item, [key]: { ...item[key], [lng]: value } })} required/>))}
      <NumberField name={label("Service charge (paise)", "సేవ ఛార్జీ (పైసలు)")} value={item.price} set={value => setItem({ ...item, price: value ?? 0 })} required/>
    </div>
    <Check name={label("Available on storefront", "దుకాణంలో అందుబాటులో ఉంది")} value={item.active} set={value => setItem({ ...item, active: value })}/>
    <SaveButton busy={busy}/>
  </form>;
}
function Text({ name, value, set, required, readOnly }: { name: string; value: string; set: (value: string) => void; required?: boolean; readOnly?: boolean }) {
  return <label>{name}<input value={value} onChange={event => set(event.target.value)} required={required} readOnly={readOnly}/></label>;
}
function Check({ name, value, set }: { name: string; value: boolean; set: (value: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={value} onChange={event => set(event.target.checked)}/>{name}</label>;
}
function NumberField({ name, value, set, required }: { name: string; value?: number; set: (value?: number) => void; required?: boolean }) {
  return <label>{name}<input type="number" min={0} step={1} value={value ?? ""} onChange={event => set(event.target.value ? Number(event.target.value) : undefined)} required={required}/></label>;
}
function SaveButton({ busy }: { busy: boolean }) {
  const { label } = useStaffText();
  return <button className="button primary" type="submit" disabled={busy}><Save size={16}/>{label("Save", "సేవ్ చేయండి")}</button>;
}
