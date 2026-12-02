"use client";

import { Cloud, CloudRain, CloudSun, Droplets, MapPin, Moon, RefreshCw, Sun, Wind } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { indiaTimeZone, weatherCities, type WeatherLocation, type WeatherReading } from "@/lib/inventory";

function weatherDescription(symbol: string) {
  if (symbol.includes("thunder")) return "Thunderstorms";
  if (symbol.includes("rain") || symbol.includes("sleet")) return "Rain";
  if (symbol.includes("snow")) return "Snow";
  if (symbol.includes("fog")) return "Fog";
  if (symbol.startsWith("clearsky")) return "Clear skies";
  if (symbol.startsWith("fair") || symbol.startsWith("partlycloudy")) return "Partly cloudy";
  return symbol === "cloudy" ? "Cloudy" : "Local conditions";
}

const observationTime = new Intl.DateTimeFormat("en-IN", { timeZone: indiaTimeZone, hour: "numeric", minute: "numeric" });

function WeatherConditions() {
  const [weather, setWeather] = useState<{ reading?: WeatherReading; stale?: boolean; error?: string }>({});
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/api/weather", { cache: "no-store", signal: controller.signal });
        const status = await response.json();
        if (!controller.signal.aborted) setWeather(status);
      } catch {
        if (!controller.signal.aborted) setWeather(previous => previous.reading ? { ...previous, stale: true } : { error: "Weather could not be loaded." });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 10 * 60 * 1000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [refresh]);

  const reading = weather.reading;
  if (!reading) return <div className="inv-weather-wait" aria-live="polite">
    <p>{loading ? "Loading current conditions…" : weather.error ?? "Weather is temporarily unavailable."}</p>
    {!loading && <button className="inv-clean-button" type="button" onClick={() => { setLoading(true); setRefresh(refresh + 1); }}>
      <RefreshCw size={14} aria-hidden/> Try again
    </button>}
  </div>;

  const RainOrCloud = reading.symbol.includes("rain") || reading.symbol.includes("thunder") ? CloudRain : Cloud;
  const WeatherIcon = reading.symbol.startsWith("clearsky") ? reading.symbol.includes("night") ? Moon : Sun :
    reading.symbol.startsWith("fair") || reading.symbol.startsWith("partlycloudy") ? CloudSun : RainOrCloud;
  return <div className="inv-weather-reading">
    <div className="inv-weather-main"><strong>{Math.round(reading.temperature)}°C</strong><WeatherIcon size={42} strokeWidth={1.35} aria-hidden/></div>
    <p>{weatherDescription(reading.symbol)}</p>
    <div className="inv-weather-details"><span><Droplets size={15} aria-hidden/> {Math.round(reading.humidity)}% humidity</span>
      <span><Wind size={15} aria-hidden/> {Math.round(reading.wind)} km/h</span></div>
    <div className="inv-weather-source"><span>{weather.stale ? "Last available " : "Updated "}{observationTime.format(new Date(reading.observedAt))} IST</span>
      <span><a href="https://api.met.no/weatherapi/locationforecast/2.0/documentation" target="_blank" rel="noreferrer">MET Norway</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></span></div>
  </div>;
}

export function InventoryWeather({ location, ready, onSave }: {
  location: WeatherLocation | null; ready: boolean; onSave: (next: WeatherLocation | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const custom = city === "other";

  async function commit(next: WeatherLocation | null) {
    setBusy(true);
    setError("");
    try {
      await onSave(next);
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The weather location could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = custom
      ? { name: String(form.get("name")), latitude: Number(form.get("latitude")), longitude: Number(form.get("longitude")) }
      : weatherCities.find(item => item.name === city);
    if (next) void commit(next);
  }

  return <section className="inv-card inv-weather" aria-labelledby="weather-heading">
    <header><div className="inv-side-icon"><CloudSun size={19}/></div><h2 id="weather-heading">Local weather</h2></header>
    {location && !editing ? <>
      <p className="inv-weather-location"><MapPin size={15}/> {location.name}</p>
      <WeatherConditions key={`${location.latitude},${location.longitude}`}/>
      <button className="inv-clean-button" type="button" disabled={!ready} onClick={() => { setEditing(true); setCity(weatherCities.some(item => item.name === location.name) ? location.name : "other"); }}>Change location</button>
    </> : editing ? <form method="post" className="inv-weather-form" onSubmit={submit}>
      <label>City<select aria-label="Weather city" value={city} onChange={event => setCity(event.target.value)} required>
        <option value="">Choose a city</option>
        {weatherCities.map(item => <option key={item.name}>{item.name}</option>)}
        <option value="other">Other location</option>
      </select></label>
      {custom && <><label>Location name<input name="name" maxLength={80} required defaultValue={location?.name}/></label>
        <div className="inv-form-row"><label>Latitude<input name="latitude" type="number" min={-90} max={90} step="any" required defaultValue={location?.latitude}/></label>
          <label>Longitude<input name="longitude" type="number" min={-180} max={180} step="any" required defaultValue={location?.longitude}/></label></div></>}
      {error && <p className="inv-error" role="alert">{error}</p>}
      <div className="inv-weather-actions"><button type="submit" className="inv-button inv-primary" disabled={busy || !city}>Save location</button>
        <button className="inv-clean-button" type="button" disabled={busy} onClick={() => { setEditing(false); setError(""); }}>Cancel</button></div>
      {location && <button className="inv-clean-button" type="button" disabled={busy} onClick={() => void commit(null)}>Clear location</button>}
    </form> : <>
      <p className="inv-weather-placeholder">Choose your shop’s location to see current conditions.</p>
      <button className="inv-button inv-secondary inv-weather-set" type="button" disabled={!ready} onClick={() => setEditing(true)}><MapPin size={15}/> Set location</button>
    </>}
  </section>;
}
