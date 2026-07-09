import { buildSetsCsv } from "@/server/services/export";

export const dynamic = "force-dynamic";

export async function GET() {
  const { filename, csv } = await buildSetsCsv();
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
