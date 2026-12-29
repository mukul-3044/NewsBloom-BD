type Props = {
  title: string;
  canonicalUrl: string;
  language: "bn" | "en";
};

export default function ArticleBreadcrumbSchema({
  title,
  canonicalUrl,
  language,
}: Props) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: language === "en" ? "Home" : "প্রচ্ছদ",
        item: "https://www.newsbloombd.com/",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: title,
        item: canonicalUrl,
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
      }}
    />
  );
}
