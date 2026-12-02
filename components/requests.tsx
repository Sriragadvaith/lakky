"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronRight, MessageCircle, Printer, ShoppingBag, Trash2 } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { cartDetails, posterOptions, quoteOrder, quoteService, rupees, whatsappLink } from "@/lib/business";
import type { Label } from "@/lib/i18n";
import { orderSchema, perPageServices, printingFilesMax, printSpecSchema, requestSchema, type OrderInput, type PrintSpec, type Service, type ServiceInput } from "@/lib/model";
import { Art, Breadcrumb, ProductArt, Quantity } from "./catalogue";
import { serviceHref, serviceIcon } from "./shell";
import { useHydrated, useStore } from "./store";

const example = { name: "Demo Customer", phone: "9999999999", address: "Sample delivery address" };
let orderShare: { reference: string; url: string } | undefined;
let recentReceipt = "";
const receiptSubscribe = () => () => {};
function rememberReceipt(reference: string) {
  recentReceipt = reference;
  try { sessionStorage.setItem("smart-store-receipt", reference); } catch { /* The current navigation can still see the reference. */ }
}
const errors: Label[] = ["closed", "fileInvalid", "invalidUpload", "uploadUnavailable", "rateLimit", "stockChanged", "priceChanged", "validation", "payloadTooLarge"];
const apiError = (error: unknown): Label => errors.includes(error as Label) ? error as Label : "serviceFailure";

function ContactFields({ notes = true }: { notes?: boolean }) {
  const { demo, t } = useStore();
  return <>
    {demo && <p className="callout">{t("demoPII")}</p>}
    <div className="form-row">
      <label>{t("orderName")}<input name="name" required minLength={2} maxLength={80} autoComplete={demo ? "off" : "name"}
        defaultValue={demo ? example.name : undefined} readOnly={demo}/></label>
      <label>{t("phone")}<input name="phone" type="tel" required maxLength={14} pattern="(?:\+91[ \-]?)?[6-9][0-9]{9}"
        autoComplete={demo ? "off" : "tel"} defaultValue={demo ? example.phone : undefined} readOnly={demo}/></label>
    </div>
    {notes && !demo && <label>{t("notes")}<textarea name="notes" rows={3} maxLength={500}/></label>}
  </>;
}

function Summary({ subtotal, fee = 0, link, available }: { subtotal: number; fee?: number; link?: boolean; available: boolean }) {
  const { lang, t } = useStore();
  return <aside className="panel summary">
    <h2>{t("summary")}</h2>
    <dl><div><dt>{t("subtotal")}</dt><dd>{rupees(subtotal, lang)}</dd></div>
      <div><dt>{t("deliveryFee")}</dt><dd>{rupees(fee, lang)}</dd></div>
      <div className="grand-total"><dt>{t("total")}</dt><dd>{rupees(subtotal + fee, lang)}</dd></div></dl>
    {link && (available ? <Link href="/checkout" className="button primary">{t("checkout")}</Link> : <p className="callout">{t("fixCart")}</p>)}
  </aside>;
}

export function CartPage() {
  const { t, lang, cart, products, settings, updateCart } = useStore();
  const rows = cartDetails(cart, products);
  const subtotal = rows.reduce((sum, line) => sum + (line.entry?.variant.price ?? 0) * line.quantity, 0);
  const available = Boolean(quoteOrder({ lines: cart, method: "pickup" }, products, settings));
  return <div className="wrap page-space"><Breadcrumb parts={[{ label: t("cart") }]}/><h1>{t("cart")}</h1>
    {!cart.length ? <div className="empty checkout-layout"><ShoppingBag/><h2>{t("emptyCart")}</h2><Link className="button primary" href="/shop">{t("keepShopping")}</Link></div> :
      <div className="checkout-layout"><section className="panel" aria-label={t("cart")}>
        {rows.map(({ sku, quantity, entry }) => <article className="cart-row" key={sku}>
          {entry ? <ProductArt product={entry.product}/> : <div/>}
          <div><h3>{entry ? <Link href={`/product/${entry.product.id}`}>{entry.product.name[lang]}</Link> : sku}</h3>
            <p>{entry ? `${entry.variant.size} · ${rupees(entry.variant.price, lang)}` : t("unavailable")}</p>
            {entry && quantity > entry.variant.stock && <p className="form-error">{t("stockChanged")}</p>}</div>
          <Quantity value={quantity} disabled={!entry?.variant.stock} max={Math.min(99, entry?.variant.stock ?? 0)} set={next => {
            if (entry?.variant.stock) updateCart(sku, Math.min(next, entry.variant.stock));
          }}/>
          <button className="cart-remove" type="button" onClick={() => updateCart(sku, 0)} aria-label={`${t("remove")} ${entry?.product.name[lang] ?? sku}`}><Trash2 size={19}/></button>
          {entry && <p className="cart-line-total"><span>{t("lineTotal")}</span> <strong>{rupees(entry.variant.price * quantity, lang)}</strong></p>}
        </article>)}</section>
        <Summary subtotal={subtotal} link available={available}/>
      </div>}
  </div>;
}

