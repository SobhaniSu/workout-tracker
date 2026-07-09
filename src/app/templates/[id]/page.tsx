import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TemplateEditor } from "@/components/templates/template-editor";
import {
  getExerciseLibrary,
  getRecentExerciseIds,
} from "@/server/services/exercises";
import { getTemplateDetail } from "@/server/services/templates";

export const metadata: Metadata = { title: "Edit template" };
export const dynamic = "force-dynamic";

export default async function TemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const template = await getTemplateDetail(id);
  if (!template) notFound();
  const [library, recentIds] = await Promise.all([
    getExerciseLibrary(),
    getRecentExerciseIds(),
  ]);
  return (
    <TemplateEditor initial={template} library={library} recentIds={recentIds} />
  );
}
