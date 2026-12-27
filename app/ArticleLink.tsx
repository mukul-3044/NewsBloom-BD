"use client";

import Link, { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import styles from "./article-navigation.module.css";
import type { ComponentProps } from "react";
import { useLanguage } from "./LanguageProvider";
import { hasEnglishTranslation } from "@/lib/article-language";

type Story = {
  slug: string;
  title_en?: string | null;
  excerpt_bn?: string | null;
  excerpt_en?: string | null;
  body_en?: string | null;
  has_english_translation?: boolean;
};

type Props = Omit<ComponentProps<typeof Link>, "href"> & {
  story: Story;
  language?: "bn" | "en";
};

function ArticleNavigationFeedback() {
  const { pending } = useLinkStatus();

  if (!pending || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className={styles.progress} aria-hidden="true">
      <span className={styles.indicator} />
    </div>,
    document.body
  );
}

export default function ArticleLink({
  story,
  language,
  children,
  ...props
}: Props) {
  const { lang } = useLanguage();
  const activeLanguage = language || lang;

  const prefix =
    activeLanguage === "en" &&
    hasEnglishTranslation(story)
      ? "/en/news/"
      : "/news/";

  return (
    <Link
      {...props}
      href={`${prefix}${encodeURIComponent(story.slug)}`}
    >
      {children}
      <ArticleNavigationFeedback />
    </Link>
  );
}
