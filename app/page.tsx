import ChatWorkspace from '@/components/chat-workspace'

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <main className="min-h-screen bg-neutral-50 p-4 font-sans text-neutral-900">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex items-center justify-between border-b border-neutral-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-emerald-800">Agri RAG Assistant</h1>
            <p className="text-sm text-neutral-500 mt-1">
              Ask agricultural questions using prior knowledge + newly uploaded session documents.
            </p>
          </div>
        </header>
        
        <ChatWorkspace />
      </div>
    </main>
  )
}
