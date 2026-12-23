"use client";

import { useEffect, useState } from "react";

/** Tracks document.visibilityState so ambient background animations can
 * pause (not unmount — CSS animation-play-state preserves position) while
 * the tab isn't visible, instead of burning CPU/battery off-screen. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  return visible;
}
