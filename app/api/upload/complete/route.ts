import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { detectContentType, getFileBuffer } from "@/lib/s3";

const ABACUS_BASE_URL = process.env.ABACUS_BASE_URL;
const ABACUS_API_KEY =
  process.env.ABACUS_API_KEY ?? process.env.ABACUSAI_API_KEY;
const ABACUS_EXTRACTION_MODEL =
  process.env.ABACUS_EXTRACTION_MODEL ?? "gpt-4.1-mini";

function getMissingExtractionEnvVars() {
  const missing: string[] = [];

  if (!ABACUS_BASE_URL) missing.push("ABACUS_BASE_URL");
  if (!ABACUS_API_KEY) missing.push("ABACUS_API_KEY");

  return missing;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { workspaceId, fileName, cloudStoragePath, isPublic } = body ?? {};

    if (
      !workspaceId ||
      typeof workspaceId !== "string" ||
      !fileName ||
      typeof fileName !== "string" ||
      !cloudStoragePath ||
      typeof cloudStoragePath !== "string"
    ) {
      return NextResponse.json(
        { error: "Missing or invalid required fields" },
        { status: 400 }
      );
    }

    let extractedText = "";
    const missingEnvVars = getMissingExtractionEnvVars();

    try {
      if (missingEnvVars.length > 0) {
        throw new Error(
          `Missing environment variables for extraction: ${missingEnvVars.join(", ")}`
        );
      }

      const buffer = await getFileBuffer(cloudStoragePath);
      const base64Data = buffer.toString("base64");
      const mimeType = detectContentType(fileName);
      const dataUri = `data:${mimeType};base64,${base64Data}`;

      const res = await fetch(`${ABACUS_BASE_URL}/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ABACUS_API_KEY}`,
        },
        body: JSON.stringify({
          model: ABACUS_EXTRACTION_MODEL,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "file",
                  file: {
                    filename: fileName,
                    file_data: dataUri,
                  },
                },
                {
                  type: "text",
                  text: "Extract all the text content from this document. Provide only the text.",
                },
              ],
            },
          ],
        }),
      });

      if (!res.ok) {
        throw new Error(`LLM API returned ${res.status}: ${await res.text()}`);
      }

      const json = await res.json();
      extractedText = json.choices?.[0]?.message?.content || "";
    } catch (err: any) {
      console.error("Text extraction error:", err);
      extractedText = "[Failed to extract text from document]";
    }

    const document = await prisma.document.create({
      data: {
        workspaceId,
        filename: fileName,
        cloudStoragePath,
        isPublic: Boolean(isPublic),
        extractedText,
      },
    });

    return NextResponse.json(document);
  } catch (error: any) {
    console.error("Upload completion failed:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}