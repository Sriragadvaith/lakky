"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useState, type CSSProperties } from "react";
import { Box, ChevronRight, Minus, Plus, SearchX, ShoppingBag, SlidersHorizontal, Wheat } from "lucide-react";
import { matches, rupees } from "@/lib/business";
import { departmentFor, departments } from "@/lib/departments";
import type { Label } from "@/lib/i18n";
import type { Product, Variant } from "@/lib/model";
import { serviceHref, serviceIcon } from "./shell";
import { useCatalogue, useStore } from "./store";

type Department = typeof departments[number];
const featuredArtwork = new Set(["sona-masoori-rice", "sangam-milk", "thums-up", "dairy-milk", "dark-fantasy", "classmate-notebook"]);
export function Art({ name, className = "", sizes = "250px", alt = "", eager = false }: { name: string; className?: string; sizes?: string; alt?: string; eager?: boolean }) {
  return <div className={`art ${className}`}><Image src={`/art/${name}.webp`} alt={alt} fill unoptimized sizes={sizes} loading={eager ? "eager" : "lazy"}/></div>;
}

export function Breadcrumb({ parts }: { parts: { label: string; href?: string }[] }) {
  const { t } = useStore();
  return <nav aria-label="Breadcrumb" className="breadcrumbs"><Link href="/">{t("home")}</Link>
    {parts.map((part, i) => <span key={i}><ChevronRight size={13}/>{part.href ? <Link href={part.href}>{part.label}</Link> : <span aria-current="page">{part.label}</span>}</span>)}
  </nav>;
}

export function DepartmentTile({ item }: { item: Department }) {
  const { lang } = useStore();
  return <Link className="department-tile" href={`/departments/${item.id}`} style={{ "--dept-bg": item.color, "--dept-ink": item.ink } as CSSProperties}>
    <Art name={item.image}/><span>{item.short[lang]} <ChevronRight aria-hidden size={17}/></span>
  </Link>;
}
export function PrintingTile() {
  const { t } = useStore();
  return <Link className="department-tile" href="/services/printing" style={{ "--dept-bg": "#d8e7e9", "--dept-ink": "#2d4962" } as CSSProperties}>
    <Art name="printing"/><span>{t("printing")} <ChevronRight aria-hidden size={17}/></span></Link>;
}

export function ProductArt({ product, detail = false }: { product: Product; detail?: boolean }) {
  const dept = departmentFor(product.department);
  const { lang, demo, t } = useStore();
  const [broken, setBroken] = useState<string[]>([]);
  const [selected, setSelected] = useState(0);
  const images = Array.from(new Set([product.image, ...(product.images ?? [])].filter((src): src is string => Boolean(src))));
  const src = images[selected] ?? images[0];
  return <div className={`product-art ${detail ? "product-art-detail" : ""}`} style={{ "--dept-bg": dept?.color, "--dept-ink": dept?.ink } as CSSProperties}>
    {src && !broken.includes(src) ? <Image src={src} alt={product.name[lang]} width={600} height={500} unoptimized
      referrerPolicy="no-referrer" loading={detail ? "eager" : "lazy"} onError={() => setBroken(current => [...current, src])}/>
      : demo && dept ? <Art name={!src && featuredArtwork.has(product.id) ? `products/${product.id}` : dept.image}
        className={!src && featuredArtwork.has(product.id) ? "pack-illustration" : ""} sizes={detail ? "580px" : "270px"} eager={detail}/>
        : <div className="product-placeholder"><Box size={54} strokeWidth={1}/></div>}
    {detail && images.length > 1 && <div className="gallery-options">{images.map((source, index) => <button type="button" key={source} aria-pressed={index === selected}
      aria-label={`${product.name[lang]} ${index + 1}`} onClick={() => setSelected(index)}>{index + 1}</button>)}</div>}
    {demo && detail && <span className="sample-price">{src && !broken.includes(src) ? t("samplePrice") : t("illustrativeImage")}</span>}
  </div>;
}

export function Quantity({ value, max, set, id, label, disabled }: { value: number; max: number; set: (value: number) => void; id?: string; label?: string; disabled?: boolean }) {
  const { t } = useStore();
  return <div className="quantity" role="group" aria-label={label ?? t("quantity")} id={id}>
    <button type="button" aria-label={t("decrease")} disabled={disabled || value <= 1} onClick={() => set(value - 1)}><Minus size={15}/></button>
    <output aria-label={t("quantity")}>{value}</output>
    <button type="button" aria-label={t("increase")} disabled={disabled || value >= max} onClick={() => set(value + 1)}><Plus size={15}/></button>
  </div>;
}

