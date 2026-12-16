"use client";

import { Loader2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createTemplateAction } from "@/server/actions/templates";

export function NewTemplateButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    const result = await createTemplateAction({ name: "New template" });
    if (result.ok) {
      router.push(`/templates/${result.data.id}`);
      return;
    }
    setBusy(false);
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void create()}
      className="inline-flex h-9 items-center gap-2 rounded-field bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-hover disabled:opacity-60"
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
      New template
    </button>
  );
}
