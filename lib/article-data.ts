import { cache } from "react";
import { unstable_cache } from "next/cache";
import { toArticleSummary } from "./article-language";
import { getSupabase } from "@/lib/supabase";

const SITE_NAME = "NEWSBLOOM BD";

async function getStoryUncached(slug: string) {
  const supabase = getSupabase();
  if (!supabase) throw new Error("News database unavailable");

  const { data, error } = await supabase
    .from("stories")
    .select(
      "id, slug, title_bn, title_en, excerpt_bn, excerpt_en, body_bn, body_en, category, image_url, author_id, byline_author_id, published_at, created_at, updated_at, is_sponsored, sponsor_name, sponsor_url, byline_author:authors!stories_byline_author_id_fkey(display_name, author_type, slug, bio, is_active)"
    )
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  let authorName = `${SITE_NAME} ডেস্ক`;
  let authorType = "desk";
  let authorBio: string | null = null;
  let authorSlug: string | null = null;

  // First priority: selected publication byline.
  // Fetch through the existing foreign-key relationship in the story query.
  const authorValue = data.byline_author as unknown;

  const author = (
    Array.isArray(authorValue)
      ? authorValue[0]
      : authorValue
  ) as {
    display_name: string;
    author_type: string;
    slug: string;
    bio: string | null;
    is_active: boolean;
  } | null;

  if (author) {
    authorName = author.display_name;
    authorType = author.author_type;
    authorBio = author.bio;
    authorSlug = author.is_active ? author.slug : null;
  }

  // Legacy fallback for older stories
  if (!data.byline_author_id && data.author_id) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", data.author_id)
      .maybeSingle();

    if (profile?.full_name) {
      authorName = profile.full_name;
      authorType = "reporter";
    }
  }

  return {
    ...data,
    authorName,
    authorType,
    authorBio,
    authorSlug,
  };
}

async function getRelatedStoriesUncached(
  category: string,
  slug: string
) {
  const supabase = getSupabase();
  if (!supabase) return [];

  const ruralCategories = [
    "agriculture",
    "fisheries",
    "livestock",
    "agriculture-rural-economy"
  ];

  const categories = ruralCategories.includes(category)
    ? ruralCategories
    : ["international", "world"].includes(category)
    ? ["international", "world"]
    : ["science", "technology"].includes(category)
    ? ["science", "technology"]
    : [category];

  const { data, error } = await supabase
    .from("stories")
    .select("id, slug, title_bn, title_en, excerpt_bn, excerpt_en, body_en, image_url, category, published_at, created_at,is_sponsored")
    .eq("status", "published")
    .in("category", categories)
    .neq("slug", slug)
    .order("published_at", {
      ascending: false,
      nullsFirst: false
    })
    .order("created_at", { ascending: false })
    .limit(4);

  if (error) {
    console.error("Related news query failed:", error.message);
    return [];
  }

  return (data || []).map(toArticleSummary);
}


function getCachedStory(slug: string, revision: string) {
  return unstable_cache(
    async () => getStoryUncached(slug),
    ["newsbloom-story-v2", slug, revision],
    {
      revalidate: 60,
      tags: ["news:stories"],
    }
  )();
}

export const getStory = cache(async (slug: string) => {
  const supabase = getSupabase();

  if (!supabase) {
    throw new Error("News database unavailable");
  }

  const { data, error } = await supabase
    .from("stories")
    .select("id,updated_at")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const revision = JSON.stringify([data.id, data.updated_at]);

  return getCachedStory(slug, revision);
});

function getCachedRelatedStories(category: string, slug: string) {
  return unstable_cache(
    async () => getRelatedStoriesUncached(category, slug),
    ["newsbloom-related-v1", category, slug],
    {
      revalidate: 60,
      tags: ["news:related", "news:stories"],
    }
  )();
}

export const getRelatedStories = cache(
  async (category: string, slug: string) => {
    return getCachedRelatedStories(category, slug);
  }
);

async function getHomepageStoriesUncached() {
  const supabase = getSupabase();

  if (!supabase) {
    throw new Error("Supabase connection পাওয়া যায়নি।");
  }

  const { data, error } = await supabase
    .from("stories")
    .select(
      "id,slug,title_bn,title_en,excerpt_bn,excerpt_en,body_en,category,image_url,status,is_breaking,published_at,created_at,is_sponsored"
    )
    .eq("status", "published")
    .order("published_at", {
      ascending: false,
      nullsFirst: false,
    })
    .order("created_at", { ascending: false })
    .limit(60);

  if (error) throw error;

  return (data || []).map(toArticleSummary);
}

const getCachedHomepageStories = unstable_cache(
  getHomepageStoriesUncached,
  ["newsbloom-homepage-stories-v1"],
  {
    revalidate: 60,
    tags: ["news:homepage", "news:stories"],
  }
);

export const getHomepageStories = cache(async () => {
  return getCachedHomepageStories();
});
