export interface CardMatch {
  id: string
  game: string
  set_code: string
  set_name: string
  card_number: string
  name_en: string
  rarity: string
  language: string
}

export interface IdentifyResult {
  match: CardMatch | null
  confidence: 'high' | 'medium' | 'low'
  aiNumber?: string | null
  error?: string
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export async function identifyCard(blob: Blob): Promise<IdentifyResult> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
  const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

  if (!supabaseUrl || !supabaseKey) {
    return { match: null, confidence: 'low', error: 'Supabase not configured' }
  }

  const b64 = await blobToBase64(blob)

  let res: Response
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/identify-card`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
      },
      body: JSON.stringify({ image: b64 }),
    })
  } catch (e) {
    return { match: null, confidence: 'low', error: `Network error: ${e instanceof Error ? e.message : String(e)}` }
  }

  let data: { match: CardMatch | null; aiNumber?: string; error?: string }
  try {
    data = await res.json()
  } catch {
    return { match: null, confidence: 'low', error: `Bad response from edge function (${res.status})` }
  }

  if (!res.ok || data.error) {
    return { match: null, confidence: 'low', aiNumber: data.aiNumber, error: data.error ?? `Edge function error ${res.status}` }
  }

  return {
    match: data.match,
    confidence: data.match ? 'high' : 'low',
    aiNumber: data.aiNumber,
    error: data.match ? undefined : data.error,
  }
}
