import { useCallback, useEffect, useRef, useState } from 'react'
import { removeBackground } from '@imgly/background-removal'
import './App.css'

type Status = 'idle' | 'processing' | 'done' | 'error'
type View = 'result' | 'original'

const BACKDROPS = [
  { id: 'transparent', label: 'Transparent', value: null },
  { id: 'white', label: 'White', value: '#ffffff' },
  { id: 'black', label: 'Black', value: '#14181f' },
  { id: 'blue', label: 'Blue', value: '#2f5bff' },
  { id: 'yellow', label: 'Yellow', value: '#ffd23f' },
]

const MAX_MB = 15

function App() {
  const [file, setFile] = useState<File | null>(null)
  const [originalUrl, setOriginalUrl] = useState<string | null>(null)
  const [resultBlob, setResultBlob] = useState<Blob | null>(null)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('result')
  const [backdrop, setBackdrop] = useState('transparent')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Clean up object URLs
  useEffect(() => () => { if (originalUrl) URL.revokeObjectURL(originalUrl) }, [originalUrl])
  useEffect(() => () => { if (resultUrl) URL.revokeObjectURL(resultUrl) }, [resultUrl])

  const reset = () => {
    setFile(null)
    setOriginalUrl(null)
    setResultBlob(null)
    setResultUrl(null)
    setStatus('idle')
    setProgress(0)
    setError('')
    setView('result')
    setBackdrop('transparent')
    if (inputRef.current) inputRef.current.value = ''
  }

  const run = useCallback(async (f: File) => {
    setStatus('processing')
    setProgress(0)
    setError('')
    try {
      const blob = await removeBackground(f, {
        progress: (_key: string, current: number, total: number) => {
          if (total > 0) setProgress(Math.round((current / total) * 100))
        },
      })
      setResultBlob(blob)
      setResultUrl(URL.createObjectURL(blob))
      setStatus('done')
      setView('result')
    } catch (e) {
      console.error(e)
      setError('Something went wrong while removing the background. Try a different image.')
      setStatus('error')
    }
  }, [])

  const handleFile = (f?: File | null) => {
    if (!f) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) {
      setError('Use a PNG, JPG, or WebP image.')
      setStatus('error')
      return
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      setError(`That file is over ${MAX_MB} MB. Choose a smaller image.`)
      setStatus('error')
      return
    }
    setFile(f)
    setOriginalUrl(URL.createObjectURL(f))
    setResultBlob(null)
    setResultUrl(null)
    run(f)
  }

  const download = async () => {
    if (!resultBlob || !file) return
    const color = BACKDROPS.find((b) => b.id === backdrop)?.value ?? null
    let blob = resultBlob
    if (color) {
      const bmp = await createImageBitmap(resultBlob)
      const canvas = document.createElement('canvas')
      canvas.width = bmp.width
      canvas.height = bmp.height
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = color
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bmp, 0, 0)
      blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'))
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = file.name.replace(/\.[^.]+$/, '') + '-no-bg.png'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const stageColor = BACKDROPS.find((b) => b.id === backdrop)?.value
  const showingResult = view === 'result' && resultUrl

  return (
    <main className="app">
      <header className="top">
        <h1>Cutout</h1>
        <p>Remove the background from any photo. Everything runs in your browser, so your image never leaves your device.</p>
      </header>

      {!file ? (
        <section
          className={`drop ${dragging ? 'is-over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            handleFile(e.dataTransfer.files?.[0])
          }}
        >
          <div className="drop-art checker" aria-hidden="true">
            <span />
          </div>
          <h2>Drop an image here</h2>
          <p>PNG, JPG, or WebP up to {MAX_MB} MB</p>
          <button type="button" className="btn primary" onClick={() => inputRef.current?.click()}>
            Choose image
          </button>
          {status === 'error' && <p className="error" role="alert">{error}</p>}
        </section>
      ) : (
        <section className="workbench">
          <div className="stage-wrap">
            <div className="tabs" role="tablist" aria-label="Preview">
              <button
                role="tab"
                aria-selected={view === 'original'}
                className={view === 'original' ? 'tab on' : 'tab'}
                onClick={() => setView('original')}
              >
                Original
              </button>
              <button
                role="tab"
                aria-selected={view === 'result'}
                className={view === 'result' ? 'tab on' : 'tab'}
                onClick={() => setView('result')}
                disabled={!resultUrl}
              >
                No background
              </button>
            </div>

            <div
              className={`stage ${showingResult && !stageColor ? 'checker' : ''}`}
              style={showingResult && stageColor ? { background: stageColor } : undefined}
            >
              {status === 'processing' && (
                <div className="busy" role="status">
                  <div className="bar"><i style={{ width: `${Math.max(progress, 6)}%` }} /></div>
                  <p>{progress < 100 ? 'Removing background…' : 'Finishing up…'}</p>
                  <small>The first image downloads the AI model, so it takes longer.</small>
                </div>
              )}
              <img
                src={showingResult ? resultUrl! : originalUrl!}
                alt={showingResult ? 'Image with background removed' : 'Original image'}
                className={status === 'processing' ? 'dim' : ''}
              />
            </div>
          </div>

          <aside className="panel">
            <h2>Backdrop</h2>
            <div className="swatches" role="radiogroup" aria-label="Backdrop">
              {BACKDROPS.map((b) => (
                <button
                  key={b.id}
                  role="radio"
                  aria-checked={backdrop === b.id}
                  aria-label={b.label}
                  title={b.label}
                  disabled={status !== 'done'}
                  className={`swatch ${backdrop === b.id ? 'on' : ''} ${b.value ? '' : 'checker'}`}
                  style={b.value ? { background: b.value } : undefined}
                  onClick={() => { setBackdrop(b.id); setView('result') }}
                />
              ))}
            </div>

            {status === 'error' && <p className="error" role="alert">{error}</p>}

            <div className="actions">
              <button type="button" className="btn primary" onClick={download} disabled={status !== 'done'}>
                Download PNG
              </button>
              {status === 'error' && file && (
                <button type="button" className="btn" onClick={() => run(file)}>Try again</button>
              )}
              <button type="button" className="btn ghost" onClick={reset}>Start over</button>
            </div>
          </aside>
        </section>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
    </main>
  )
}

export default App