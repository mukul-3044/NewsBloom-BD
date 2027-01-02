import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Job = {
  job_id:string;
  story_id:string;
  channel:"facebook"|"telegram"|"webpush";
  attempts:number;
};

type Story = {
  id:string;
  slug:string;
  title_bn:string;
  title_en:string|null;
  excerpt_bn:string|null;
  excerpt_en:string|null;
  body_bn:string;
  body_en:string|null;
  is_breaking:boolean;
  status:string;
};

function response(status:number,message:string) {
  return NextResponse.json(
    {ok:status===200,message},
    {status,headers:{"Cache-Control":"no-store"}}
  );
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

function hashEndpoint(endpoint:string) {
  return createHash("sha256").update(endpoint).digest("hex");
}

async function handle(request:Request) {
  const secret = process.env.CRON_SECRET;

  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return response(401,"Unauthorized");
  }

  const adminClient = getAdmin();
  if (!adminClient) return response(503,"Database service unavailable");
  const admin = adminClient;

  // Quarantine stale jobs before claiming new work.
  const { data: recoveredJobs, error: recoveryError } =
    await admin.rpc("nb_quarantine_stale_news_integration_jobs", {
      p_stale_minutes: 30
    });

  if (recoveryError) {
    return response(503, "Queue recovery failed");
  }

  const metaReady = Boolean(
    process.env.META_PAGE_ID && process.env.META_PAGE_ACCESS_TOKEN
  );
  const telegramReady = Boolean(
    process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHANNEL_ID
  );
  const pushReady = Boolean(
    (process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.VAPID_SUBJECT
  );

  // Reactivate previously blocked jobs when credentials become available.
  for (const [channel,ready] of [
    ["facebook",metaReady],
    ["telegram",telegramReady],
    ["webpush",pushReady]
  ] as const) {
    if (ready) {
      const {error:reactivationError} = await admin
        .from("nb_news_integration_jobs")
        .update({
          status:"pending",
          next_attempt_at:new Date().toISOString(),
          last_error:null,
          updated_at:new Date().toISOString()
        })
        .eq("channel",channel)
        .eq("status","blocked");

      if (reactivationError) {
        return response(503,"Blocked job reactivation failed");
      }
    }
  }

  const {data:jobs,error:claimError} = await admin
    .rpc("nb_claim_news_integration_jobs",{p_limit:20});

  if (claimError) {
    return response(503,"Queue claim failed");
  }

  let completed = 0;
  let blocked = 0;
  let failed = 0;
  let updateErrors = 0;

  async function blockJob(job:Job,reason:string) {
    const {error} = await admin.from("nb_news_integration_jobs").update({
      status:"blocked",
      attempts:0,
      last_error:reason.slice(0,500),
      updated_at:new Date().toISOString()
    }).eq("id",job.job_id);

    if (error) {
      updateErrors++;
      return false;
    }

    blocked++;
    return true;
  }

  async function failJob(job:Job,error:unknown) {
    // Conservative policy: delivery outcome may be ambiguous.
    // Manual reconciliation is required before any retry.
    const {error:updateError} = await admin
      .from("nb_news_integration_jobs")
      .update({
        status:"failed",
        last_error:(
          "MANUAL_REVIEW_REQUIRED: " + String(error)
        ).slice(0,500),
        updated_at:new Date().toISOString()
      }).eq("id",job.job_id);

    if (updateError) {
      updateErrors++;
      return false;
    }

    failed++;
    return true;
  }

  async function sendFacebook(story:Story) {
    const pageId = process.env.META_PAGE_ID!;
    const token = process.env.META_PAGE_ACCESS_TOKEN!;
    const version = process.env.META_GRAPH_API_VERSION || "v22.0";

    if (!/^v\d+\.\d+$/.test(version)) {
      throw new Error("Invalid Meta Graph API version");
    }

    const title = story.title_bn || story.title_en || "NEWSBLOOM BD";
    const excerpt = (story.excerpt_bn || story.body_bn || "")
      .replace(/<[^>]*>/g," ")
      .replace(/\s+/g," ")
      .trim()
      .slice(0,350);

    const link = `https://www.newsbloombd.com/news/${encodeURIComponent(story.slug)}`;
    const form = new URLSearchParams({
      message:`${title}\n\n${excerpt}`,
      link,
      access_token:token
    });

    const res = await fetch(
      `https://graph.facebook.com/${version}/${encodeURIComponent(pageId)}/feed`,
      {
        method:"POST",
        headers:{"Content-Type":"application/x-www-form-urlencoded"},
        body:form,
        signal:AbortSignal.timeout(15000)
      }
    );

    const data = await res.json();

    if (!res.ok || data.error || !data.id) {
      throw new Error(data.error?.message || "Facebook publishing failed");
    }

    return String(data.id);
  }

  async function sendTelegram(story:Story) {
    const token = process.env.TELEGRAM_BOT_TOKEN!;
    const channel = process.env.TELEGRAM_CHANNEL_ID!;
    const title = story.title_bn || story.title_en || "NEWSBLOOM BD";
    const excerpt = (story.excerpt_bn || story.body_bn || "")
      .replace(/<[^>]*>/g," ")
      .replace(/\s+/g," ")
      .trim()
      .slice(0,3000);

    const link = `https://www.newsbloombd.com/news/${encodeURIComponent(story.slug)}`;

    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          chat_id:channel,
          text:`${title}\n\n${excerpt}\n\n${link}`,
          disable_web_page_preview:false
        }),
        signal:AbortSignal.timeout(15000)
      }
    );

    const data = await res.json();

    if (!res.ok || !data.ok) {
      throw new Error(data.description || "Telegram publishing failed");
    }

    return String(data.result?.message_id || "");
  }

  async function sendPush(story:Story) {
    const publicKey = process.env.VAPID_PUBLIC_KEY ||
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!;
    const privateKey = process.env.VAPID_PRIVATE_KEY!;
    const subject = process.env.VAPID_SUBJECT!;

    webpush.setVapidDetails(subject,publicKey,privateKey);

    const {data:subscriptions,error} = await admin
      .from("nb_push_subscriptions")
      .select("endpoint_hash,endpoint,p256dh,auth")
      .limit(300);

    if (error) throw error;
    if (!subscriptions?.length) return "0";

    const title = story.title_bn || "NEWSBLOOM BD";
    const body = (story.excerpt_bn || story.body_bn || "")
      .replace(/<[^>]*>/g," ")
      .replace(/\s+/g," ")
      .trim()
      .slice(0,180);

    const payload = JSON.stringify({
      title,
      body,
      url:`/news/${encodeURIComponent(story.slug)}`,
      tag:`news-${story.id}`
    });

    let success = 0;

    const results = await Promise.allSettled(
      subscriptions.map(async sub => {
        try {
          await webpush.sendNotification({
            endpoint:sub.endpoint,
            keys:{p256dh:sub.p256dh,auth:sub.auth}
          },payload,{TTL:3600});

          success++;
        } catch (error) {
          const statusCode = Number(
            (error as {statusCode?:number})?.statusCode || 0
          );

          if (statusCode===404 || statusCode===410) {
            await admin.from("nb_push_subscriptions")
              .delete().eq("endpoint_hash",sub.endpoint_hash);
          }

          throw error;
        }
      })
    );

    if (success===0 && results.length>0) {
      throw new Error("All push deliveries failed");
    }

    return String(success);
  }

  for (const job of (jobs || []) as Job[]) {
    try {
      const {data:story,error:storyError} = await admin
        .from("stories")
        .select(
          "id,slug,title_bn,title_en,excerpt_bn,excerpt_en,body_bn,body_en,is_breaking,status"
        )
        .eq("id",job.story_id)
        .maybeSingle();

      if (storyError || !story || story.status!=="published") {
        const diagnostic = storyError
          ? `STORY_QUERY_ERROR: ${storyError.message}`
          : !story
            ? `STORY_NOT_FOUND: ${job.story_id}`
            : `STORY_NOT_PUBLISHED: ${story.status}`;

        console.error("News integration article validation:", {
          jobId: job.job_id,
          storyId: job.story_id,
          error: storyError?.message,
          found: Boolean(story),
          status: story?.status
        });

        const {error:updateError} = await admin
          .from("nb_news_integration_jobs")
          .update({
            status:"failed",
            last_error:diagnostic.slice(0,500),
            updated_at:new Date().toISOString()
          }).eq("id",job.job_id);

        if (updateError) {
          updateErrors++;
        } else {
          failed++;
        }
        continue;
      }

      let externalId = "";

      if (job.channel==="facebook") {
        if (!metaReady) {
          await blockJob(job,"Facebook credentials are not configured");
          continue;
        }
        externalId = await sendFacebook(story as Story);
      }

      if (job.channel==="telegram") {
        if (!telegramReady) {
          await blockJob(job,"Telegram credentials are not configured");
          continue;
        }
        externalId = await sendTelegram(story as Story);
      }

      if (job.channel==="webpush") {
        if (!story.is_breaking) {
          externalId = "not-breaking";
        } else if (!pushReady) {
          await blockJob(job,"VAPID credentials are not configured");
          continue;
        } else {
          externalId = await sendPush(story as Story);
        }
      }

      const {error:publishUpdateError} = await admin
        .from("nb_news_integration_jobs")
        .update({
          status:"published",
          external_id:externalId,
          last_error:null,
          updated_at:new Date().toISOString()
        }).eq("id",job.job_id);

      if (publishUpdateError) {
        // External delivery may already have succeeded.
        // Keep the job in processing for manual reconciliation.
        updateErrors++;
        continue;
      }

      completed++;

    } catch (error) {
      await failJob(job,error);
    }
  }

  return NextResponse.json({
    ok:true,
    processed:(jobs || []).length,
    recovered:Number(recoveredJobs) || 0,
    completed,
    blocked,
    failed,
    updateErrors
  },{headers:{"Cache-Control":"no-store"}});
}

export async function GET(request:Request) {
  return handle(request);
}

export async function POST(request:Request) {
  return handle(request);
}