export function CheckoutPage() {
  const hydrated = useHydrated();
  const { t, cart, products, settings, demo, demoOrder, removeOrderedQuantities } = useStore();
  const router = useRouter();
  const key = useRef("");
  const locked = useRef(false);
  const [method, setMethod] = useState<OrderInput["method"]>("pickup");
  const [error, setError] = useState<Label>();
  const [waiting, setWaiting] = useState(false);
  const quote = quoteOrder({ lines: cart, method }, products, settings);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    if (!quote) { setError("stockChanged"); return; }
    const form = new FormData(event.currentTarget);
    const parsed = orderSchema.safeParse({
      key: key.current ||= crypto.randomUUID(), lines: cart, method, payment: method === "pickup" ? "at-shop" : "cod",
      name: demo ? example.name : form.get("name"), phone: demo ? example.phone : form.get("phone"), notes: demo ? "" : form.get("notes") ?? "",
      address: method === "pickup" ? "" : demo ? example.address : form.get("address")
    });
    if (!parsed.success) { setError("validation"); return; }
    locked.current = true; setWaiting(true); setError(undefined);
    try {
      const data = demo ? { order: demoOrder(parsed.data), link: null, error: "stockChanged" } : await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          request: parsed.data,
          quote: { total: quote.total, deliveryFee: quote.fee, lines: quote.lines.map(line => ({ sku: line.sku, unitPrice: line.price })) }
        })
      }).then(response => response.json());
      if (!data.order) {
        setError(apiError(data.error));
        if (data.error === "stockChanged" || data.error === "priceChanged") { key.current = ""; router.refresh(); }
        return;
      }
      orderShare = data.link ? { reference: data.order.reference, url: data.link } : undefined;
      if (!demo) rememberReceipt(data.order.reference);
      removeOrderedQuantities(parsed.data.lines);
      router.replace(`/order-confirmation?reference=${encodeURIComponent(data.order.reference)}`);
    } catch { setError("serviceFailure"); }
    finally { locked.current = false; setWaiting(false); }
  }
  return <div className="wrap page-space"><Breadcrumb parts={[{ label: t("cart"), href: "/cart" }, { label: t("checkout") }]}/><h1>{t("checkout")}</h1>
    {cart.length > 0 && settings.open ? <div className="checkout-layout">
      <form method="post" className="panel form-section" onSubmit={submit}>
        <fieldset disabled={!hydrated}><legend>{t("method")}</legend>
          <label className="check"><input type="radio" name="method" value="pickup" checked={method === "pickup"} onChange={() => setMethod("pickup")}/>{t("pickup")}</label>
          {settings.delivery && settings.cod && <label className="check"><input type="radio" name="method" value="delivery" checked={method === "delivery"}
            onChange={() => setMethod("delivery")}/>{t("delivery")}</label>}
          {method === "delivery" && settings.deliveryArea && <p className="field-note">{settings.deliveryArea}</p>}
        </fieldset>
        <ContactFields/>
        {method === "delivery" && <label>{t("address")}<textarea name="address" required rows={3} minLength={8} maxLength={240} autoComplete={demo ? "off" : "street-address"}
          defaultValue={demo ? example.address : undefined} readOnly={demo}/></label>}
        <p className="callout">{t(method === "pickup" ? "atShop" : "cash")}</p>
        {(!quote || error) && <p className="form-error" role="alert">{t(error ?? "fixCart")}</p>}
        <button className="button primary" type="submit" disabled={!hydrated || waiting || !quote}>{t(waiting ? "saving" : "submitOrder")}</button>
      </form><Summary subtotal={quote?.subtotal ?? 0} fee={quote?.fee} available={Boolean(quote)}/>
    </div> : <div className="empty checkout-layout"><ShoppingBag/><h2>{t(settings.open ? "emptyCart" : "closed")}</h2><Link className="button secondary" href="/cart">{t("cart")}</Link></div>}
  </div>;
}

