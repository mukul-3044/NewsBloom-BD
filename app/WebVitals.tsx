"use client";

import { useReportWebVitals } from "next/web-vitals";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

export default function WebVitals() {
  useReportWebVitals(metric => {
    const parameters = {
      event_category: "Web Vitals",
      event_label: metric.id,
      metric_id: metric.id,
      metric_value: metric.value,
      metric_delta: metric.delta,
      value: Math.round(
        metric.name === "CLS" ? metric.value * 1000 : metric.value
      ),
      non_interaction: true,
    };

    if (typeof window.gtag === "function") {
      window.gtag("event", metric.name, parameters);
    } else {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(["event", metric.name, parameters]);
    }
  });

  return null;
}
