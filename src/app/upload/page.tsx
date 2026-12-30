import PortalClient from "@/components/portal/PortalClient";

export default async function UploadPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const sp = await searchParams;
  return <PortalClient initialCode={sp.code ?? ""} />;
}
