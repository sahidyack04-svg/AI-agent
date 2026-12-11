"use client";

import { useEffect, useState } from "react";
import { useSettings } from "@/hooks/useSettings";
import { describeWeatherCode } from "@/lib/weather";

type Subject = { id: number; name: string };
type TimetableEntry = {
  id: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  label: string;
  subject: Subject | null;
};

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function SchedulePanel() {
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ dayOfWeek: 1, startTime: "09:00", endTime: "10:00", label: "", subjectId: "" });

  function load() {
    setLoading(true);
    Promise.all([
      fetch("/api/timetable").then((r) => r.json()),
      fetch("/api/subjects").then((r) => r.json()),
    ])
      .then(([t, s]) => {
        setEntries(t);
        setSubjects(s);
      })
      .catch(() => setError("Couldn't load the timetable."))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!form.label.trim()) return;
    setError(null);
    const res = await fetch("/api/timetable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        subjectId: form.subjectId ? Number(form.subjectId) : null,
      }),
    });
    if (!res.ok) {
      setError("Couldn't add that entry.");
      return;
    }
    setForm((f) => ({ ...f, label: "" }));
    load();
  }

  async function removeEntry(id: number) {
    await fetch(`/api/timetable?id=${id}`, { method: "DELETE" });
    load();
  }

  const today = new Date().getDay();
  const todayEntries = entries.filter((e) => e.dayOfWeek === today);
  const upcoming = entries.filter((e) => e.dayOfWeek !== today).slice(0, 6);

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading schedule…</div>;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Today&apos;s Schedule — {DAY_NAMES[today]}</h2>
        {todayEntries.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing scheduled for today yet. Add a class below.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {todayEntries.map((e) => (
              <li key={e.id} className="flex items-center justify-between rounded-lg bg-background px-3 py-2 text-sm">
                <span>
                  <strong>{e.startTime}–{e.endTime}</strong> · {e.label}
                  {e.subject && <span className="text-muted"> ({e.subject.name})</span>}
                </span>
                <button onClick={() => removeEntry(e.id)} className="text-xs text-muted hover:text-red-500">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-card-border bg-card p-5">
        <h2 className="text-sm font-medium">Upcoming Classes</h2>
        {upcoming.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No other classes in the timetable.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {upcoming.map((e) => (
              <li key={e.id} className="flex items-center justify-between rounded-lg bg-background px-3 py-2 text-sm">
                <span>
                  <strong>{DAY_NAMES[e.dayOfWeek]}</strong> {e.startTime}–{e.endTime} · {e.label}
                  {e.subject && <span className="text-muted"> ({e.subject.name})</span>}
                </span>
                <button onClick={() => removeEntry(e.id)} className="text-xs text-muted hover:text-red-500">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={addEntry} className="rounded-2xl border border-card-border bg-card p-5 space-y-3">
        <h2 className="text-sm font-medium">Add to timetable</h2>
        {error && <p className="text-xs text-red-500">{error}</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <select
            value={form.dayOfWeek}
            onChange={(e) => setForm((f) => ({ ...f, dayOfWeek: Number(e.target.value) }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          >
            {DAY_NAMES.map((d, i) => (
              <option key={i} value={i}>{d}</option>
            ))}
          </select>
          <input type="time" value={form.startTime} onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))} className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm" />
          <input type="time" value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm" />
          <select
            value={form.subjectId}
            onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          >
            <option value="">No subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            placeholder="Label (e.g. Lecture)"
            value={form.label}
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            className="rounded-lg border border-card-border bg-background px-2 py-1.5 text-sm"
          />
        </div>
        <button type="submit" className="rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-1.5 text-sm font-medium text-white">
          Add
        </button>
      </form>
    </div>
  );
}

type WeatherData = {
  current: { temperature_2m: number; relative_humidity_2m: number; weather_code: number; wind_speed_10m: number };
  daily: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; weather_code: number[] };
};

function WeatherPanel() {
  const { settings, update } = useSettings();
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function fetchWeather(lat: number, lon: number) {
    setLoading(true);
    setError(null);
    fetch(`/api/weather?lat=${lat}&lon=${lon}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setWeather(data);
      })
      .catch((e) => setError(e.message || "Couldn't fetch weather."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (settings.latitude != null && settings.longitude != null) {
      fetchWeather(settings.latitude, settings.longitude);
    }
  }, [settings.latitude, settings.longitude]);

  function requestLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation isn't supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        update({ latitude, longitude });
        // Resolves a real place name (city/state/country) for this
        // coordinate via free reverse geocoding — used by Location
        // Intelligence (local news, distance, AIRA's answers) and shown
        // next to the weather above. Best-effort: weather itself already
        // works from latitude/longitude alone even if this fails.
        fetch("/api/location/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: latitude, lon: longitude }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.resolved) update({ locationLabel: d.location.label });
          })
          .catch(() => {});
      },
      () => setError("Location permission denied. Enable it in your browser to see real weather."),
      { timeout: 10000 },
    );
  }

  function removeLocation() {
    update({ latitude: null, longitude: null, locationLabel: null });
    setWeather(null);
  }

  if (settings.latitude == null || settings.longitude == null) {
    return (
      <div className="rounded-2xl border border-card-border bg-card p-6 text-center">
        <p className="text-sm text-muted">Share your location to get real weather data from Open-Meteo (free, no API key).</p>
        <button onClick={requestLocation} className="mt-3 rounded-lg bg-gradient-to-br from-accent-sage to-accent-lavender px-4 py-2 text-sm font-medium text-white">
          Use my location
        </button>
        {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
      </div>
    );
  }

  if (loading) return <div className="rounded-2xl border border-card-border bg-card p-6 text-sm text-muted">Loading weather…</div>;
  if (error) return <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-500">{error}</div>;
  if (!weather) return null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-card-border bg-card p-6 text-center">
        <p className="text-4xl font-semibold">{Math.round(weather.current.temperature_2m)}°C</p>
        <p className="mt-1 text-sm text-muted">{describeWeatherCode(weather.current.weather_code)}</p>
        <p className="mt-2 text-xs text-muted">
          Humidity {weather.current.relative_humidity_2m}% · Wind {Math.round(weather.current.wind_speed_10m)} km/h
        </p>
      </div>
      <div className="grid grid-cols-5 gap-2">
        {weather.daily.time.map((date, i) => (
          <div key={date} className="rounded-xl border border-card-border bg-card p-2 text-center text-xs">
            <p className="text-muted">{new Date(date).toLocaleDateString(undefined, { weekday: "short" })}</p>
            <p className="mt-1">{Math.round(weather.daily.temperature_2m_max[i])}°</p>
            <p className="text-muted">{Math.round(weather.daily.temperature_2m_min[i])}°</p>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-4 text-xs text-muted">
        {settings.locationLabel && <span>{settings.locationLabel}</span>}
        <button onClick={requestLocation} className="font-medium text-deep-sage hover:underline">
          Update location
        </button>
        <button onClick={removeLocation} className="hover:text-red-500">
          Remove location
        </button>
      </div>
    </div>
  );
}

export default function ScheduleWeatherPanel() {
  const [tab, setTab] = useState<"schedule" | "weather">("schedule");
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-full border border-card-border bg-card p-1 text-sm">
        {(["schedule", "weather"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 capitalize transition-colors ${
              tab === t ? "bg-gradient-to-br from-accent-sage to-accent-lavender text-white" : "text-muted hover:text-foreground"
            }`}
          >
            {t === "schedule" ? "Schedule" : "Weather"}
          </button>
        ))}
      </div>
      {tab === "schedule" ? <SchedulePanel /> : <WeatherPanel />}
    </div>
  );
}
