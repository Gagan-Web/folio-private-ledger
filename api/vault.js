const { createHash, timingSafeEqual } = require('node:crypto')

const hash = value => createHash('sha256').update(value).digest('hex')
const isBytes = (value, length) => Array.isArray(value) && value.length === length &&
  value.every(byte => Number.isInteger(byte) && byte >= 0 && byte < 256)

function encryptedEnvelope(raw) {
  if (typeof raw !== 'string' || raw.length > 2500000) return false
  try {
    const sealed = JSON.parse(raw)
    return sealed.v === 1 && isBytes(sealed.iv, 12) && isBytes(sealed.salt, 16) &&
      Array.isArray(sealed.data) && sealed.data.length >= 16 && isBytes(sealed.data, sealed.data.length)
  } catch { return false }
}

module.exports = async function vault(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') return res.status(405).end()
  const { id, proof, action, revision, raw } = req.body || {}
  const named = typeof id === 'string' && /^user:[a-z0-9_]{3,32}$/.test(id)
  if ((!named && !/^[a-f0-9]{32}$/.test(id || '')) || !/^[a-f0-9]{64}$/.test(proof || '')) return res.status(403).end()
  const pathId = hash(id)
  if (!named && !(process.env.FOLIO_ALLOWED_IDS || '').split(',').includes(pathId)) return res.status(403).end()
  if (!(named ? ['read','register','write'] : ['read','create','write']).includes(action)) return res.status(400).end()
  if (action !== 'read' && !encryptedEnvelope(raw)) return res.status(400).end()
  const path = (named ? 'accounts/' : 'vaults/') + pathId + '.json'
  try {
    const { get, list, put } = await import('@vercel/blob')
    const prefix = path.slice(0, -5) + '/versions/'
    // A lower fixed-width filename is a newer snapshot. Every write claims a new slot.
    const versions = await list({prefix,limit:1})
    const latest = versions.blobs[0]
    const currentPath = latest ? latest.pathname : path
    const existing = await get(currentPath, {access:'private',useCache:false})
    const auth = hash(proof)
    let destination = path
    if (existing) {
      if (action === 'register') return res.status(409).end()
      const saved = await new Response(existing.stream).json()
      if (!timingSafeEqual(Buffer.from(saved.auth), Buffer.from(auth))) return res.status(403).end()
      const currentRevision = hash(saved.raw)
      if (action === 'read') return res.json(revision === currentRevision ? {revision} : {revision:currentRevision,raw:saved.raw})
      if (saved.raw === raw) return res.json({revision:currentRevision})
      if (action === 'create' || !revision || (revision !== currentRevision && revision !== existing.blob.etag)) return res.status(409).end()
      const slot = latest ? Number(currentPath.slice(prefix.length,-5))-1 : 999999999999
      if (!Number.isSafeInteger(slot) || slot < 0) throw Error('Invalid vault version')
      destination = prefix + String(slot).padStart(12,'0') + '.json'
    } else if (latest) {
      return res.status(503).end()
    } else if (!['create','register'].includes(action)) return res.status(404).end()
    await put(destination, JSON.stringify({auth,raw}), {
      access:'private',addRandomSuffix:false,contentType:'application/json',allowOverwrite:false
    })
    return res.json({revision:hash(raw)})
  } catch (error) {
    if (/precondition|already exists/i.test(error.name + ' ' + error.message)) return res.status(409).end()
    console.error('Vault storage request failed', error.name)
    return res.status(503).end()
  }
}
