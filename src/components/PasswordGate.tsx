import { useState } from 'react'

export default function PasswordGate({ onAuth }: { onAuth: (pw: string) => boolean }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState(false)
  const [shake, setShake] = useState(false)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const ok = onAuth(value)
    if (!ok) {
      setError(true)
      setShake(true)
      setTimeout(() => setShake(false), 400)
      setValue('')
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      backgroundColor: '#0F0F0F',
      padding: 24,
    }}>
      <div style={{ width: '100%', maxWidth: 340, textAlign: 'center' }}>
        <div style={{
          width: 56, height: 56, borderRadius: 16,
          backgroundColor: '#FFCB05',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 24px',
          fontSize: 28,
        }}>
          ⚡
        </div>

        <h1 style={{ fontSize: 21, fontWeight: 700, marginBottom: 6, letterSpacing: '-0.03em' }}>
          1624 Card Equalizer
        </h1>
        <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.38)', marginBottom: 36 }}>
          Internal tool · enter password to continue
        </p>

        <form onSubmit={submit}>
          <input
            type="password"
            value={value}
            onChange={e => { setValue(e.target.value); setError(false) }}
            placeholder="Password"
            autoFocus
            style={{
              width: '100%',
              padding: '13px 16px',
              borderRadius: 12,
              border: `1.5px solid ${error ? '#ef4444' : 'rgba(255,255,255,0.12)'}`,
              backgroundColor: 'rgba(255,255,255,0.06)',
              color: '#fff',
              fontSize: 15,
              marginBottom: 12,
              display: 'block',
              animation: shake ? 'shake 0.35s ease' : 'none',
            }}
          />
          <button
            type="submit"
            style={{
              width: '100%',
              padding: '13px',
              borderRadius: 12,
              border: 'none',
              backgroundColor: '#FFCB05',
              color: '#000',
              fontSize: 14, fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Enter
          </button>
          {error && (
            <p style={{ fontSize: 12, color: '#ef4444', marginTop: 10 }}>
              Incorrect password
            </p>
          )}
        </form>
      </div>

      <style>{`
        @keyframes shake {
          0%,100% { transform: translateX(0); }
          20%,60%  { transform: translateX(-8px); }
          40%,80%  { transform: translateX(8px); }
        }
      `}</style>
    </div>
  )
}
