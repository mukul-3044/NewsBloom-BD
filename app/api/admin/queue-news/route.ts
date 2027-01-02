import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({error:"Forbidden"},{status:403});
  }

  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer\s+(\S+)$/i)?.[1];

  if (!token) {
    return NextResponse.json({error:"Authentication required"},{status:401});
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anon || !secret) {
    return NextResponse.json({error:"Server configuration unavailable"},{status:503});
  }

  try {
    const userClient = createClient(url,anon,{
      global:{headers:{Authorization:`Bearer ${token}`}},
      auth:{persistSession:false,autoRefreshToken:false}
    });

    const {data:auth,error:authError} = await userClient.auth.getUser(token);

    if (authError || !auth.user) {
      return NextResponse.json({error:"Invalid session"},{status:401});
    }

    const {data:active,error:activeError} =
      await userClient.rpc("nb_account_is_active");

    if (activeError || active !== true) {
      return NextResponse.json({error:"Inactive account"},{status:403});
    }

    const {data:profile,error:profileError} = await userClient
      .from("profiles")
      .select("role")
      .eq("id",auth.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      return NextResponse.json({error:"Access denied"},{status:403});
    }

    let allowed = profile.role === "admin" || profile.role === "editor";

    if (profile.role === "journalist") {
      const {data:permission,error} = await userClient
        .from("journalist_permissions")
        .select("author_id,can_publish")
        .eq("user_id",auth.user.id)
        .maybeSingle();

      if (!error && permission?.can_publish === true) {
        const {data:author,error:authorError} = await userClient
          .from("authors")
          .select("is_active")
          .eq("id",permission.author_id)
          .maybeSingle();

        allowed = !authorError && author?.is_active === true;
      }
    }

    if (!allowed) {
      return NextResponse.json({error:"Publishing permission required"},{status:403});
    }

    const body = await request.json();
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";

    if (!slug || slug.length > 180) {
      return NextResponse.json({error:"Invalid article slug"},{status:400});
    }

    const admin = createClient(url,secret,{
      auth:{persistSession:false,autoRefreshToken:false}
    });

    const {data:story,error:storyError} = await admin
      .from("stories")
      .select("id,slug,status,is_breaking")
      .eq("slug",slug)
      .maybeSingle();

    if (storyError || !story || story.status !== "published") {
      return NextResponse.json({error:"Published article not found"},{status:404});
    }

    const channels = ["facebook"];
    if (story.is_breaking) channels.push("webpush");

    // Reactivate blocked jobs separately.
    const {error:blockedResetError} = await admin
      .from("nb_news_integration_jobs")
      .update({
        status:"pending",
        attempts:0,
        next_attempt_at:new Date().toISOString(),
        last_error:null,
        updated_at:new Date().toISOString()
      })
      .eq("story_id",story.id)
      .in("channel",channels)
      .eq("status","blocked");

    if (blockedResetError) throw blockedResetError;

    // Retry ordinary failed jobs only.
    // Manual-review and stale jobs require reconciliation.
    const {error:failedResetError} = await admin
      .from("nb_news_integration_jobs")
      .update({
        status:"pending",
        attempts:0,
        next_attempt_at:new Date().toISOString(),
        last_error:null,
        updated_at:new Date().toISOString()
      })
      .eq("story_id",story.id)
      .in("channel",channels)
      .eq("status","failed")
      .or(
        "last_error.is.null,and(last_error.not.ilike.%MANUAL_REVIEW_REQUIRED:%,last_error.not.ilike.%STALE_PROCESSING:%)"
      );

    if (failedResetError) throw failedResetError;

    const {error:queueError} = await admin
      .from("nb_news_integration_jobs")
      .upsert(
        channels.map(channel => ({
          story_id:story.id,
          channel,
          status:"pending"
        })),
        {onConflict:"story_id,channel",ignoreDuplicates:true}
      );

    if (queueError) throw queueError;

    let workerTriggered = false;
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret) {
      try {
        const worker = await fetch(
          new URL("/api/cron/process-news-integrations",request.url),
          {
            method:"POST",
            headers:{Authorization:`Bearer ${cronSecret}`},
            cache:"no-store",
            signal:AbortSignal.timeout(20000)
          }
        );
        workerTriggered = worker.ok;
      } catch {
        workerTriggered = false;
      }
    }

    return NextResponse.json({
      ok:true,
      queued:channels,
      workerTriggered
    },{status:202});

  } catch (error) {
    console.error("Admin news queue error:", error);
    return NextResponse.json(
      {error:"Publishing queue unavailable"},
      {status:503}
    );
  }
}
