import { buildExportJson } from "@/server/services/export";
import { UnauthorizedError } from "@/server/services/user";
import { getUserTimeZone } from "@/server/timezone";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { filename, json } = await buildExportJson(await getUserTimeZone());
    return new Response(json, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return new Response("Unauthorized", { status: 401 });
    }
    throw error;
  }
}
