import { NextResponse } from "next/server";
import { inventoryPreferences } from "@/lib/inventory-db";
import type { WeatherReading } from "@/lib/inventory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WeatherCache = { reading: WeatherReading; expires: number; lastModified: string | null };
const cached = new Map<string, WeatherCache>();
const pending = new Map<string, Promise<WeatherCache>>();
const coolingDown = new Map<string, number>();
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function readWeather(latitude: string, longitude: string, previous?: WeatherCache): Promise<WeatherCache> {
  const url = new URL("https://api.met.no/weatherapi/locationforecast/2.0/compact");
  url.search = new URLSearchParams({ lat: latitude, lon: longitude }).toString();
  const contact = process.env.INVENTORY_WEATHER_CONTACT?.trim();
  const headers = new Headers({ "User-Agent": `LakkyShopInventory/1.0${contact ? ` (${contact})` : ""}` });
  if (previous?.lastModified) headers.set("If-Modified-Since", previous.lastModified);
  const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(6000) });
  const expires = Math.max(Date.now() + 10 * 60_000, Date.parse(response.headers.get("expires") ?? "") || 0);
  if (response.status === 304 && previous) return { ...previous, expires };
  if (!response.ok) throw new Error(`Weather service returned ${response.status}`);
  const info = await response.json();
  const point = info.properties?.timeseries?.[0];
  const instant = point?.data?.instant?.details;
  if (!Number.isFinite(Date.parse(point?.time)) || !Number.isFinite(instant?.air_temperature) ||
      !Number.isFinite(instant?.relative_humidity) || !Number.isFinite(instant?.wind_speed)) {
    throw new Error("Unexpected weather data");
  }
  const symbol = point.data?.next_1_hours?.summary?.symbol_code ?? point.data?.next_6_hours?.summary?.symbol_code;
  return {
    expires, lastModified: response.headers.get("last-modified"),
    reading: {
      observedAt: point.time, temperature: instant.air_temperature,
      humidity: instant.relative_humidity, wind: instant.wind_speed * 3.6,
      symbol: typeof symbol === "string" ? symbol : ""
    }
  };
}

const unavailable = () => json({ error: "Weather is temporarily unavailable." }, 503);

export async function GET() {
  try {
    const { weatherLocation } = inventoryPreferences();
    if (!weatherLocation) return json({ reading: null });
    const latitude = weatherLocation.latitude.toFixed(4);
    const longitude = weatherLocation.longitude.toFixed(4);
    const key = `${latitude},${longitude}`;
    const previous = cached.get(key);
    if (previous && previous.expires > Date.now()) return json({ reading: previous.reading, stale: false });
    if ((coolingDown.get(key) ?? 0) > Date.now()) return previous ? json({ reading: previous.reading, stale: true }) : unavailable();
    const active = pending.get(key) ?? readWeather(latitude, longitude, previous);
    pending.set(key, active);
    try {
      const value = await active;
      if (cached.size >= 16) cached.delete(cached.keys().next().value!);
      cached.set(key, value);
      coolingDown.delete(key);
      return json({ reading: value.reading, stale: false });
    } catch {
      if (coolingDown.size >= 16) coolingDown.delete(coolingDown.keys().next().value!);
      coolingDown.set(key, Date.now() + 60_000);
      return previous ? json({ reading: previous.reading, stale: true }) : unavailable();
    } finally {
      pending.delete(key);
    }
  } catch {
    return unavailable();
  }
}
