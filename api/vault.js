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
    const { get, put } = await import('@vercel/blob')
    const existing = await get(path, { access:'private', useCache:false })
    const auth = hash(proof)
    let storageEtag
    if (existing) {
      if (action === 'register') return res.status(409).end()
      const saved = await new Response(existing.stream).json()
      if (!timingSafeEqual(Buffer.from(saved.auth), Buffer.from(auth))) return res.status(403).end()
      storageEtag = existing.blob.etag
      const etag = hash(saved.raw)
      if (action === 'read') return res.json(revision === etag ? { revision } : { revision:etag, raw:saved.raw })
      if (saved.raw === raw) return res.json({revision:etag})
      if (action === 'create' || !revision || (revision !== etag && revision !== storageEtag)) return res.status(409).end()
    } else if (!['create','register'].includes(action)) return res.status(404).end()
    await put(path, JSON.stringify({auth,raw}), {
      access:'private', addRandomSuffix:false, contentType:'application/json',
      allowOverwrite:action === 'write', ...(action === 'write' ? {ifMatch:storageEtag} : {})
    })
    return res.json({revision:hash(raw)})
  } catch (error) {
    if (/precondition|already exists/i.test(error.name + ' ' + error.message)) return res.status(409).end()
    console.error('Vault storage request failed', error.name)
    return res.status(503).end()
  }
}
