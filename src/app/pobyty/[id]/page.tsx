import { redirect } from "next/navigation";

export default async function LegacyStayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dashboard?stay=${encodeURIComponent(id)}#stay-${encodeURIComponent(id)}`);
}
