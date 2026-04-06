import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ABACUS_BASE_URL = process.env.ABACUS_BASE_URL;
const ABACUS_API_KEY = process.env.ABACUS_API_KEY;
const ABACUS_DEPLOYMENT_TOKEN = process.env.ABACUS_DEPLOYMENT_TOKEN;
const ABACUS_DEPLOYMENT_ID = process.env.ABACUS_DEPLOYMENT_ID;

function getMissingEnvVars() {
  const missing: string[] = [];

  if (!ABACUS_BASE_URL) missing.push("ABACUS_BASE_URL");
  if (!ABACUS_API_KEY) missing.push("ABACUS_API_KEY");
  if (!ABACUS_DEPLOYMENT_TOKEN) missing.push("ABACUS_DEPLOYMENT_TOKEN");
  if (!ABACUS_DEPLOYMENT_ID) missing.push("ABACUS_DEPLOYMENT_ID");

  return missing;
}

export async function POST(req: Request) {
  try {
    const missingEnvVars = getMissingEnvVars();

    if (missingEnvVars.length > 0) {
      console.error("Missing required environment variables:", missingEnvVars);
      return NextResponse.json(
        {
          error: `Server configuration error. Missing environment variables: ${missingEnvVars.join(", ")}`,
        },
        { status: 500 }
      );
    }

    const { workspaceId, messages } = await req.json();

    if (!workspaceId || !messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "Missing or invalid required fields" },
        { status: 400 }
      );
    }

    const userMessage = messages[messages.length - 1];

    if (!userMessage?.content || userMessage.role !== "user") {
      return NextResponse.json(
        { error: "Last message must be a valid user message" },
        { status: 400 }
      );
    }

    // Retrieve workspace documents
    const documents = await prisma.document.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "asc" },
    });

    // Save user's message
    await prisma.chat.create({
      data: {
        workspaceId,
        role: "user",
        content: userMessage.content,
      },
    });

    const systemPromptText = `You are a helpful and intelligent agricultural AI assistant capable of reasoning and providing detailed explanations.
Answer the user's query based on your existing knowledge AND any supplementary documents provided in the user's message.
IMPORTANT INSTRUCTIONS:
- You must answer concisely.
- Be highly accurate.
- When generating tables or tabular data, ALWAYS format it using valid, standard Markdown tables.
- ALWAYS include inline citations in your text references (e.g. [Document Name] or [Prior Knowledge]) so the user knows where the information came from.
- Make your answers formatted nicely with bullet points where appropriate.`;

    const contextMessages = messages.map((m: any) => ({
      is_user: m.role === "user",
      text: m.content,
    }));

    if (documents.length > 0) {
      const docsContext = `\n\n[System Note: Please also consider the following uploaded Session Documents to answer the query if relevant:]\n${documents
        .map(
          (d) =>
            `--- START Document: ${d.filename} ---\n${d.extractedText}\n--- END Document ---`
        )
        .join("\n\n")}`;

      // Find the last user message and append the context
      for (let i = contextMessages.length - 1; i >= 0; i--) {
        if (contextMessages[i].is_user) {
          contextMessages[i].text += docsContext;
          break;
        }
      }
    }

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        // Send initial keep-alive comment so proxy doesn't timeout
        controller.enqueue(encoder.encode(": keep-alive\n\n"));

        const keepAliveTimer = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(": keep-alive\n\n"));
          } catch (error) {
            clearInterval(keepAliveTimer);
          }
        }, 10000);

        try {
          const response = await fetch(`${ABACUS_BASE_URL}/api/v0/getChatResponse`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apiKey: ABACUS_API_KEY!,
            },
            body: JSON.stringify({
              deploymentToken: ABACUS_DEPLOYMENT_TOKEN,
              deploymentId: ABACUS_DEPLOYMENT_ID,
              messages: contextMessages,
              systemMessage: systemPromptText,
            }),
          });

          clearInterval(keepAliveTimer);

          if (!response.ok) {
            const errorText = await response.text();
            const errorMessage = `Error: ${errorText}`;

            await prisma.chat.create({
              data: { workspaceId, role: "assistant", content: errorMessage },
            });

            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ status: "completed", result: errorMessage })}\n\n`
              )
            );
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            controller.close();
            return;
          }

          const jsonResponse = await response.json();

          if (!jsonResponse.success) {
            let errorMsg = `API Error: ${JSON.stringify(jsonResponse)}`;

            if (jsonResponse.error === "Target server unreachable") {
              errorMsg =
                "⏳ **System Notice:** The AI model was taking a nap! It is currently waking up (cold start) which takes about 1-2 minutes. Please try asking your question again in a minute.";
            }

            await prisma.chat.create({
              data: { workspaceId, role: "assistant", content: errorMsg },
            });

            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ status: "completed", result: errorMsg })}\n\n`
              )
            );
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            controller.close();
            return;
          }

          const abacusMessages = jsonResponse.result?.messages || [];
          const assistantMessageText =
            abacusMessages.length > 0
              ? abacusMessages[abacusMessages.length - 1].text
              : "No response generated.";

          await prisma.chat.create({
            data: { workspaceId, role: "assistant", content: assistantMessageText },
          });

          // Fake a fast stream
          let sent = 0;
          const chunkSize = 20;

          const interval = setInterval(() => {
            try {
              if (sent < assistantMessageText.length) {
                const chunk = assistantMessageText.slice(sent, sent + chunkSize);
                sent += chunkSize;
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({ status: "processing", message: chunk })}\n\n`
                  )
                );
              } else {
                clearInterval(interval);
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      status: "completed",
                      result: assistantMessageText,
                    })}\n\n`
                  )
                );
                controller.enqueue(encoder.encode("data: [DONE]\n\n"));
                controller.close();
              }
            } catch (error) {
              clearInterval(interval);
            }
          }, 10);
        } catch (err: any) {
          clearInterval(keepAliveTimer);

          const fallbackMessage =
            "An internal server error occurred while connecting to the assistant.";

          await prisma.chat.create({
            data: { workspaceId, role: "assistant", content: fallbackMessage },
          });

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ status: "completed", result: fallbackMessage })}\n\n`
            )
          );
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: any) {
    console.error("Chat API failed:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}