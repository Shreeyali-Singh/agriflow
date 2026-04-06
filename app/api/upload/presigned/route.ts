import { NextResponse } from "next/server";
import { generatePresignedUploadUrl } from "@/lib/s3";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { fileName, contentType, isPublic } = body ?? {};

    if (
      !fileName ||
      typeof fileName !== "string" ||
      !contentType ||
      typeof contentType !== "string"
    ) {
      return NextResponse.json(
        { error: "Missing or invalid required fields" },
        { status: 400 }
      );
    }

    const { uploadUrl, cloud_storage_path } = await generatePresignedUploadUrl(
      fileName,
      contentType,
      isPublic ?? false
    );

    return NextResponse.json({ uploadUrl, cloud_storage_path });
  } catch (error: any) {
    console.error("Presigned URL generation failed:", error);

    return NextResponse.json(
      {
        error:
          error?.message ||
          "Failed to generate presigned upload URL",
      },
      { status: 500 }
    );
  }
}