export function ConfirmationPage({ reference, service = false }: { reference?: string; service?: boolean }) {
  const { t, demo, changes } = useStore();
  const receipt = useSyncExternalStore(receiptSubscribe, () => {
    if (recentReceipt) return recentReceipt;
    try { return sessionStorage.getItem("smart-store-receipt") ?? ""; } catch { return ""; }
  }, () => "");
  const valid = Boolean(reference && (demo ? (service ? changes.requests : changes.orders).some(item => item.reference === reference)
    : reference === receipt && (service ? /^SRV-[A-Z0-9]{16}$/ : /^SGS-[A-Z0-9]{16}$/).test(reference)));
  const share = reference && reference === orderShare?.reference ? orderShare.url : undefined;
  return <div className="wrap page-space"><div className="confirmation">
    {valid && <CheckCircle2/>}
    <h1>{t(valid ? service ? "requestSuccess" : "orderSuccess" : "missing")}</h1>
    {valid && <><p>{t("ref")} <strong>{reference}</strong></p><p>{t(demo ? "demoSuccess" : "confirmWait")}</p></>}
    <div className="section-actions">{share && <a href={share} className="button primary" target="_blank" rel="noreferrer"><MessageCircle size={18}/>{t("whatsappOrder")}</a>}
      <Link href={service ? "/services" : "/shop"} className="button secondary">{t(service ? "services" : "keepShopping")}</Link></div>
  </div></div>;
}

function ServiceCards({ items }: { items: Service[] }) {
  const { lang } = useStore();
  return <div className="service-list">{items.map(service => {
    const Icon = serviceIcon(service.group, service.id);
    return <Link className="service-card" href={serviceHref(service.id, service.group)} key={service.id}>
      <Icon size={22}/><div><h2>{service.name[lang]}</h2><p>{service.description[lang]}</p></div><ChevronRight size={17}/></Link>;
  })}</div>;
}

export function ServicePage({ group, id, privateUploads = false }: { group?: "printing" | "online"; id?: string; privateUploads?: boolean }) {
  const { t, lang, settings, services } = useStore();
  const printing = group === "printing";
  const active = services.filter(service => service.active && (!group || service.group === group));
  const chosen = id ? active.find(service => service.id === id) : undefined;
  const heading = chosen?.name[lang] ?? t(group ? printing ? "printHeading" : "online" : "services");
  const whatsapp = whatsappLink(settings.whatsapp, chosen?.name[lang]);
  return <div className="wrap page-space"><Breadcrumb parts={group ? [{ label: t("services"), href: "/services" },
    ...(chosen ? [{ label: t(printing ? "printHeading" : "online"), href: `/services/${group}` }] : []), { label: heading }] : [{ label: heading }]}/>
    <div className={`page-heading department-heading ${printing || !group ? "service-heading" : "online-heading"}`}>
      <div><h1>{heading}</h1><p>{chosen?.description[lang] ?? t(group ? printing ? "printIntro" : "onlineIntro" : "deskCopy")}</p></div>
      <Art name={group === "online" ? "online-services" : "printing"} sizes="380px" eager/>
    </div>
    {!group ? <>
      <div className="section-actions"><Link className="button primary" href="/services/printing">{t("printing")}</Link><Link className="button secondary" href="/services/online">{t("online")}</Link></div>
      <ServiceCards items={active}/>
    </> : !id ? <>
      <ServiceCards items={active}/>
      {printing && !!active.length && <ServiceForm items={active} privateUploads={privateUploads}/>}
      {!active.length && <div className="empty"><h2>{t("unavailable")}</h2></div>}
    </> : chosen ? <>
      <section className="panel service-required"><h2>{t("required")}</h2><p>{chosen.requires[lang]}</p>
        <div className="section-actions">
          <a className="button primary" href="#request">{t(printing ? "printForm" : "enquire")}</a>
          {whatsapp && <a className="button secondary" href={whatsapp}><MessageCircle size={18}/>{t("whatsapp")}</a>}
        </div></section>
      <ServiceForm items={[chosen]} privateUploads={privateUploads}/>
    </> : <div className="empty"><h2>{t("unavailable")}</h2><Link className="button secondary" href={`/services/${group}`}>{t(printing ? "printing" : "online")}</Link></div>}
  </div>;
}

