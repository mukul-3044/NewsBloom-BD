import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { toArticleSummary } from "@/lib/article-language";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PopularRow = {
  slug: string;
  views: number;
};

const headers = {
  "Cache-Control": "no-store",
};

export async function GET() {
  const supabase = getSupabase();

  if (!supabase) {
    return NextResponse.json(
      { error: "Popular news unavailable" },
      { status: 503, headers }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    5000
  );

  try {
    const [todayResult, weekResult, monthResult] =
      await Promise.all(
        [1, 7, 30].map(days =>
          supabase
            .rpc("get_most_read_news", {
              p_days: days,
              p_limit: 5,
            })
            .abortSignal(controller.signal)
        )
      );

    const rpcError =
      todayResult.error ||
      weekResult.error ||
      monthResult.error;

    if (rpcError) throw rpcError;

    const todayRows =
      (todayResult.data || []) as PopularRow[];

    const weekRows =
      (weekResult.data || []) as PopularRow[];

    const monthRows =
      (monthResult.data || []) as PopularRow[];

    const slugs = Array.from(
      new Set(
        [...todayRows, ...weekRows, ...monthRows]
          .map(row => row.slug)
      )
    );

    if (!slugs.length) {
      return NextResponse.json(
        { today: [], week: [], month: [] },
        { headers }
      );
    }

    const { data: articles, error } =
      await supabase
        .from("stories")
        .select(
          "id,slug,title_bn,title_en,excerpt_bn,excerpt_en,body_en,category,image_url,status,is_breaking,published_at,created_at,is_sponsored"
        )
        .eq("status", "published")
        .in("slug", slugs)
        .abortSignal(controller.signal);

    if (error) throw error;

    const articleMap = new Map(
      (articles || [])
        .map(toArticleSummary)
        .map(story => [story.slug, story])
    );

    const buildList = (rows: PopularRow[]) =>
      rows.flatMap(row => {
        const story = articleMap.get(row.slug);

        return story && !story.is_sponsored
          ? [{
              ...story,
              viewCount: Number(row.views) || 0,
            }]
          : [];
      });

    return NextResponse.json(
      {
        today: buildList(todayRows),
        week: buildList(weekRows),
        month: buildList(monthRows),
      },
      { headers }
    );
  } catch {
    console.error("Popular news server query failed");

    return NextResponse.json(
      { error: "Popular news unavailable" },
      { status: 503, headers }
    );
  } finally {
    clearTimeout(timeout);
  }
}
