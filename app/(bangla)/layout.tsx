import RootDocument, {
  siteMetadata,
  siteViewport,
} from "@/app/RootDocument";

export const metadata = siteMetadata;
export const viewport = siteViewport;

export default function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RootDocument language="bn">
      {children}
    </RootDocument>
  );
}
