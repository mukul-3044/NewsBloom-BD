"use client";

import { useEffect,useState } from "react";

const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function decodeKey(value: string): Uint8Array {
  const padding = "=".repeat((4-value.length%4)%4);
  const raw = window.atob(
    (value+padding).replace(/-/g,"+").replace(/_/g,"/")
  );
  const output = new Uint8Array(raw.length);
  for (let i=0;i<raw.length;i++) output[i] = raw.charCodeAt(i);
  return output;
}

export default function PushSubscribe() {
  const [supported,setSupported] = useState(false);
  const [subscribed,setSubscribed] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");

  useEffect(() => {
    if (
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window
    ) {
      setSupported(true);
      navigator.serviceWorker.ready
        .then(reg => reg.pushManager.getSubscription())
        .then(subscription => setSubscribed(Boolean(subscription)))
        .catch(() => {});
    }
  },[]);

  if (!publicKey || !supported) return null;

  async function toggleSubscription() {
    setBusy(true);
    setMessage("");

    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();

      if (existing) {
        const response = await fetch("/api/push/subscription",{
          method:"DELETE",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({endpoint:existing.endpoint})
        });

        if (!response.ok) throw new Error("Unsubscribe failed");

        await existing.unsubscribe();
        setSubscribed(false);
        setMessage("নোটিফিকেশন বন্ধ হয়েছে।");
        return;
      }

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error("নোটিফিকেশনের অনুমতি দেওয়া হয়নি।");
      }

      if (!publicKey) {
        throw new Error("Push notification configuration unavailable.");
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly:true,
        applicationServerKey:decodeKey(publicKey) as BufferSource
      });

      const response = await fetch("/api/push/subscription",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({subscription:subscription.toJSON()})
      });

      if (!response.ok) {
        await subscription.unsubscribe();
        throw new Error("Subscription সংরক্ষণ করা যায়নি।");
      }

      setSubscribed(true);
      setMessage("Breaking News নোটিফিকেশন চালু হয়েছে।");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "একটি সমস্যা হয়েছে।"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside style={{
      position:"fixed",right:16,bottom:16,zIndex:50,
      maxWidth:280,background:"#102f23",color:"#fff",
      padding:12,borderRadius:12,boxShadow:"0 4px 20px #0003"
    }}>
      <button
        type="button"
        onClick={toggleSubscription}
        disabled={busy}
        style={{
          border:0,background:"transparent",color:"white",
          cursor:"pointer",fontWeight:700
        }}
      >
        {busy ? "অপেক্ষা করুন..." :
          subscribed ? "নোটিফিকেশন বন্ধ করুন" :
          "Breaking News পেতে Subscribe করুন"}
      </button>
      {message && (
        <p role="status" style={{fontSize:12,margin:"8px 0 0"}}>
          {message}
        </p>
      )}
    </aside>
  );
}
