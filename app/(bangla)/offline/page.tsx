import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Offline | NEWSBLOOM BD",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <main style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      padding: 24,
      background: "#f8faf8",
      color: "#102f23",
      textAlign: "center",
      fontFamily: "var(--font-hind-siliguri), sans-serif",
    }}>
      <section>
        <h1>NEWSBLOOM BD</h1>
        <h2>আপনি বর্তমানে অফলাইনে আছেন</h2>
        <p>ইন্টারনেট সংযোগ ফিরে এলে আবার চেষ্টা করুন।</p>
        <a href="/" style={{
          display: "inline-block",
          marginTop: 18,
          padding: "12px 24px",
          borderRadius: 8,
          background: "#102f23",
          color: "white",
          textDecoration: "none",
        }}>
          আবার চেষ্টা করুন
        </a>
      </section>
    </main>
  );
}
