import HomepageStructuredData from "../HomepageStructuredData";
import type { Metadata } from "next";
import HomeClient from "../HomeClient";
import { getPublicAds } from "@/lib/public-ads";
import { getHomepageStories } from "@/lib/article-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

type Story = {
  has_english_translation?: boolean;
  is_sponsored: boolean;
  id: string;
  slug: string;
  title_bn: string;
  title_en: string | null;
  excerpt_bn: string | null;
  excerpt_en: string | null;
  category: string;
  image_url: string | null;
  status: string;
  is_breaking: boolean;
  published_at: string | null;
  created_at: string;
};

async function HomePage() {
  try {
    const adsPromise = getPublicAds(["homepage_top", "homepage_feed", "homepage_sidebar"]);

    const stories = await getHomepageStories();

    return <HomeClient initialStories={stories as Story[]} adsPromise={adsPromise} />;
  } catch (error) {
    const message =
      error && typeof error === "object" && "message" in error
        ? String(error.message)
        : "News unavailable";

    return <HomeClient initialStories={[]} initialError={message} />;
  }
}


export default async function HomepageWithStructuredData() {
  const content = await HomePage();
  return (
    <>
      <HomepageStructuredData />
      {content}
    </>
  );
}