function ProductControls({ product, options }: { product: Product; options?: Variant[] }) {
  const { t, lang, add, settings } = useStore();
  const variants = options ?? product.variants.filter(variant => variant.active);
  const [sku, setSku] = useState(variants.find(variant => variant.stock > 0)?.sku ?? variants[0]?.sku ?? "");
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState<Label>();
  const variant = variants.find(candidate => candidate.sku === sku) ?? variants[0];
  if (!variant) return <p>{t("outOfStock")}</p>;
  const limit = Math.min(99, variant.stock);
  const bounded = Math.min(Math.max(limit, 1), quantity);
  const stockLabel = !variant.stock ? "outOfStock" : variant.stock <= variant.lowStock ? "fewLeft" : "inStock";
  return <div className="product-controls">
    <div className="price-row"><strong>{rupees(variant.price, lang)}</strong>
      {variant.mrp !== undefined && variant.mrp > variant.price && <del>{rupees(variant.mrp, lang)}</del>}
      <span className={variant.stock ? "stock" : "stock sold"}>{t(stockLabel)}</span></div>
    {variants.length === 1 ? <p className="fixed-pack"><span>{t("size")}</span><strong>{variant.size}</strong></p>
      : <label className="variant-label">{t("size")}<select value={variant.sku} onChange={event => {
        setSku(event.target.value); setQuantity(1); setMessage(undefined);
      }}>{variants.map(item => <option key={item.sku} value={item.sku}>{item.size}{!item.stock ? ` · ${t("outOfStock")}` : ""}</option>)}</select></label>}
    <div className="product-add-row"><Quantity value={bounded} max={limit} set={setQuantity}/>
      <button type="button" className="button primary" disabled={!limit || !settings.open} onClick={() => setMessage(add(variant.sku, bounded))}>
        <ShoppingBag size={16}/>{t("add")}</button></div>
    <p className="product-feedback" role="status">{message ? t(message) : !settings.open ? t("closed") : ""}</p>
  </div>;
}

export function ProductCard({ product, options }: { product: Product; options?: Variant[] }) {
  const { lang, demo, t } = useStore();
  return <article className="product-card">
    <div className="product-media"><Link href={`/product/${product.id}`} prefetch={false} aria-label={product.name[lang]}><ProductArt product={product}/></Link>
      {demo && <span className="sample-price">{t("samplePrice")}</span>}</div>
    <div className="product-card-body"><p className="product-brand">{product.brand}</p>
      <h3><Link href={`/product/${product.id}`} prefetch={false}>{product.name[lang]}</Link></h3><ProductControls
        key={options?.map(option => option.sku).join(",")} product={product} options={options}/></div>
  </article>;
}

export function DepartmentsPage() {
  const { t } = useStore();
  return <div className="wrap page-space"><Breadcrumb parts={[{ label: t("departments") }]}/>
    <h1>{t("browse")}</h1><div className="department-grid directory-grid">{departments.map(item => <DepartmentTile key={item.id} item={item}/>)}<PrintingTile/></div>
  </div>;
}

