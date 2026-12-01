"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { ServerMetrics } from "@/types/monitoring.types";
import { monitoringService } from "@/lib/api";

const STALE_MULTIPLIER = 3; // allow up to 3 missed polls before calling it "offline"

/**
 * Polls live server metrics from the API every `interval` ms.
 * Falls back gracefully if a request fails mid-stream.
 */
export function useMetrics(interval = 3000) {
  const [metrics, setMetrics] = useState<ServerMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  // Renamed from `isLive` — this only controls whether the polling loop
  // is running. It is NOT a connectivity/liveness signal.
  const [isPolling, setIsPolling] = useState(true);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Re-render on a ticking clock so staleness is re-evaluated even when
  // fetches keep failing and no new data/error state change occurs otherwise.
  const [, forceTick] = useState(0);

  const fetchMetrics = useCallback(async () => {
    // Cancel any in-flight request before starting a new one
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const data = await monitoringService.current();
      if (!data) {
        setMetrics(null);
        setError(null);
        return;
      }
      setMetrics(data);
      setError(null);
      setLastUpdatedAt(Date.now());
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      console.error(err);
      setError("Failed to fetch server metrics");
      // Deliberately do NOT clear `metrics` or `lastUpdatedAt` here —
      // isLive below handles staleness, and keeping the last known
      // values lets the UI show "last seen" data instead of blanking out.
    }
  }, []);

  useEffect(() => {
    if (!isPolling) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    // Immediate first fetch, then poll
    fetchMetrics();
    timerRef.current = setInterval(fetchMetrics, interval);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      abortRef.current?.abort();
    };
  }, [isPolling, interval, fetchMetrics]);

  // Tick every `interval` ms purely to re-evaluate staleness while polling
  // continues to fail (fetchMetrics won't otherwise trigger a re-render).
  useEffect(() => {
    if (!isPolling) return;
    const tick = setInterval(() => forceTick((n) => n + 1), interval);
    return () => clearInterval(tick);
  }, [isPolling, interval]);

  const pause = () => setIsPolling(false);
  const resume = () => setIsPolling(true);

  // Real connectivity signal: we have data, the last fetch didn't error,
  // and that data was updated recently enough to trust.
  const isStale =
    lastUpdatedAt === null ||
    Date.now() - lastUpdatedAt > interval * STALE_MULTIPLIER;

  const isLive = !!metrics && !error && !isStale;

  return { metrics, isLive, isPolling, error, lastUpdatedAt, pause, resume };
}
