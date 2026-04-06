CREATE TABLE "Workspace" (
  "id" TEXT PRIMARY KEY,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Document" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "cloudStoragePath" TEXT NOT NULL,
  "extractedText" TEXT,
  "isPublic" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Document_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE
);

CREATE TABLE "Chat" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Chat_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE
);

CREATE INDEX "Document_workspaceId_idx"
  ON "Document" ("workspaceId");

CREATE INDEX "Chat_workspaceId_idx"
  ON "Chat" ("workspaceId");

CREATE INDEX "Chat_workspaceId_createdAt_idx"
  ON "Chat" ("workspaceId", "createdAt");