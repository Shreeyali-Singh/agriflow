import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Shared knowledge base for all users
    let workspace = await prisma.workspace.findFirst({
      where: {
        // We'll just grab the first workspace created, acting as a global shared session
      },
      include: {
        documents: {
          orderBy: { createdAt: "desc" }
        },
        chats: {
          orderBy: { createdAt: "asc" }
        }
      }
    });

    if (!workspace) {
      workspace = await prisma.workspace.create({
        data: {},
        include: { documents: true, chats: true }
      });
    }

    const sanitizedDocuments = workspace.documents?.map(d => ({
      id: d.id,
      filename: d.filename,
      isPublic: d.isPublic,
      createdAt: d.createdAt,
      workspaceId: d.workspaceId,
      cloudStoragePath: d.cloudStoragePath,
    })) || [];

    return NextResponse.json({
      ...workspace,
      documents: sanitizedDocuments,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
