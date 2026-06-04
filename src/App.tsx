import { useState, useCallback } from 'react'
import PasswordGate from './components/PasswordGate'
import DropZone from './components/DropZone'
import CardItem from './components/CardItem'
import { processFile } from './lib/processor'
import type { ProcessedCard } from './lib/processor'
import { identifyCard } from './lib/identify'
import type { CardMatch } from './lib/identify'

export interface CardEntry {
  id: string
  file: File
  status: 'pending' | 'processing' | 'done' | 'error'
  result?: ProcessedCard
  filename: string
  previewUrl?: string
  error?: string
  identifying?: boolean
  cardMatch?: CardMatch | null  // undefined = not yet identified, null = looked up, no match
  aiNumber?: string | null
  identifyError?: string
}

const PASSWORD = import.meta.env.VITE_APP_PASSWORD ?? '89098'

export default function App() {
  const [authed, setAuthed] = useState(() => sessionStorage.getItem('eq_auth') === '1')
  const [cards, setCards] = useState<CardEntry[]>([])
  const [processing, setProcessing] = useState(false)

  function handleAuth(pw: string): boolean {
    if (pw === PASSWORD) {
      sessionStorage.setItem('eq_auth', '1')
      setAuthed(true)
      return true
    }
    return false
  }

  const handleFiles = useCallback(async (files: File[]) => {
    const pngFiles = files.filter(f => f.type === 'image/png' || f.name.toLowerCase().endsWith('.png'))
    if (!pngFiles.length) return

    const placeholders: CardEntry[] = pngFiles.map(f => ({
      id: crypto.randomUUID(),
      file: f,
      status: 'pending',
      filename: f.name.replace(/\.png$/i, '.webp'),
    }))

    setCards(prev => [...prev, ...placeholders])
    setProcessing(true)

    for (const placeholder of placeholders) {
      setCards(prev => prev.map(c => c.id === placeholder.id ? { ...c, status: 'processing' } : c))
      try {
        const baseName = placeholder.file.name.replace(/\.png$/i, '')
        const results = await processFile(placeholder.file)
        const newEntries: CardEntry[] = results.map((result, i) => ({
          id: crypto.randomUUID(),
          file: placeholder.file,
          status: 'done' as const,
          result,
          previewUrl: URL.createObjectURL(result.blob),
          filename: results.length === 1
            ? `${baseName}.webp`
            : `${baseName}_${String(i + 1).padStart(2, '0')}.webp`,
          identifying: true,
        }))
        setCards(prev => [
          ...prev.filter(c => c.id !== placeholder.id),
          ...newEntries,
        ])

        // Skip identification for back scans — no card number on the back
        const isBack = /back/i.test(placeholder.file.name)
        if (isBack) {
          newEntries.forEach(entry => {
            setCards(prev => prev.map(c =>
              c.id === entry.id ? { ...c, identifying: false } : c
            ))
          })
        } else {
          // Identify fronts sequentially with a 3s gap to avoid rate limits
          ;(async () => {
            for (let i = 0; i < newEntries.length; i++) {
              const entry = newEntries[i]
              if (i > 0) await new Promise(r => setTimeout(r, 3000))
              try {
                const { match, aiNumber, error } = await identifyCard(entry.result!.blob)
                setCards(prev => prev.map(c =>
                  c.id === entry.id ? { ...c, identifying: false, cardMatch: match, aiNumber, identifyError: error } : c
                ))
              } catch (e: unknown) {
                setCards(prev => prev.map(c =>
                  c.id === entry.id ? { ...c, identifying: false, cardMatch: null, identifyError: e instanceof Error ? e.message : 'Unknown error' } : c
                ))
              }
            }
          })()
        }
      } catch (err) {
        setCards(prev => prev.map(c =>
          c.id === placeholder.id
            ? { ...c, status: 'error', error: err instanceof Error ? err.message : 'Processing failed' }
            : c
        ))
      }
    }

    setProcessing(false)
  }, [])

  function handleRename(id: string, name: string) {
    setCards(prev => prev.map(c => c.id === id ? { ...c, filename: name } : c))
  }

  function handleRemove(id: string) {
    setCards(prev => {
      const card = prev.find(c => c.id === id)
      if (card?.previewUrl) URL.revokeObjectURL(card.previewUrl)
      return prev.filter(c => c.id !== id)
    })
  }

  function triggerDownload(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name.endsWith('.webp') ? name : name + '.webp'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function handleDownloadAll() {
    cards
      .filter(c => c.status === 'done' && c.result)
      .forEach((c, i) => {
        // Stagger downloads slightly to avoid browser blocking
        setTimeout(() => triggerDownload(c.result!.blob, c.filename), i * 80)
      })
  }

  function handleClear() {
    cards.forEach(c => { if (c.previewUrl) URL.revokeObjectURL(c.previewUrl) })
    setCards([])
  }

  if (!authed) return <PasswordGate onAuth={handleAuth} />

  const doneCount = cards.filter(c => c.status === 'done').length
  const totalCount = cards.length

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0F0F0F', color: '#fff', fontFamily: "'DM Sans', system-ui, sans-serif" }}>

      {/* Header */}
      <header style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 24px',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
        position: 'sticky', top: 0,
        backgroundColor: 'rgba(15,15,15,0.92)',
        backdropFilter: 'blur(16px)',
        zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 10,
            backgroundColor: '#FFCB05',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 18, flexShrink: 0,
          }}>⚡</div>
          <div>
            <p style={{ fontSize: 13, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
              1624 Card Equalizer
            </p>
            <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', lineHeight: 1.2 }}>
              PNG → WebP · 910×1310 · 92% quality
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {totalCount > 0 && (
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginRight: 4 }}>
              {doneCount}/{totalCount} ready
            </span>
          )}
          {totalCount > 0 && (
            <button
              onClick={handleClear}
              style={{
                padding: '7px 12px', borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.1)',
                backgroundColor: 'transparent', color: 'rgba(255,255,255,0.5)',
                fontSize: 12, cursor: 'pointer',
              }}
            >
              Clear all
            </button>
          )}
          {doneCount > 0 && (
            <button
              onClick={handleDownloadAll}
              style={{
                padding: '7px 16px', borderRadius: 8,
                border: 'none',
                backgroundColor: '#FFCB05', color: '#000',
                fontSize: 12, fontWeight: 700, cursor: 'pointer',
              }}
            >
              ↓ Download all ({doneCount})
            </button>
          )}
          <button
            onClick={() => { sessionStorage.removeItem('eq_auth'); setAuthed(false) }}
            style={{
              padding: '7px 10px', borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.08)',
              backgroundColor: 'transparent', color: 'rgba(255,255,255,0.3)',
              fontSize: 12, cursor: 'pointer',
            }}
            title="Log out"
          >
            ⏏
          </button>
        </div>
      </header>

      <main style={{ padding: '24px', maxWidth: 1400, margin: '0 auto' }}>
        <DropZone onFiles={handleFiles} processing={processing} />

        {cards.length > 0 && (
          <>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              margin: '20px 0 14px',
            }}>
              <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', fontWeight: 500 }}>
                {totalCount} file{totalCount !== 1 ? 's' : ''} · click filename to rename
              </p>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
              gap: 14,
            }}>
              {cards.map(card => (
                <CardItem
                  key={card.id}
                  card={card}
                  onRename={name => handleRename(card.id, name)}
                  onRemove={() => handleRemove(card.id)}
                  onDownload={() => card.result && triggerDownload(card.result.blob, card.filename)}
                />
              ))}
            </div>
          </>
        )}

        {cards.length === 0 && (
          <div style={{
            marginTop: 48, textAlign: 'center',
            color: 'rgba(255,255,255,0.2)', fontSize: 13,
          }}>
            <p style={{ marginBottom: 6 }}>No files yet</p>
            <p>Drop PNGs above to start processing</p>
          </div>
        )}
      </main>
    </div>
  )
}
