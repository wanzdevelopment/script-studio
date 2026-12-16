import { z } from "zod";
import { apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const CreateTagSchema = z.object({
  name: z.string().trim().min(1).max(50),
  color: z.string().trim().max(20).optional().default("#52525B"),
});

export async function GET() {
  try {
    const { workspace } = await requireAuth();
    const tags = await prisma.tag.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { name: "asc" },
    });
    return apiOk({ tags });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const body = await request.json();
    const input = CreateTagSchema.parse(body);

    const tag = await prisma.tag.upsert({
      where: {
        workspaceId_name: { workspaceId: workspace.id, name: input.name },
      },
      update: { color: input.color },
      create: {
        workspaceId: workspace.id,
        name: input.name,
        color: input.color,
      },
    });
    return apiOk({ tag }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
