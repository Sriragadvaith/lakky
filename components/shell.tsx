"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { BadgeIndianRupee, ChevronDown, Clock3, Contact, Globe2, Home, MapPin, Menu, Phone, Printer, Search, ShoppingBag, Store, Wheat, X } from "lucide-react";
import { departmentFor } from "@/lib/departments";
import { matches, whatsappLink } from "@/lib/business";
import type { Label } from "@/lib/i18n";
import { useCatalogue, useStore } from "./store";

export const serviceHref = (id: string, group: "printing" | "online") => `/services/${group}/${id}`;
const navigation: [Label, string][] = [
  ["home", "/"], ["shop", "/shop"], ["departments", "/departments"], ["printing", "/services/printing"],
  ["online", "/services/online"], ["about", "/about"], ["contact", "/contact"]
];
const bottom = [
  ["home", "/", Home], ["shop", "/shop", Store], ["services", "/services", Printer], ["cart", "/cart", ShoppingBag], ["contact", "/contact", Contact]
] as const;

export function Brand() {
  const { settings, lang, t } = useStore();
  const [failedLogo, setFailedLogo] = useState("");
  return <Link href="/" className="brand">
    <span className="brand-mark">{settings.logo && settings.logo !== failedLogo ? <Image src={settings.logo}
      alt="" width={40} height={40} unoptimized referrerPolicy="no-referrer" onError={() => setFailedLogo(settings.logo)}/>
      : <Wheat size={26} strokeWidth={1.45} aria-hidden/>}</span>
    <span><strong>{lang === "te" ? settings.teluguName : settings.name}</strong><small>{t("subtitle")}</small></span>
  </Link>;
}

