import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function endpointHash(endpoint: string) {
  return createHash("sha256").update(endpoint).digest("hex");
}

function validEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 4096) return false;

  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    return url.protocol === "https:" && (
      host === "fcm.googleapis.com" ||
      host.endsWith(".googleapis.com") ||
      host.endsWith(".mozilla.com") ||
      host.endsWith(".notify.windows.com") ||
      host.endsWith(".push.apple.com")
    );
  } catch {
    return false;
  }
}

function checkOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) return null;

  return createClient(url,key,{
    auth:{persistSession:false,autoRefreshToken:false}
  });
}

export async function POST(request: Request) {
  if (!checkOrigin(request)) {
    return NextResponse.json({error:"Forbidden"},{status:403});
  }

  try {
    const body = await request.json();
    const subscription = body.subscription;
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;

    if (
      !validEndpoint(endpoint) ||
      typeof p256dh !== "string" || p256dh.length > 256 ||
      typeof auth !== "string" || auth.length > 256
    ) {
      return NextResponse.json({error:"Invalid subscription"},{status:400});
    }

    const admin = getAdmin();
    if (!admin) {
      return NextResponse.json({error:"Service unavailable"},{status:503});
    }

    const {error} = await admin
      .from("nb_push_subscriptions")
      .upsert({
        endpoint_hash:endpointHash(endpoint),
        endpoint,
        p256dh,
        auth,
        user_agent:request.headers.get("user-agent")?.slice(0,300) || null,
        updated_at:new Date().toISOString()
      },{onConflict:"endpoint_hash"});

    if (error) throw error;

    return NextResponse.json({ok:true});
  } catch {
    return NextResponse.json({error:"Subscription could not be saved"},{status:503});
  }
}

export async function DELETE(request: Request) {
  if (!checkOrigin(request)) {
    return NextResponse.json({error:"Forbidden"},{status:403});
  }

  try {
    const body = await request.json();
    const endpoint = body.endpoint;

    if (!validEndpoint(endpoint)) {
      return NextResponse.json({error:"Invalid endpoint"},{status:400});
    }

    const admin = getAdmin();
    if (!admin) {
      return NextResponse.json({error:"Service unavailable"},{status:503});
    }

    const {error} = await admin
      .from("nb_push_subscriptions")
      .delete()
      .eq("endpoint_hash",endpointHash(endpoint));

    if (error) throw error;

    return NextResponse.json({ok:true});
  } catch {
    return NextResponse.json({error:"Unsubscribe failed"},{status:503});
  }
}
