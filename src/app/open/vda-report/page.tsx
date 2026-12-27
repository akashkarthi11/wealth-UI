import VdaReport from "@/components/VdaReport";
import { openAppData, openMetadata } from "@/lib/openPages";

// Public page of the blog: a crypto (VDA) tax report made in the visitor's browser. Nothing they enter is sent to this server.
export const metadata = openMetadata("vda-report");

// ?embed=1: shown inside a page of the blog, which has the header and the title already.
export default async function Page({ searchParams }: { searchParams: Promise<{ embed?: string }> }) {
  const embed = (await searchParams).embed === "1";
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: openAppData("vda-report") }} />
      <VdaReport embed={embed} />
    </>
  );
}