function SearchBar() {
  const { t, lang, services } = useStore();
  const products = useCatalogue();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const suggestions = query.trim() ? [
    ...products.filter(product => matches(query, product.name.en, product.name.te, product.brand, ...product.aliases))
      .slice(0, 4).map(product => ({ title: product.name[lang], href: `/product/${product.id}` })),
    ...services.filter(service => service.active && matches(query, service.name.en, service.name.te,
      service.id === "bill-assistance" ? "current bill" : "", service.description.en))
      .slice(0, 3).map(service => ({ title: service.name[lang], href: serviceHref(service.id, service.group) }))
  ] : [];
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    if (term) router.push(`/search?q=${encodeURIComponent(term)}`);
    setOpen(false);
  }
  function searchKeys(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      field.current?.focus();
      setOpen(false);
      return;
    }
    if (!open || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>(".suggestions a"));
    if (!links.length) return;
    event.preventDefault();
    const current = links.findIndex(link => link === document.activeElement);
    const next = event.key === "ArrowDown" ? current + 1 : current < 0 ? links.length - 1 : current - 1;
    if (next < 0 || next >= links.length) field.current?.focus();
    else links[next].focus();
  }
  return <form role="search" action="/search" method="get" className="header-search" onSubmit={search} onFocus={() => setOpen(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={searchKeys}>
    <input ref={field} type="search" name="q" id={id} maxLength={100} aria-label={t("search")} placeholder={t("searchHint")} onChange={event => { setQuery(event.target.value); setOpen(true); }}/>
    <button type="submit" aria-label={t("search")}><Search size={19}/></button>
    {open && suggestions.length > 0 && <ul className="suggestions" aria-label={t("searchResults")}>
      {suggestions.map(item => <li key={item.href}><Link prefetch={false} onClick={() => setOpen(false)} href={item.href}>{item.title}</Link></li>)}
    </ul>}
  </form>;
}

export function LocationDetails() {
  const { t, settings } = useStore();
  const whatsapp = whatsappLink(settings.whatsapp);
  return <div className="location-grid">
    <div><MapPin aria-hidden/><h3>{t("location")}</h3><p>{settings.address || settings.location}</p>
      {settings.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`}>{t("location")}</a>}</div>
    <div><Clock3 aria-hidden/><h3>{t("hours")}</h3><p>{settings.hours || t("pendingDetails")}</p></div>
    <div><Phone aria-hidden/><h3>{t("contact")}</h3><p>{settings.phone ? <a href={`tel:${settings.phone}`}>{settings.phone}</a> : t("pendingDetails")}</p>
      {whatsapp && <a href={whatsapp}>{t("whatsapp")}</a>}</div>
    <div><ShoppingBag aria-hidden/><h3>{t("pickupDelivery")}</h3><p>{t("pickupAvailable")}</p>
      {settings.delivery && settings.cod && <p>{settings.deliveryArea || t("deliveryAvailable")}</p>}</div>
  </div>;
}

export function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang, demo, settings, cart } = useStore();
  const path = usePathname();
  const [menuPath, setMenuPath] = useState<string>();
  const menuButton = useRef<HTMLButtonElement>(null);
  const open = menuPath === path;
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  function currentSection(href: string) {
    if (path === href) return "page";
    if (href === "/shop" && (path === "/search" || path.startsWith("/product/"))) return "location";
    return href !== "/" && path.startsWith(href + "/") ? "location" : undefined;
  }
  return <>
    <a className="skip-link" href="#main">{t("skip")}</a>
    <header className="header" onKeyDown={event => {
      if (open && event.key === "Escape" && !event.defaultPrevented) {
        setMenuPath(undefined);
        menuButton.current?.focus();
      }
    }}>
      <div className="utility"><div className="wrap utility-inner">
        <span className="utility-location"><MapPin size={14}/>{settings.location}</span>
        {demo && <span className="demo-note">{t("demo")}</span>}
        <button type="button" className="language" onClick={() => setLang(lang === "en" ? "te" : "en")} aria-label={lang === "en" ? "తెలుగు · Switch to Telugu" : "English · Switch to English"}>
          <Globe2 size={15}/><span lang={lang === "en" ? "te" : "en"}>{lang === "en" ? "తెలుగు" : "English"}</span><ChevronDown size={13}/>
        </button>
      </div></div>
      <div className="wrap header-main">
        <Brand/><SearchBar/>
        <div className="header-actions">
          <Link href="/contact" className="header-contact"><Phone size={19}/><span>{t("contact")}</span></Link>
          <Link href="/cart" className="header-cart"><ShoppingBag aria-hidden="true" size={21}/><span className="header-cart-label">{t("cart")}</span>{" "}<span className="header-cart-count">{count}</span></Link>
          <button ref={menuButton} className="menu-toggle" type="button" aria-label={t(open ? "closeMenu" : "menu")} aria-expanded={open}
            aria-controls="primary-navigation" onClick={() => setMenuPath(open ? undefined : path)}>
            {open ? <X size={23}/> : <Menu size={23}/>}
          </button>
        </div>
      </div>
      <nav id="primary-navigation" className={open ? "nav nav-open" : "nav"} aria-label={t("primaryNav")}>
        <div className="wrap">{navigation.map(([label, href]) => <Link key={href} href={href} aria-current={currentSection(href)} onClick={() => setMenuPath(undefined)}>
          {t(label)}
        </Link>)}</div>
      </nav>
    </header>
    <main id="main" tabIndex={-1}>{children}</main>
    <footer className="footer">
      <div className="wrap footer-grid">
        <div><Brand/><p>{t("tagline")}</p><p>{settings.address || settings.location}{settings.phone && <><br/><a href={`tel:${settings.phone}`}>{settings.phone}</a></>}</p></div>
        <div><h2>{t("departments")}</h2>{settings.featuredDepartments.map(id => { const item = departmentFor(id); return item && <Link href={`/departments/${id}`} key={id}>{item.short[lang]}</Link>; })}<Link href="/departments">{t("allDepartments")}</Link></div>
        <div><h2>{t("services")}</h2><Link href="/services/printing">{t("printing")}</Link><Link href="/services/online">{t("online")}</Link><Link href="/contact">{t("contact")}</Link><Link href="/admin">{t("staff")}</Link></div>
        <div><h2>{t("policies")}</h2><Link href="/privacy">{t("privacy")}</Link><Link href="/terms">{t("terms")}</Link><Link href="/delivery-refunds">{t("refunds")}</Link></div>
      </div>
      <div className="wrap footer-end"><span>© {settings.name}</span>{demo && <span>{t("demo")}</span>}</div>
    </footer>
    <nav className="bottom-nav" aria-label={t("quickNav")}>{bottom.map(([label, href, Icon]) => <Link key={href} href={href} aria-current={currentSection(href)}>
      <Icon size={20}/><span>{t(label === "shop" ? "results" : label)}{label === "cart" && count > 0 ? ` (${count})` : ""}</span>
    </Link>)}</nav>
  </>;
}

export const serviceIcon = (group: "printing" | "online", id: string) => group === "printing" ? Printer : id.includes("bill") ? BadgeIndianRupee : Globe2;
