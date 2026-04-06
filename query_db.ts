import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  const docs = await prisma.document.findMany();
  console.log(docs.map(d => ({
     id: d.id,
     filename: d.filename,
     textLen: d.extractedText?.length,
     snippet: d.extractedText?.substring(0, 100)
  })));
}
main();