const defaultSpec: PrintSpec = { size: "a4", colour: false, duplex: false, pages: 1, copies: 1 };
const paperLabels = { Matte: "matte", Gloss: "gloss", Uncoated: "uncoated" } as const;
function ServiceForm({ items, privateUploads }: { items: Service[]; privateUploads: boolean }) {
  const hydrated = useHydrated();
  const { t, lang, demo, demoRequest, settings, rates } = useStore();
  const router = useRouter();
  const key = useRef("");
  const locked = useRef(false);
  const [id, setId] = useState(items[0].id);
  const [spec, setSpec] = useState({ ...defaultSpec, colour: items[0].id === "colour-printing" });
  const options = posterOptions(rates);
  const [poster, setPoster] = useState<NonNullable<ServiceInput["poster"]>>({
    dimensions: options.sizes[0], paper: options.papers[0], design: "provided", quantity: 1, colour: true
  });
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<Label>();
  const service = items.find(item => item.id === id) ?? items[0];
  const printing = service.group === "printing";
  const isPoster = printing && service.id === "poster-printing";
  const requiresSpec = printing && perPageServices.includes(service.id);
  const validSpec = printSpecSchema.safeParse(spec).success;
  const invalid = (isPoster && (!Number.isInteger(poster.quantity) || poster.quantity < 1 || poster.quantity > 100)) || (requiresSpec && !validSpec);
  const price = invalid ? null : quoteService(service, rates, { spec: requiresSpec ? spec : undefined, poster: isPoster ? poster : undefined });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = new FormData(event.currentTarget);
    const input = requestSchema.safeParse({
      key: key.current ||= crypto.randomUUID(), service: service.id, visit: String(form.get("visit") ?? ""),
      name: demo ? example.name : form.get("name"), phone: demo ? example.phone : form.get("phone"), notes: demo ? "" : form.get("notes") ?? "",
      spec: requiresSpec ? spec : undefined, poster: isPoster ? poster : undefined
    });
    if (!input.success) { setError("validation"); return; }
    locked.current = true; setWaiting(true); setError(undefined);
    try {
      const file = form.get("file");
      if (file instanceof File && file.size > printingFilesMax) { setError("fileInvalid"); return; }
      const payload = new FormData();
      payload.set("request", JSON.stringify(input.data));
      if (!demo && file instanceof File && file.size) payload.set("file", file);
      const data = demo ? demoRequest(input.data) : await fetch("/api/requests", { method: "POST", body: payload }).then(response => response.json());
      if (!data?.reference) { setError(apiError(data?.error)); return; }
      if (!demo) rememberReceipt(data.reference);
      router.replace(`/service-confirmation?reference=${encodeURIComponent(data.reference)}`);
    } catch { setError("serviceFailure"); }
    finally { locked.current = false; setWaiting(false); }
  }
  if (!settings.open) return <p className="callout" id="request">{t("closed")}</p>;
  return <div className="service-form-layout" id="request">
    <form method="post" className="panel form-section" onSubmit={submit}>
      <h2>{t(printing ? "printForm" : "enquire")}</h2>
      <fieldset className="request-fields" disabled={!hydrated}>
      {items.length > 1 && <label>{t("service")}<select value={service.id} onChange={event => {
        setId(event.target.value); setSpec({ ...spec, colour: event.target.value === "colour-printing" }); setError(undefined);
      }}>{items.map(item => <option key={item.id} value={item.id}>{item.name[lang]}</option>)}</select></label>}
      {requiresSpec && <>
        <div className="form-row">
          <label>{t("paper")}<select value={spec.size} onChange={event => setSpec({ ...spec, size: event.target.value as PrintSpec["size"] })}><option value="a4">A4</option><option value="a3">A3</option></select></label>
          <label>{t("colour")}<select value={String(spec.colour)} onChange={event => setSpec({ ...spec, colour: event.target.value === "true" })}><option value="false">{t("mono")}</option><option value="true">{t("colourPrint")}</option></select></label>
        </div><div className="form-row">
          <label>{t("pages")}<input type="number" min={1} max={500} required value={spec.pages || ""} onChange={event => setSpec({ ...spec, pages: Number(event.target.value) })}/></label>
          <label>{t("copies")}<input type="number" min={1} max={100} required value={spec.copies || ""} onChange={event => setSpec({ ...spec, copies: Number(event.target.value) })}/></label>
        </div>
        <label>{t("sides")}<select value={String(spec.duplex)} onChange={event => setSpec({ ...spec, duplex: event.target.value === "true" })}><option value="false">{t("single")}</option><option value="true">{t("double")}</option></select></label>
      </>}
      {isPoster && <><div className="form-row">
        <label>{t("dimensions")}<select value={poster.dimensions} onChange={event => setPoster({ ...poster, dimensions: event.target.value as typeof poster.dimensions })}>
          {options.sizes.map(size => <option key={size} value={size}>{size === "Custom" ? t("custom") : size}</option>)}</select></label>
        <label>{t("paperType")}<select value={poster.paper} onChange={event => setPoster({ ...poster, paper: event.target.value as typeof poster.paper })}>
          {options.papers.map(paper => <option key={paper} value={paper}>{t(paperLabels[paper])}</option>)}</select></label>
      </div><div className="form-row">
        <label>{t("quantity")}<input type="number" required min={1} max={100} value={poster.quantity || ""} onChange={event => setPoster({ ...poster, quantity: Number(event.target.value) })}/></label>
        <label>{t("design")}<select value={poster.design} onChange={event => setPoster({ ...poster, design: event.target.value as typeof poster.design })}>
          <option value="provided">{t("provided")}</option><option value="custom">{t("custom")}</option></select></label>
      </div><label>{t("colour")}<select value={String(poster.colour)} onChange={event => setPoster({ ...poster, colour: event.target.value === "true" })}>
        <option value="true">{t("colourPrint")}</option>{options.mono && <option value="false">{t("mono")}</option>}</select></label></>}
      {printing && (settings.uploads && privateUploads && !demo ? <label>{t("upload")}<input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg"/><span className="field-note">{t("uploadTypes")}</span></label> : <p className="callout">{t("uploadHint")}</p>)}
      {!printing && <p className="callout">{t("privacyHint")}</p>}
      <ContactFields/>
      <label>{t("visitTime")}<input name="visit" type="datetime-local"/></label>
      </fieldset>
      {error && <p className="form-error" role="alert">{t(error)}</p>}
      <button className="button primary" type="submit" disabled={!hydrated || waiting}>{t(waiting ? "saving" : "submitRequest")}</button>
    </form>
    <aside aria-label={t("estimate")}><div className="panel"><h2>{t("estimate")}</h2>
      <p className="estimate" aria-live="polite" aria-atomic="true">{price === null ? "—" : rupees(price, lang)}</p>
      {demo && <p className="field-note">{t("samplePrice")}</p>}{requiresSpec && <p className="field-note">{t(rates.duplexBySheet ? "perSheet" : "perPage")}</p>}
      <p className="field-note">{t("chargeHint")}</p>
    </div>{printing && <div className="panel"><Printer size={23}/><p>{service.requires[lang]}</p></div>}</aside>
  </div>;
}
