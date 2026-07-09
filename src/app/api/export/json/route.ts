import { buildExportJson } from "@/server/services/export";

export const dynamic = "force-dynamic";

export async function GET() {
  const { filename, json } = await buildExportJson();
  return new Response(json, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
