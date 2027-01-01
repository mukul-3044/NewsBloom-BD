import { NextResponse } from "next/server";
import { revalidateTag, revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

let lastInvalidation = 0;

function response(status: number, message: string) {
  return NextResponse.json(
    { ok: status === 200, message },
    {
      status,
      headers: { "Cache-Control": "no-store" }
    }
  );
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return response(403, "Forbidden");
  }

  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer\s+(\S+)$/i)?.[1];

  if (!token) return response(401, "Authentication required");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anon) {
    return response(503, "Service unavailable");
  }

  try {
    const client = createClient(url, anon, {
      global: {
        headers: { Authorization: `Bearer ${token}` }
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });

    const { data: auth, error: authError } =
      await client.auth.getUser(token);

    if (authError || !auth.user) {
      return response(401, "Invalid session");
    }

    const { data: active, error: activeError } =
      await client.rpc("nb_account_is_active");

    if (activeError || active !== true) {
      return response(403, "Account not authorized");
    }

    const { data: profile, error: profileError } =
      await client
        .from("profiles")
        .select("role")
        .eq("id", auth.user.id)
        .maybeSingle();

    if (profileError || !profile) {
      return response(403, "Access denied");
    }

    let allowed =
      profile.role === "admin" ||
      profile.role === "editor";

    if (profile.role === "journalist") {
      const { data: permission, error } = await client
        .from("journalist_permissions")
        .select("author_id,can_publish")
        .eq("user_id", auth.user.id)
        .maybeSingle();

      if (!error && permission?.can_publish === true) {
        const { data: author, error: authorError } =
          await client
            .from("authors")
            .select("is_active")
            .eq("id", permission.author_id)
            .maybeSingle();

        allowed = !authorError && author?.is_active === true;
      }
    }

    if (!allowed) {
      return response(403, "Access denied");
    }

    // Best-effort per-process cooldown.
    if (Date.now() - lastInvalidation < 1000) {
      return response(429, "Please retry");
    }

    revalidateTag("news:stories", { expire: 0 });
    revalidatePath("/sitemap.xml");
    revalidatePath("/news-sitemap.xml");

    lastInvalidation = Date.now();

    return response(200, "News cache invalidated");
  } catch {
    return response(503, "Cache invalidation unavailable");
  }
}
