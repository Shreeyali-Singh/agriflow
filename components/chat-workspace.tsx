"use client"

import React, { useState, useEffect, useRef } from 'react'
import { UploadCloud, File, Trash2, Send, Bot, User, Loader2, Sparkles, AlertCircle, Eye, Paperclip } from 'lucide-react'
import toast from 'react-hot-toast'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
}

interface WorkspaceDoc {
  id: string
  filename: string
  createdAt: string
}

export default function ChatWorkspace() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [documents, setDocuments] = useState<WorkspaceDoc[]>([])
  
  const [inputMessage, setInputMessage] = useState("")
  const [isUploading, setIsUploading] = useState(false)
  const [isChatting, setIsChatting] = useState(false)
  const [isGlobalLoading, setIsGlobalLoading] = useState(true)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetchGlobalWorkspace()
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const fetchGlobalWorkspace = async () => {
    try {
      const res = await fetch('/api/workspace')
      if (res.ok) {
        const data = await res.json()
        setWorkspaceId(data.id)
        setDocuments(data.documents || [])
        const msgs = (data.chats || []).map((c: any) => ({
          id: c.id,
          role: c.role,
          content: c.content
        }))
        setMessages(msgs)
      } else {
        toast.error('Failed to load shared session')
      }
    } catch (e) {
      toast.error('Failed to load session')
    } finally {
      setIsGlobalLoading(false)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    
    // Reset the input immediately so the exact same file can be chosen again if needed
    e.target.value = ''
    
    if (!file) return
    if (file.type !== "application/pdf") {
      toast.error("Only PDF files are supported.")
      return
    }

    if (!workspaceId) return
    setIsUploading(true)
    const uploadToast = toast.loading('Uploading and extracting text...')

    try {
      // 1. Get Presigned URL
      const presignedRes = await fetch('/api/upload/presigned', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type,
          isPublic: false
        })
      })
      const presignedData = await presignedRes.json()
      if (!presignedRes.ok) throw new Error(presignedData.error)

      // 2. Upload directly to S3
      const uploadRes = await fetch(presignedData.uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type,
        },
        body: file
      })
      if (!uploadRes.ok) throw new Error('S3 upload failed')

      // 3. Complete and extract text (backend calls Abacus)
      const completeRes = await fetch('/api/upload/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          fileName: file.name,
          cloudStoragePath: presignedData.cloud_storage_path,
          isPublic: false
        })
      })

      const completeData = await completeRes.json()
      if (!completeRes.ok) throw new Error(completeData.error)

      setDocuments(prev => [completeData, ...prev])
      toast.success('Document uploaded and processed!', { id: uploadToast })
    } catch (error: any) {
      toast.error(error.message || 'Upload failed', { id: uploadToast })
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const deleteDocument = async (id: string) => {
    try {
      await fetch('/api/documents', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: id })
      })
      setDocuments(prev => prev.filter(d => d.id !== id))
      toast.success("Document deleted")
    } catch (error) {
      toast.error("Failed to delete document")
    }
  }

  const previewDocument = async (id: string) => {
    try {
      const res = await fetch(`/api/documents?id=${id}&disposition=inline`, { method: 'GET' })
      if (!res.ok) throw new Error()
      const { url } = await res.json()
      window.open(url, '_blank')
    } catch (error) {
      toast.error("Failed to load document preview")
    }
  }

  const sendMessage = async () => {
    const txt = inputMessage.trim()
    if (!txt || !workspaceId) return

    const newMessage: ChatMessage = { id: Date.now().toString(), role: 'user', content: txt }
    setMessages(prev => [...prev, newMessage])
    setInputMessage("")
    setIsChatting(true)

    const assistantMsgId = (Date.now() + 1).toString()
    const emptyAssistantMsg: ChatMessage = { id: assistantMsgId, role: 'assistant', content: '' }
    setMessages(prev => [...prev, emptyAssistantMsg])

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          messages: [...messages, newMessage]
        })
      })

      if (!response.ok) {
        throw new Error('Chat failed')
      }

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let partialRead = ''

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          partialRead += decoder.decode(value, { stream: true })
          let lines = partialRead.split('\n')
          partialRead = lines.pop() || ''

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6).trim()
              if (data === '[DONE]') break

              try {
                const parsed = JSON.parse(data)
                if (parsed.status === 'processing' && parsed.message) {
                  setMessages(prev => prev.map(m => 
                    m.id === assistantMsgId ? { ...m, content: m.content + parsed.message } : m
                  ))
                } else if (parsed.status === 'completed') {
                  setMessages(prev => prev.map(m => 
                    m.id === assistantMsgId ? { ...m, content: parsed.result || m.content } : m
                  ))
                }
              } catch (e) {
                // skip broken json
              }
            }
          }
        }
      }
    } catch (e) {
       setMessages(prev => prev.map(m => 
         m.id === assistantMsgId ? { ...m, content: m.content || "Sorry, I encountered an error while communicating with the server." } : m
       ))
    } finally {
      setIsChatting(false)
    }
  }

  if (isGlobalLoading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    )
  }

  return (
    <div className="flex flex-col md:flex-row gap-6 h-[80vh]">
      {/* Sidebar: Documents */}
      <div className="w-full md:w-1/3 flex flex-col bg-white rounded-xl shadow-sm border border-neutral-200 overflow-hidden">
        <div className="p-4 border-b border-neutral-100 bg-neutral-50/50">
          <h2 className="font-semibold text-neutral-800 flex items-center gap-2">
            <File className="w-4 h-4 text-emerald-600" />
            Global Session Documents
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            Documents uploaded here are shared across this session for everyone.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-neutral-50/30">
          {documents?.length === 0 ? (
            <div className="text-center py-8 text-neutral-400">
              <UploadCloud className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No documents uploaded.</p>
            </div>
          ) : (
             documents?.map(doc => (
               <div key={doc.id} className="group relative flex items-start gap-3 p-3 bg-white border border-neutral-200 rounded-lg shadow-sm hover:border-emerald-200 transition-colors">
                 <div className="mt-0.5 text-rose-500">
                   <File className="w-5 h-5" />
                 </div>
                 <div className="overflow-hidden flex-1">
                   <p className="text-sm font-medium text-neutral-800 truncate" title={doc.filename}>{doc.filename}</p>
                   <p className="text-xs text-neutral-500">
                      {new Date(doc.createdAt).toLocaleDateString()}
                   </p>
                 </div>
                 <div className="flex gap-1">
                   <button 
                    onClick={() => previewDocument(doc.id)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 text-neutral-400 hover:text-emerald-600 transition-all rounded hover:bg-emerald-50"
                    title="Preview document"
                   >
                     <Eye className="w-4 h-4" />
                   </button>
                   <button 
                    onClick={() => deleteDocument(doc.id)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 text-neutral-400 hover:text-red-500 transition-all rounded hover:bg-red-50"
                    title="Remove document"
                   >
                     <Trash2 className="w-4 h-4" />
                   </button>
                 </div>
               </div>
             ))
          )}
        </div>

        <div className="p-4 border-t border-neutral-100 bg-white">
          <label className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-dashed font-medium text-sm transition-colors cursor-pointer ${
            isUploading ? 'border-neutral-300 text-neutral-400 cursor-not-allowed bg-neutral-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300'
          }`}>
            {isUploading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Uploading...</>
            ) : (
              <><UploadCloud className="w-4 h-4" /> Upload Session PDF</>
            )}
            <input 
              type="file" 
              accept=".pdf"
              className="hidden" 
              onChange={handleFileUpload} 
              disabled={isUploading}
              ref={fileInputRef}
            />
          </label>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="w-full md:w-2/3 flex flex-col bg-white rounded-xl shadow-sm border border-neutral-200 overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center px-4">
              <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
                <Sparkles className="w-6 h-6 text-emerald-600" />
              </div>
              <h3 className="text-lg font-semibold text-neutral-800 mb-2">Global Shared Assistant</h3>
              <p className="text-sm text-neutral-500 max-w-sm">
                I can assist you with agricultural queries. I use my prior knowledge deployment, and any documents uploaded in this shared session. I will cite my sources in my responses.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex gap-4 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded-full bg-emerald-100 flex-shrink-0 flex items-center justify-center border border-emerald-200 mt-1">
                  <Bot className="w-4 h-4 text-emerald-700" />
                </div>
              )}

              <div className={`max-w-[85%] rounded-2xl px-5 py-3 text-sm leading-relaxed shadow-sm ${
                m.role === 'user' 
                  ? 'bg-emerald-600 text-white rounded-tr-none' 
                  : 'bg-white border border-neutral-100 rounded-tl-none text-neutral-800'
              }`}>
                {m.content ? (
                  m.role === 'user' ? (
                    <div className="whitespace-pre-wrap break-words text-white" style={{ color: 'white' }}>{m.content}</div>
                  ) : (
                    <div className="prose prose-sm max-w-none text-neutral-800 dark:text-neutral-200">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          table: ({node, ...props}) => <div className="overflow-x-auto my-4"><table className="w-full text-sm text-left border-collapse border border-neutral-300 dark:border-neutral-700" {...props} /></div>,
                          thead: ({node, ...props}) => <thead className="bg-neutral-100 dark:bg-neutral-800" {...props} />,
                          th: ({node, ...props}) => <th className="border border-neutral-300 dark:border-neutral-700 px-4 py-2 font-semibold text-neutral-900 dark:text-neutral-100" {...props} />,
                          td: ({node, ...props}) => <td className="border border-neutral-300 dark:border-neutral-700 px-4 py-2 dark:text-neutral-200" {...props} />,
                          a: ({node, ...props}) => <a className="text-emerald-600 dark:text-emerald-400 hover:underline" {...props} />,
                          p: ({node, ...props}) => <p className="mb-2 last:mb-0" {...props} />,
                          ul: ({node, ...props}) => <ul className="list-disc list-outside ml-4 mb-2" {...props} />,
                          ol: ({node, ...props}) => <ol className="list-decimal list-outside ml-4 mb-2" {...props} />,
                          li: ({node, ...props}) => <li className="mb-1" {...props} />
                        }}
                      >
                        {m.content}
                      </ReactMarkdown>
                    </div>
                  )
                ) : (
                  <div className="flex items-center gap-2 h-5">
                    <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce"></span>
                  </div>
                )}
              </div>
              
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-neutral-200 flex-shrink-0 flex items-center justify-center border border-neutral-300 mt-1">
                  <User className="w-4 h-4 text-neutral-600" />
                </div>
              )}

            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input area */}
        <div className="p-4 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50">
          <form 
            onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
            className="flex gap-2 relative items-end"
          >
            <input 
               type="file" 
               accept="application/pdf"
               className="hidden"
               id="chat-file-upload"
               onChange={handleFileUpload}
               disabled={isUploading}
            />
            <label 
               htmlFor="chat-file-upload"
               className={`absolute left-3 bottom-2.5 p-2 rounded-lg transition-colors flex items-center justify-center pointer-events-auto z-10 ${isUploading ? 'text-emerald-400 cursor-wait' : 'text-neutral-500 hover:text-emerald-600 hover:bg-neutral-100 cursor-pointer'}`}
               title="Upload Document"
            >
               {isUploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Paperclip className="w-5 h-5" />}
            </label>

            <textarea
               value={inputMessage}
               onChange={(e) => setInputMessage(e.target.value)}
               placeholder="Ask anything or upload a file..."
               className="w-full resize-none py-3 pl-12 pr-12 rounded-xl border border-neutral-200 dark:border-neutral-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none transition-all shadow-sm bg-white dark:bg-neutral-800 text-sm text-neutral-800 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500"
               rows={2}
               disabled={isChatting}
               onKeyDown={(e) => {
                 if (e.key === 'Enter' && !e.shiftKey) {
                   e.preventDefault();
                   sendMessage();
                 }
               }}
            />
            <button
               type="submit"
               disabled={!inputMessage.trim() || isChatting}
               className="absolute right-3 bottom-2.5 p-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-neutral-300 disabled:text-neutral-500 text-white rounded-lg transition-colors flex items-center justify-center shadow-sm z-10"
               title="Send message"
            >
              <Send className="w-4 h-4 ml-0.5" />
            </button>
          </form>
          <div className="mt-2 text-[11px] text-center text-neutral-400 flex items-center justify-center gap-1">
            <AlertCircle className="w-3 h-3" />
            Uploaded documents and chats are shared globally in this session.
          </div>
        </div>
      </div>
    </div>
  )
}