const initialFilters = { department: "", category: "", brand: "", maximum: "", inStock: false, sort: "relevance" };
export function Catalogue({ department, query, category }: { department?: Department; query?: string; category?: string }) {
  const { t, lang, services } = useStore();
  const catalogue = useCatalogue();
  const [filters, setFilters] = useState(initialFilters);
  const [limit, setLimit] = useState(24);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const heading = department?.name[lang] ?? (query !== undefined ? t("searchResults") : t("shop"));
  const scoped = catalogue.filter(product => (!department || product.department === department.id)
    && (!category || product.subcategory === category)
    && (!query || matches(query, product.name.en, product.name.te, product.brand, product.subcategory,
      departmentFor(product.department)?.name.en ?? "", departmentFor(product.department)?.name.te ?? "", ...product.aliases)));
  const choices = scoped.filter(product => !filters.department || product.department === filters.department);
  const maxPaise = filters.maximum === "" ? Infinity : Math.round(Number(filters.maximum) * 100);
  const sortByPrice = filters.sort === "low" || filters.sort === "high";
  const shown = choices.flatMap(product => {
    if ((filters.brand && filters.brand !== product.brand) || (filters.category && filters.category !== product.subcategory)) return [];
    const options = product.variants.filter(variant => variant.active && (!filters.inStock || variant.stock > 0) && variant.price <= maxPaise);
    if (!options.length) return [];
    if (sortByPrice) options.sort((a, b) => a.price - b.price);
    const price = (options.find(variant => variant.stock > 0) ?? options[0]).price;
    return [{ product, options, price }];
  });
  const rank = (product: Product) => query ? (product.name.en.toLocaleLowerCase().includes(query.toLocaleLowerCase()) || product.name.te.includes(query) ? 2 : 0)
    + (product.aliases.some(alias => alias.toLocaleLowerCase() === query.toLocaleLowerCase()) ? 2 : 0) : Number(product.featured);
  shown.sort((a, b) => {
    if (filters.sort === "low") return a.price - b.price;
    if (filters.sort === "high") return b.price - a.price;
    if (filters.sort === "name") return a.product.name[lang].localeCompare(b.product.name[lang], lang);
    return rank(b.product) - rank(a.product);
  });
  const serviceResults = query ? services.filter(service => service.active && matches(query, service.name.en, service.name.te,
    service.description.en, service.description.te, service.id === "bill-assistance" ? "current bill" : "")) : [];
  return <div className={`wrap page-space catalogue-page ${department ? `dept-${department.id}` : ""}`}>
    <Breadcrumb parts={department ? [{ label: t("departments"), href: "/departments" }, { label: department.name[lang], href: category ? `/departments/${department.id}` : undefined },
      ...(category ? [{ label: category }] : [])] : [{ label: heading }]}/>
    <div className={`page-heading ${department ? "department-heading" : ""}`} style={department ? { "--dept-bg": department.color, "--dept-ink": department.ink } as CSSProperties : undefined}>
      <div><h1>{category ?? heading}</h1><p>{department ? department.description[lang] : query ? `“${query}”` : t("productsIntro")}</p></div>
      {department && <Art name={department.image} sizes="340px" eager/>}
    </div>
    {serviceResults.length > 0 && <section className="search-services"><h2>{t("services")}</h2><div>{serviceResults.map(service => {
      const Icon = serviceIcon(service.group, service.id);
      return <Link key={service.id} href={serviceHref(service.id, service.group)}><Icon size={18}/>{service.name[lang]}<ChevronRight size={16}/></Link>;
    })}</div></section>}
    <div className="catalogue-layout">
      <button className="button secondary filter-toggle" type="button" aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen(!filtersOpen)}>
        <SlidersHorizontal size={18}/>{t("filters")}</button>
      <aside id={filtersId} className={`filter-panel${filtersOpen ? " filters-open" : ""}`}><h2><SlidersHorizontal size={18}/>{t("filters")}</h2>
        {!department && <label>{t("departments")}<select value={filters.department} onChange={event => setFilters({ ...filters, department: event.target.value, category: "", brand: "" })}>
          <option value="">{t("all")}</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name[lang]}</option>)}</select></label>}
        {!category && <label>{t("category")}<select value={filters.category} onChange={event => setFilters({ ...filters, category: event.target.value })}>
          <option value="">{t("all")}</option>{[...new Set(choices.map(product => product.subcategory))].sort().map(value => <option key={value}>{value}</option>)}</select></label>}
        <label>{t("brand")}<select value={filters.brand} onChange={event => setFilters({ ...filters, brand: event.target.value })}><option value="">{t("all")}</option>
          {[...new Set(choices.map(product => product.brand))].sort().map(value => <option key={value}>{value}</option>)}</select></label>
        <label>{t("maxPrice")}<input value={filters.maximum} type="number" min="0" step="0.01" onChange={event => setFilters({ ...filters, maximum: event.target.value })}/></label>
        <label className="check"><input type="checkbox" checked={filters.inStock} onChange={event => setFilters({ ...filters, inStock: event.target.checked })}/>{t("availableOnly")}</label>
        <button className="text-button" type="button" onClick={() => { setFilters(initialFilters); setLimit(24); }}>{t("clear")}</button>
      </aside>
      <section aria-label={t("results")}>
        {department && !category && <div className="category-chips">{[...new Set(scoped.map(product => product.subcategory))].map(value =>
          <Link key={value} href={`/departments/${department.id}/${encodeURIComponent(value)}`}>{value}</Link>)}</div>}
        <div className="results-bar"><strong aria-live="polite">{shown.length} {t("results")}</strong><label>{t("sort")}
          <select value={filters.sort} onChange={event => setFilters({ ...filters, sort: event.target.value })}>
            <option value="relevance">{t("relevance")}</option><option value="low">{t("priceLow")}</option><option value="high">{t("priceHigh")}</option><option value="name">{t("nameSort")}</option>
          </select></label></div>
        {shown.length ? <div className="product-grid">{shown.slice(0, limit).map(({ product, options }) => <ProductCard key={product.id} product={product} options={options}/>)}</div>
          : <div className="empty"><SearchX/><h2>{t(serviceResults.length ? "noProducts" : "noResults")}</h2><p>{t("noResultsHint")}</p></div>}
        {shown.length > limit && <button className="button secondary more-button" onClick={() => setLimit(limit + 24)}>{t("loadProducts")}</button>}
      </section>
    </div>
  </div>;
}

