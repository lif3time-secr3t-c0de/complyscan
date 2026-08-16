"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  Globe2,
  Layers3,
  ShieldAlert,
  ShieldCheck,
  Timer,
  TriangleAlert,
  ChevronDown,
  ChevronUp,
  Zap,
  Search,
  Radar,
} from "lucide-react";
import AppHeader from "@/components/AppHeader";
import { validateScanUrl } from "@/lib/urlValidator";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

function normalizeHttpUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

type DepthPreset = "quick" | "standard" | "deep";
type ScanFrequency = "once" | "daily" | "weekly" | "monthly";

const DEPTH_OPTIONS: { value: DepthPreset; label: string; desc: string; icon: any; pages: string; time: string }[] = [
  { value: "quick", label: "Quick", desc: "Homepage only", icon: Zap, pages: "1 page", time: "~10s" },
  { value: "standard", label: "Standard", desc: "Homepage + linked pages", icon: Search, pages: "Up to 50", time: "~1-2 min" },
  { value: "deep", label: "Deep", desc: "Full site crawl", icon: Radar, pages: "Up to 500", time: "~5-10 min" },
];

const FREQUENCY_OPTIONS: { value: ScanFrequency; label: string }[] = [
  { value: "once", label: "One-time scan" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

export default function LandingPage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [depth, setDepth] = useState<DepthPreset>("quick");
  const [frequency, setFrequency] = useState<ScanFrequency>("once");
  const router = useRouter();

  const normalizedPreview = useMemo(() => normalizeHttpUrl(url), [url]);

  const selectedDepth = DEPTH_OPTIONS.find((d) => d.value === depth)!;

  const handleScan = async () => {
    setError("");

    const validationError = validateScanUrl(url);
    if (validationError) {
      setError(validationError);
      return;
    }

    const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(normalized);
    } catch {
      setError("Use a valid URL like example.com or https://example.com.");
      return;
    }

    setLoading(true);
    try {
      const body: any = { url: parsedUrl.toString(), depth };
      if (depth !== "quick") {
        body.maxPages = depth === "standard" ? 50 : 500;
      }
      if (frequency !== "once") {
        body.frequency = frequency;
      }

      const response = await fetch(`${API_URL}/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error(`Scan request failed (${response.status})`);
      }

      const payload = await response.json();
      if (!payload.scanId) {
        throw new Error("Backend did not return a scan ID.");
      }

      router.push(`/report?id=${payload.scanId}`);
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "Failed to start scan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="pointer-events-none absolute inset-0 phx-grid opacity-30" />
      <div className="pointer-events-none absolute -left-24 top-16 h-64 w-64 rounded-full bg-secondary/30 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 top-40 h-72 w-72 rounded-full bg-primary/25 blur-3xl" />

      <AppHeader />

      <main className="relative mx-auto w-full max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:pt-12">
        <section className="grid gap-8 lg:grid-cols-[1.08fr_0.92fr]">
          <div className="phx-rise">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
              <ShieldCheck className="h-3.5 w-3.5" />
              Enterprise Compliance Audit Platform
            </p>

            <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">
              Comprehensive compliance audits with actionable technical evidence.
            </h1>

            <p className="mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
              Phoxsee analyzes cookies, trackers, scripts, consent mechanisms, privacy disclosures, and security configurations.
              Each finding is backed by technical evidence and mapped to relevant compliance requirements.
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              <div className="phx-frost rounded-xl p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Detection</p>
                <p className="mt-1 text-2xl font-bold">2,700+</p>
                <p className="text-xs text-muted-foreground">known cookie signatures</p>
              </div>
              <div className="phx-frost rounded-xl p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Coverage</p>
                <p className="mt-1 text-2xl font-bold">Multi-page</p>
                <p className="text-xs text-muted-foreground">crawl with BFS link discovery</p>
              </div>
              <div className="phx-frost rounded-xl p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Evidence</p>
                <p className="mt-1 text-2xl font-bold">Per-finding</p>
                <p className="text-xs text-muted-foreground">technical evidence & guidance</p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="phx-frost phx-rise phx-rise-delay-1 rounded-2xl p-5 sm:p-6">
              <p className="text-sm font-semibold">Start New Scan</p>
              <p className="mt-1 text-sm text-muted-foreground">Enter domain or URL. We normalize it for you.</p>

              <label
                htmlFor="scan-url"
                className="mb-2 mt-5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Website URL
              </label>
              <div className="flex rounded-xl border border-border bg-white">
                <span className="flex items-center px-3 text-muted-foreground">
                  <Globe2 className="h-4 w-4" />
                </span>
                <input
                  id="scan-url"
                  className="h-12 w-full rounded-r-xl bg-transparent pr-3 text-sm outline-none"
                  placeholder="example.com"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleScan()}
                  disabled={loading}
                />
              </div>

              {/* Advanced Options Toggle */}
              <button
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="mt-3 flex w-full items-center justify-between rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-muted/50"
              >
                <span>Advanced Options</span>
                {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>

              {/* Advanced Options Panel */}
              {showAdvanced && (
                <div className="mt-3 space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
                  {/* Crawl Depth */}
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Scan Depth
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {DEPTH_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const isSelected = depth === opt.value;
                        return (
                          <button
                            key={opt.value}
                            onClick={() => setDepth(opt.value)}
                            className={`flex flex-col items-center gap-1 rounded-lg border p-3 text-center transition ${
                              isSelected
                                ? "border-primary bg-primary/10 text-primary shadow-sm"
                                : "border-border/60 bg-background hover:border-primary/40"
                            }`}
                          >
                            <Icon className={`h-4 w-4 ${isSelected ? "text-primary" : "text-muted-foreground"}`} />
                            <span className="text-xs font-semibold">{opt.label}</span>
                            <span className="text-[10px] text-muted-foreground">{opt.pages}</span>
                            <span className="text-[10px] text-muted-foreground">{opt.time}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scan Frequency */}
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Scan Frequency
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {FREQUENCY_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => setFrequency(opt.value)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                            frequency === opt.value
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border/60 bg-background hover:border-primary/40"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-[10px] text-muted-foreground">
                    {selectedDepth.desc} &middot; {selectedDepth.pages} &middot; Est. {selectedDepth.time}
                    {frequency !== "once" && ` &middot; Repeats ${frequency}`}
                  </p>
                </div>
              )}

              <button
                onClick={handleScan}
                disabled={loading}
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Scanning..." : "Run Compliance Scan"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>

              {error ? (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{error}</p>
                </div>
              ) : (
                <p className="mt-4 text-xs text-muted-foreground">
                  Preview: <span className="phx-mono text-foreground">{normalizedPreview || "https://example.com"}</span>
                </p>
              )}

              <div className="mt-6 grid gap-2 text-xs text-muted-foreground">
                <p className="flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                  API: <span className="phx-mono text-foreground">{API_URL}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Timer className="h-3.5 w-3.5 text-primary" />
                  Typical processing time: {selectedDepth.time}
                </p>
              </div>
            </div>

            <div className="phx-frost phx-rise phx-rise-delay-2 rounded-2xl p-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Audit Pipeline</p>
              <div className="grid gap-2">
                <div className="flex items-center justify-between rounded-lg border border-border/70 bg-background/80 p-3">
                  <p className="text-sm">Crawler captures cookies, scripts, and page structure</p>
                  <Layers3 className="h-4 w-4 text-primary" />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/70 bg-background/80 p-3">
                  <p className="text-sm">Analyzer identifies technologies and maps to compliance requirements</p>
                  <ShieldAlert className="h-4 w-4 text-primary" />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/70 bg-background/80 p-3">
                  <p className="text-sm">Report delivers evidence-backed findings with remediation guidance</p>
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-10 rounded-2xl border border-border/80 bg-white/80 p-5 sm:p-7">
          <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Explore</p>
          <div className="grid gap-4 md:grid-cols-3">
            <Link
              href="/dashboard"
              className="rounded-xl border border-border/70 bg-background/70 p-4 transition hover:border-primary/40 hover:shadow-sm"
            >
              <p className="mb-2 text-sm font-semibold">Dashboard</p>
              <p className="text-sm text-muted-foreground">Track recent scans and risk trends.</p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                Open <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </Link>
            <Link
              href="/docs"
              className="rounded-xl border border-border/70 bg-background/70 p-4 transition hover:border-primary/40 hover:shadow-sm"
            >
              <p className="mb-2 text-sm font-semibold">API Docs</p>
              <p className="text-sm text-muted-foreground">Integrate scans in your own workflow.</p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                Read <BookOpen className="h-3.5 w-3.5" />
              </span>
            </Link>
            <Link
              href="/integrations"
              className="rounded-xl border border-border/70 bg-background/70 p-4 transition hover:border-primary/40 hover:shadow-sm"
            >
              <p className="mb-2 text-sm font-semibold">CI/CD Integrations</p>
              <p className="text-sm text-muted-foreground">Plug Phoxsee into your deployment pipeline.</p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                Setup <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
