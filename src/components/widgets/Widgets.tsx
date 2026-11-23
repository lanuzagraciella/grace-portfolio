"use client";

import { useEffect, useRef, useState } from "react";
import { useWidgetTheme, WidgetShell } from "./WidgetShell";

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

const card = "rounded-[28px] border-[3px] border-[#654635] shadow-[0_8px_0_rgb(101_70_53/.2)]";

export function DigitalClock() {
  const { theme, params } = useWidgetTheme("butter");
  const now = useNow();
  const h24 = params.get("format") === "24";
  const showDate = params.get("date") !== "0";
  const time = now?.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: !h24 }) ?? "--:--";
  return (
    <WidgetShell bg={theme.bg}>
      <div className={`${card} px-10 py-6 text-center`} style={{ background: theme.card }}>
        <p className="font-display text-[clamp(40px,14vw,96px)] font-bold leading-none tabular-nums" style={{ color: theme.ink }}>{time}</p>
        {showDate && <p className="hand mt-1 text-2xl text-cocoa-soft">{now?.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>}
      </div>
    </WidgetShell>
  );
}

export function AnalogClock() {
  const { theme } = useWidgetTheme("olive");
  const now = useNow(250);
  const s = now ? now.getSeconds() + now.getMilliseconds() / 1000 : 0;
  const m = now ? now.getMinutes() + s / 60 : 0;
  const h = now ? (now.getHours() % 12) + m / 60 : 0;
  return (
    <WidgetShell bg={theme.bg}>
      <svg viewBox="0 0 200 200" className="w-[min(90vw,90vh)] max-w-[420px]" role="img" aria-label={now ? `The time is ${now.toLocaleTimeString()}` : "Clock"}>
        <circle cx="100" cy="100" r="92" fill={theme.card} stroke={theme.soft} strokeWidth="10" />
        <circle cx="100" cy="100" r="92" fill="none" stroke="#654635" strokeWidth="3" />
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1="100" y1="18" x2="100" y2={i % 3 ? 26 : 32} stroke="#654635" strokeWidth={i % 3 ? 2 : 4} strokeLinecap="round" transform={`rotate(${i * 30} 100 100)`} />
        ))}
        <line x1="100" y1="100" x2="100" y2="56" stroke="#654635" strokeWidth="6" strokeLinecap="round" transform={`rotate(${h * 30} 100 100)`} />
        <line x1="100" y1="100" x2="100" y2="34" stroke="#654635" strokeWidth="4" strokeLinecap="round" transform={`rotate(${m * 6} 100 100)`} />
        <line x1="100" y1="112" x2="100" y2="30" stroke={theme.ink} strokeWidth="2" strokeLinecap="round" transform={`rotate(${s * 6} 100 100)`} />
        <circle cx="100" cy="100" r="6" fill={theme.ink} stroke="#654635" strokeWidth="2" />
      </svg>
    </WidgetShell>
  );
}

export function Pomodoro() {
  const { theme, params } = useWidgetTheme("terracotta");
  const focus = Math.min(180, Math.max(1, Number(params.get("focus")) || 25));
  const brk = Math.min(60, Math.max(1, Number(params.get("break")) || 5));
  const [mode, setMode] = useState<"focus" | "break">("focus");
  const [left, setLeft] = useState(focus * 60);
  const [running, setRunning] = useState(false);
  const [rounds, setRounds] = useState(0);
  const endAt = useRef(0);

  useEffect(() => {
    if (!running) return;
    endAt.current = Date.now() + left * 1000;
    const id = setInterval(() => {
      const rem = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(rem);
      if (rem === 0) {
        ding();
        setRunning(false);
        if (mode === "focus") { setRounds((r) => r + 1); setMode("break"); setLeft(brk * 60); }
        else { setMode("focus"); setLeft(focus * 60); }
      }
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const total = (mode === "focus" ? focus : brk) * 60;
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const reset = () => { setRunning(false); setLeft(total); };
  const btn = "rounded-full border-[3px] border-[#654635] px-5 py-2 font-display font-bold shadow-[0_4px_0_#654635] active:translate-y-1 active:shadow-none";

  return (
    <WidgetShell bg={theme.bg}>
      <div className={`${card} w-full max-w-sm px-6 py-6 text-center`} style={{ background: theme.card }}>
        <p className="font-display text-sm font-bold uppercase tracking-[0.25em]" style={{ color: theme.ink }}>{mode === "focus" ? "focus time" : "tea break"}</p>
        <div className="relative mx-auto my-3 h-3 w-full overflow-hidden rounded-full bg-[#654635]/10">
          <div className="h-full rounded-full transition-[width]" style={{ width: `${(1 - left / total) * 100}%`, background: theme.soft }} />
        </div>
        <p className="font-display text-[clamp(48px,16vw,88px)] font-bold leading-none tabular-nums" style={{ color: theme.ink }} aria-live="off">{mm}:{ss}</p>
        <p className="hand mt-1 text-xl text-cocoa-soft">round {rounds + (mode === "focus" ? 1 : 0)} · {rounds} done</p>
        <div className="mt-4 flex justify-center gap-3">
          <button className={btn} style={{ background: theme.soft, color: "#fffdf7" }} onClick={() => setRunning((r) => !r)}>{running ? "Pause" : "Start"}</button>
          <button className={btn} style={{ background: theme.card, color: "#654635" }} onClick={reset}>Reset</button>
        </div>
      </div>
    </WidgetShell>
  );
}

function ding() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = 880; o.type = "sine";
    g.gain.setValueAtTime(0.25, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 1.2);
  } catch { /* audio blocked — that's okay */ }
}

export function Countdown() {
  const { theme, params } = useWidgetTheme("blush");
  const now = useNow(1000);
  const label = (params.get("label") ?? "the big day").slice(0, 40);
  const to = new Date(params.get("to") ?? `${new Date().getFullYear() + 1}-01-01`);
  const valid = !Number.isNaN(to.getTime());
  const diff = now && valid ? Math.max(0, to.getTime() - now.getTime()) : 0;
  const d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24, m = Math.floor(diff / 6e4) % 60;
  return (
    <WidgetShell bg={theme.bg}>
      <div className={`${card} px-8 py-6 text-center`} style={{ background: theme.card }}>
        {now && valid && diff === 0 ? (
          <p className="font-display text-4xl font-bold" style={{ color: theme.ink }}>It&apos;s here! ✿</p>
        ) : (
          <>
            <div className="flex items-end justify-center gap-4">
              {[[d, "days"], [h, "hrs"], [m, "min"]].map(([v, u]) => (
                <div key={u as string}>
                  <p className="font-display text-[clamp(36px,12vw,72px)] font-bold leading-none tabular-nums" style={{ color: theme.ink }}>{now ? v : "–"}</p>
                  <p className="text-xs font-bold uppercase tracking-widest text-cocoa-soft">{u}</p>
                </div>
              ))}
            </div>
            <p className="hand mt-2 text-2xl text-cocoa-soft">until {label}</p>
          </>
        )}
      </div>
    </WidgetShell>
  );
}
