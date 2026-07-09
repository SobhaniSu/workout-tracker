import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { NewTemplateButton } from "@/components/templates/new-template-button";
import { TemplateCard } from "@/components/templates/template-card";
import { getTemplates } from "@/server/services/templates";

export const metadata: Metadata = { title: "Templates" };
export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const { active, archived } = await getTemplates();

  return (
    <>
      <PageHeader title="Templates" description="Start any session in one tap">
        <NewTemplateButton />
      </PageHeader>

      {active.length === 0 && archived.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No templates yet"
          description="Create one here, or finish a workout and save it as a template — loads stay engine-driven so templates never freeze your progression."
        />
      ) : (
        <div className="space-y-10">
          <div className="grid gap-3 sm:grid-cols-2">
            {active.map((template) => (
              <TemplateCard key={template.id} template={template} />
            ))}
          </div>
          {archived.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-medium tracking-wide text-fg-subtle uppercase">
                Archived · {archived.length}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {archived.map((template) => (
                  <TemplateCard key={template.id} template={template} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