export function ProductPage({ id }: { id: string }) {
  const { t, lang } = useStore();
  const products = useCatalogue();
  const product = products.find(candidate => candidate.id === id);
  if (!product) return <div className="wrap empty"><Box/><h1>{t("missing")}</h1><Link className="button primary" href="/shop">{t("keepShopping")}</Link></div>;
  const department = departmentFor(product.department);
  const related = products.filter(item => item.id !== id && item.department === product.department).slice(0, 4);
  return <div className="wrap page-space">
    <Breadcrumb parts={[{ label: t("shop"), href: "/shop" }, ...(department ? [{ label: department.name[lang], href: `/departments/${department.id}` }] : []), { label: product.name[lang] }]}/>
    <article className="product-detail"><ProductArt product={product} detail/>
      <div><p className="product-brand">{product.brand}</p><h1>{product.name[lang]}</h1>{product.description && <p>{product.description[lang]}</p>}
        <ProductControls key={product.id} product={product}/></div></article>
    {related.length > 0 && <section className="section-spaced"><h2>{t("related")}</h2><div className="product-grid featured-grid">
      {related.map(item => <ProductCard key={item.id} product={item}/>)}</div></section>}
  </div>;
}

export function HomePage() {
  const { lang, settings, t } = useStore();
  const products = useCatalogue().filter(product => product.featured).slice(0, 6);
  const tiles = settings.featuredDepartments.map(departmentFor).filter((item): item is Department => Boolean(item));
  return <>
    <section className="wrap department-section">
      <div className="section-top"><div><span className="section-accent"/><h2>{t("browse")}</h2></div>
        <Link className="view-link" href="/departments">{t("allDepartments")}<ChevronRight size={17}/></Link></div>
      <div className="department-grid">{tiles.map(item => <DepartmentTile key={item.id} item={item}/>)}<PrintingTile/></div>
    </section>
    {!!products.length && <section className="wrap featured-section section-spaced">
      <div className="section-top"><div><span className="section-accent"/><h2>{t("featured")}</h2></div>
        <Link className="view-link" href="/shop">{t("allProducts")}<ChevronRight size={17}/></Link></div>
      <div className="product-grid featured-grid">{products.map(product => <ProductCard key={product.id} product={product}/>)}</div>
    </section>}
    <section className="desk-section"><div className="wrap desk-inner"><Art name="printing" sizes="(min-width: 740px) 620px, 100vw"/>
      <div><p className="desk-kicker"><Wheat size={17}/>{t("desk")}</p><h2>{t("deskTitle")}</h2>
        <p>{t("deskCopy")}</p><div className="section-actions"><Link className="button primary" href="/services/printing#request">{t("printQuote")}</Link>
          <Link className="view-link" href="/services/online">{t("onlineHelp")}<ChevronRight size={17}/></Link></div>
      </div></div></section>
    <section className="wrap visit-section"><div className="section-top"><div><span className="section-accent"/><h2>{t("visit")}</h2></div>
      <Link className="view-link" href="/contact">{t("contactStore")}<ChevronRight size={17}/></Link></div>
      <p>{lang === "en" ? settings.name : settings.teluguName} · {settings.location}</p>
      <HomeLocation/>
    </section>
  </>;
}

import { LocationDetails as HomeLocation } from "./shell";
