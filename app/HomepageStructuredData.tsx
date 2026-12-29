export default function HomepageStructuredData() {
  const siteUrl = "https://www.newsbloombd.com";

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsMediaOrganization",
        "@id": `${siteUrl}/#organization`,
        name: "NEWSBLOOM BD",
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          url: `${siteUrl}/newsbloom-bd-logo.png`,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: "NEWSBLOOM BD",
        inLanguage: "bn-BD",
        publisher: {
          "@id": `${siteUrl}/#organization`,
        },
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
