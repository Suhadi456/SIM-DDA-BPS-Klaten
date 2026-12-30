import PortalClient from "@/components/portal/PortalClient";

export default async function UploadSlugPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return <PortalClient slug={slug} initialCode={sp.code ?? ""} />;
}
