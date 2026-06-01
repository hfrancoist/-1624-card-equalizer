import { useRef, useState } from 'react'

interface Props {
  onFiles: (files: File[]) => void
  processing: boolean
}

// Recursively read a FileSystemEntry and collect all PNG files
function readEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return new Promise(resolve => {
      (entry as FileSystemFileEntry).file(f => {
        if (f.name.toLowerCase().endsWith('.png')) resolve([f])
        else resolve([])
      }, () => resolve([]))
    })
  }

  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    return new Promise(resolve => {
      const all: FileSystemEntry[] = []
      function readBatch() {
        reader.readEntries(async batch => {
          if (!batch.length) {
            // All batches read — recurse into each entry
            const nested = await Promise.all(all.map(readEntry))
            resolve(nested.flat())
          } else {
            all.push(...batch)
            readBatch() // readEntries only returns up to 100 at a time
          }
        }, () => resolve([]))
      }
      readBatch()
    })
  }

  return Promise.resolve([])
}

export default function DropZone({ onFiles, processing }: Props) {
  const [over, setOver] = useState(false)
  const [scanning, setScanning] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setOver(false)
    setScanning(true)

    const entries: FileSystemEntry[] = []
    for (let i = 0; i < e.dataTransfer.items.length; i++) {
      const entry = e.dataTransfer.items[i].webkitGetAsEntry()
      if (entry) entries.push(entry)
    }

    const allFiles = (await Promise.all(entries.map(readEntry))).flat()
    setScanning(false)
    if (allFiles.length) onFiles(allFiles)
  }

  function onInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).filter(
      f => f.name.toLowerCase().endsWith('.png')
    )
    if (files.length) onFiles(files)
    e.target.value = ''
  }

  const busy = processing || scanning

  return (
    <div
      onDragEnter={e => { e.preventDefault(); setOver(true) }}
      onDragOver={e => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      onClick={() => !busy && inputRef.current?.click()}
      style={{
        border: `2px dashed ${over ? '#FFCB05' : 'rgba(255,255,255,0.15)'}`,
        borderRadius: 16,
        padding: '48px 24px',
        textAlign: 'center',
        cursor: busy ? 'default' : 'pointer',
        backgroundColor: over ? 'rgba(255,203,5,0.05)' : 'rgba(255,255,255,0.02)',
        transition: 'border-color 0.2s, background-color 0.2s',
        userSelect: 'none',
      }}
    >
      <div style={{ fontSize: 36, marginBottom: 12 }}>
        {scanning ? '🔍' : '📂'}
      </div>
      <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
        {scanning ? 'Scanning folder…' : 'Drop PNG files or folders here'}
      </p>
      <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>
        {scanning ? 'Reading all subfolders recursively' : 'Supports nested folders · any depth · PNG only'}
      </p>

      <input
        ref={inputRef}
        type="file"
        accept=".png,image/png"
        multiple
        onChange={onInputChange}
        style={{ display: 'none' }}
      />
    </div>
  )
}
