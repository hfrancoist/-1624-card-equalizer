import { useState, useCallback } from 'react'
import type { CardEntry } from '../App'
import type { CardMatch } from '../lib/identify'

interface Props {
  card: CardEntry
  onRename: (name: string) => void
  onRemove: () => void
  onDownload: () => void
}

const STATUS_COLOR = {
  pending: 'rgba(255,255,255,0.3)',
  processing: '#FFCB05',
  done: '#22c55e',
  error: '#ef4444',
}

const STATUS_LABEL = {
  pending: 'Queued',
  processing: 'Processing…',
  done: 'Ready',
  error: 'Error',
}

function slugify(name: string, cardNumber: string): string {
  const slug = name
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const num = cardNumber.replace(/\//g, '-')
  return `${slug}_${num}`
}

export default function CardItem({ card, onRename, onRemove, onDownload }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  function startEdit() {
    setDraft(card.filename.replace(/\.webp$/i, ''))
    setEditing(true)
  }

  function startEditWithSuggestion(name: string, cardNumber: string) {
    setDraft(slugify(name, cardNumber))
    setEditing(true)
  }

  function commitEdit() {
    const name = draft.trim()
    if (name) onRename(name.endsWith('.webp') ? name : name + '.webp')
    setEditing(false)
  }

  const displayName = card.filename.replace(/\.webp$/i, '')

  return (
    <div style={{
      backgroundColor: 'rgba(255,255,255,0.04)',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: 14,
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {/* Preview */}
      <div style={{
        aspectRatio: '5/7',
        backgroundColor: 'rgba(255,255,255,0.03)',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {card.previewUrl ? (
          <img
            src={card.previewUrl}
            alt={card.filename}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : card.status === 'processing' ? (
          <div style={{ textAlign: 'center' }}>
            <div style={{
              width: 28, height: 28,
              border: '3px solid rgba(255,255,255,0.1)',
              borderTop: '3px solid #FFCB05',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
              margin: '0 auto 10px',
            }} />
            <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>Processing…</p>
          </div>
        ) : card.status === 'error' ? (
          <div style={{ textAlign: 'center', padding: 16 }}>
            <p style={{ fontSize: 24, marginBottom: 6 }}>⚠️</p>
            <p style={{ fontSize: 11, color: '#ef4444' }}>{card.error}</p>
          </div>
        ) : (
          <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>Queued</p>
        )}

        {/* Status badge */}
        <div style={{
          position: 'absolute', top: 8, right: 8,
          padding: '3px 8px', borderRadius: 999,
          backgroundColor: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(8px)',
          fontSize: 10, fontWeight: 600,
          color: STATUS_COLOR[card.status],
        }}>
          {STATUS_LABEL[card.status]}
        </div>

        {/* Remove button */}
        <button
          onClick={onRemove}
          style={{
            position: 'absolute', top: 8, left: 8,
            width: 24, height: 24,
            borderRadius: '50%',
            backgroundColor: 'rgba(0,0,0,0.6)',
            border: 'none',
            color: 'rgba(255,255,255,0.6)',
            fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
            lineHeight: 1,
          }}
        >
          ×
        </button>
      </div>

      {/* Info + actions */}
      <div style={{ padding: '10px 12px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Filename */}
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={e => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditing(false) }}
            style={{
              width: '100%',
              padding: '5px 8px',
              borderRadius: 6,
              border: '1.5px solid #FFCB05',
              backgroundColor: 'rgba(255,255,255,0.06)',
              color: '#fff',
              fontSize: 12,
            }}
          />
        ) : (
          <button
            onClick={startEdit}
            title="Click to rename"
            style={{
              background: 'none', border: 'none',
              color: 'rgba(255,255,255,0.85)',
              fontSize: 12, fontWeight: 500,
              textAlign: 'left',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              cursor: 'text',
              padding: 0,
            }}
          >
            ✏️ {displayName}
          </button>
        )}

        <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginTop: -4 }}>
          .webp · 910×1310
        </p>

        {/* Card identification */}
        <MatchSection card={card} onAccept={onRename} onSuggest={startEditWithSuggestion} />

        {/* Download */}
        <button
          onClick={onDownload}
          disabled={card.status !== 'done'}
          style={{
            width: '100%', padding: '8px 0',
            borderRadius: 8, border: 'none',
            backgroundColor: card.status === 'done' ? '#FFCB05' : 'rgba(255,255,255,0.06)',
            color: card.status === 'done' ? '#000' : 'rgba(255,255,255,0.2)',
            fontSize: 12, fontWeight: 700,
            cursor: card.status === 'done' ? 'pointer' : 'default',
            transition: 'background-color 0.15s',
          }}
        >
          {card.status === 'done' ? '↓ Download' : '—'}
        </button>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}

function MatchSection({ card, onAccept, onSuggest }: { card: CardEntry; onAccept: (name: string) => void; onSuggest: (name: string, cardNumber: string) => void }) {
  if (card.status !== 'done') return null

  if (card.identifying) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '6px 8px', borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div style={{
          width: 10, height: 10, flexShrink: 0,
          border: '2px solid rgba(255,255,255,0.15)',
          borderTop: '2px solid rgba(255,203,5,0.7)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
        <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)' }}>Identifying…</span>
      </div>
    )
  }

  const m: CardMatch | null | undefined = card.cardMatch

  if (m === null) {
    return (
      <div style={{
        padding: '6px 8px', borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.06)',
        display: 'flex', flexDirection: 'column', gap: 3,
      }}>
        {card.aiNumber
          ? <span style={{ fontSize: 10, color: 'rgba(255,165,0,0.8)' }}>Read: "{card.aiNumber}" — not in DB</span>
          : <span style={{ fontSize: 10, color: '#ef4444' }}>{card.identifyError ?? 'Identify failed'}</span>
        }
      </div>
    )
  }

  if (!m) return null

  return <MatchCard m={m} onAccept={onAccept} onSuggest={onSuggest} />
}

function MatchCard({ m, onSuggest }: { m: CardMatch; onAccept: (name: string) => void; onSuggest: (name: string, cardNumber: string) => void }) {
  const [copied, setCopied] = useState(false)

  const copyId = useCallback(() => {
    navigator.clipboard.writeText(m.id).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }, [m.id])

  return (
    <div style={{
      padding: '7px 8px', borderRadius: 8,
      backgroundColor: 'rgba(255,203,5,0.06)',
      border: '1px solid rgba(255,203,5,0.18)',
      display: 'flex', flexDirection: 'column', gap: 5,
    }}>
      {/* Card name — click to fill filename field with suggested name */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 4 }}>
        <button
          onClick={() => onSuggest(m.name_en, m.card_number)}
          title="Click to fill filename with card name"
          style={{
            background: 'none', border: 'none', padding: 0,
            textAlign: 'left', cursor: 'pointer', minWidth: 0,
          }}
        >
          <p style={{
            fontSize: 11, fontWeight: 600,
            color: '#FFCB05',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            textDecoration: 'underline', textUnderlineOffset: 2,
          }}>
            {m.name_en}
          </p>
        </button>
        <span style={{
          fontSize: 9, fontWeight: 700, letterSpacing: '0.04em',
          color: 'rgba(255,255,255,0.35)', flexShrink: 0, marginTop: 1,
          textTransform: 'uppercase',
        }}>
          {m.game === 'pokemon' ? 'PKM' : 'OP'}
        </span>
      </div>

      <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', marginTop: -2 }}>
        {m.set_code} · {m.card_number} · {m.rarity}
      </p>

      {/* ID — click to copy */}
      <button
        onClick={copyId}
        title="Click to copy ID"
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          width: '100%', padding: '5px 8px',
          borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)',
          backgroundColor: 'rgba(255,255,255,0.04)',
          cursor: 'pointer', gap: 6,
        }}
      >
        <span style={{
          fontSize: 10, color: 'rgba(255,255,255,0.45)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          fontFamily: 'monospace',
        }}>
          {m.id}
        </span>
        <span style={{ fontSize: 10, color: copied ? '#22c55e' : 'rgba(255,255,255,0.3)', flexShrink: 0 }}>
          {copied ? '✓' : '⎘'}
        </span>
      </button>
    </div>
  )
}
