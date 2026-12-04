/**
 * Host half of the prompt-templates plugin: one durable JSON document under the
 * Harness home, a small action table that mutates it, and two browser routes
 * guarded by the composition's trust fence.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const name = 'prompt-templates'
export const inject = ['webServer', 'connection']

const ROUTE_BASE = '/prompts'
const MAX_BODY_BYTES = 512 * 1024
const STATE_VERSION = 1

const MAX_GROUP_NAME = 60
const MAX_TITLE = 120
const MAX_CONTENT = 20000

/**
 * The starter group's id is a constant, not a generated one: a brand-new store
 * is not written to disk until the first successful action, so every read of an
 * empty store would otherwise invent a new group id and reject the group id the
 * page had just read.
 */
const DEFAULT_GROUP_ID = 'general'
const DEFAULT_GROUP_NAME = 'General'

class ActionError extends Error {
  constructor(code) { super(code); this.code = code }
}

function homeDir() { return process.env.DSH_HOME ?? join(homedir(), '.dsh') }
function storeDir() { const dir = join(homeDir(), 'prompts'); mkdirSync(dir, { recursive: true }); return dir }
function stateFile() { return join(storeDir(), 'prompts.json') }

function emptyState() { return { version: STATE_VERSION, revision: 0, updatedAt: Date.now(), groups: [], templates: [] } }

function defaultGroups() { return [{ id: DEFAULT_GROUP_ID, name: DEFAULT_GROUP_NAME, order: 0 }] }

function newId() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` }
function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) }

function normalizeGroup(value, order) {
  if (!isObject(value)) return null
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, MAX_GROUP_NAME) : ''
  if (name === '') return null
  return {
    id: typeof value.id === 'string' && value.id !== '' ? value.id : newId(),
    name,
    order: Number.isFinite(value.order) ? value.order : order,
  }
}

function normalizeTemplate(value, order) {
  if (!isObject(value)) return null
  const title = typeof value.title === 'string' ? value.title.trim().slice(0, MAX_TITLE) : ''
  if (title === '') return null
  const content = typeof value.content === 'string' ? value.content.slice(0, MAX_CONTENT) : ''
  const groupId = typeof value.groupId === 'string' ? value.groupId : null
  const createdAt = Number.isFinite(value.createdAt) ? value.createdAt : Date.now()
  const updatedAt = Number.isFinite(value.updatedAt) ? value.updatedAt : createdAt
  return {
    id: typeof value.id === 'string' && value.id !== '' ? value.id : newId(),
    groupId,
    title,
    content,
    order: Number.isFinite(value.order) ? value.order : order,
    createdAt,
    updatedAt,
  }
}

function normalizeState(value) {
  const state = emptyState()
  if (!isObject(value)) {
    state.groups.push(...defaultGroups())
    return state
  }
  state.revision = Number.isFinite(value.revision) && value.revision >= 0 ? Math.floor(value.revision) : 0
  if (Number.isFinite(value.updatedAt)) state.updatedAt = value.updatedAt
  const seenG = new Set()
  let gi = 0
  for (const raw of Array.isArray(value.groups) ? value.groups : []) {
    const g = normalizeGroup(raw, gi++)
    if (g === null || seenG.has(g.id)) continue
    seenG.add(g.id)
    state.groups.push(g)
  }
  // ensure at least one default group
  if (state.groups.length === 0) {
    state.groups.push(...defaultGroups())
  }
  const seenT = new Set()
  let ti = 0
  for (const raw of Array.isArray(value.templates) ? value.templates : []) {
    const t = normalizeTemplate(raw, ti++)
    if (t === null || seenT.has(t.id)) continue
    // drop templates pointing at missing groups -> assign first group
    if (t.groupId === null || !state.groups.some((g) => g.id === t.groupId)) {
      t.groupId = state.groups[0].id
    }
    seenT.add(t.id)
    state.templates.push(t)
  }
  // normalize orders
  state.groups.forEach((g, i) => { g.order = i })
  // per-group template order
  const byGroup = new Map()
  for (const t of state.templates) {
    if (!byGroup.has(t.groupId)) byGroup.set(t.groupId, [])
    byGroup.get(t.groupId).push(t)
  }
  for (const arr of byGroup.values()) arr.forEach((t, i) => { t.order = i })
  return state
}

function loadState() {
  let text
  try { text = readFileSync(stateFile(), 'utf8') } catch (e) {
    if (e.code === 'ENOENT') return normalizeState(null)
    throw e
  }
  let parsed
  try { parsed = JSON.parse(text) } catch { return normalizeState(null) }
  if (isObject(parsed) && Number.isFinite(parsed.version) && parsed.version > STATE_VERSION) throw new ActionError('unsupported-version')
  return normalizeState(parsed)
}

function saveState(state) {
  state.version = STATE_VERSION
  state.revision += 1
  state.updatedAt = Date.now()
  const file = stateFile()
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  renameSync(temp, file)
}

function reqText(v, code, max) {
  if (typeof v !== 'string' || v.trim() === '') throw new ActionError(code)
  return v.trim().slice(0, max)
}

/** Make one group's template orders contiguous again after an insert or removal. */
function renumberGroup(state, groupId) {
  const items = state.templates.filter((x) => x.groupId === groupId).sort((a, b) => a.order - b.order)
  items.forEach((x, i) => { x.order = i })
}

const ACTIONS = {
  'group/add'(state, payload) {
    const name = reqText(payload.name, 'invalid-name', MAX_GROUP_NAME)
    const id = newId()
    state.groups.push({ id, name, order: state.groups.length })
    return { id }
  },
  'group/rename'(state, payload) {
    const id = reqText(payload.id, 'invalid-id', 64)
    const g = state.groups.find((x) => x.id === id)
    if (!g) throw new ActionError('group-not-found')
    g.name = reqText(payload.name, 'invalid-name', MAX_GROUP_NAME)
    return {}
  },
  'group/remove'(state, payload) {
    const id = reqText(payload.id, 'invalid-id', 64)
    const idx = state.groups.findIndex((x) => x.id === id)
    if (idx < 0) throw new ActionError('group-not-found')
    if (state.groups.length <= 1) throw new ActionError('last-group')
    state.groups.splice(idx, 1)
    // remove templates in group
    state.templates = state.templates.filter((t) => t.groupId !== id)
    // reassign any orphan templates to first group
    const first = state.groups[0].id
    for (const t of state.templates) if (!state.groups.some((g) => g.id === t.groupId)) t.groupId = first
    return {}
  },
  'template/add'(state, payload) {
    const groupId = reqText(payload.groupId, 'invalid-group', 64)
    if (!state.groups.some((g) => g.id === groupId)) throw new ActionError('group-not-found')
    const title = reqText(payload.title, 'invalid-title', MAX_TITLE)
    const content = typeof payload.content === 'string' ? payload.content.slice(0, MAX_CONTENT) : ''
    const now = Date.now()
    const id = newId()
    const t = { id, groupId, title, content, order: Number.MAX_SAFE_INTEGER, createdAt: now, updatedAt: now }
    state.templates.push(t)
    // The new template joins the end of its group.
    renumberGroup(state, groupId)
    return { id }
  },
  'template/update'(state, payload) {
    const id = reqText(payload.id, 'invalid-id', 64)
    const t = state.templates.find((x) => x.id === id)
    if (!t) throw new ActionError('template-not-found')
    if (payload.title !== undefined) t.title = reqText(payload.title, 'invalid-title', MAX_TITLE)
    if (payload.content !== undefined) t.content = typeof payload.content === 'string' ? payload.content.slice(0, MAX_CONTENT) : ''
    if (payload.groupId !== undefined) {
      const gid = reqText(payload.groupId, 'invalid-group', 64)
      if (!state.groups.some((g) => g.id === gid)) throw new ActionError('group-not-found')
      if (gid !== t.groupId) {
        const previous = t.groupId
        t.groupId = gid
        // The moved template joins the end of its new group.
        t.order = Number.MAX_SAFE_INTEGER
        renumberGroup(state, gid)
        renumberGroup(state, previous)
      }
    }
    t.updatedAt = Date.now()
    return {}
  },
  'template/remove'(state, payload) {
    const id = reqText(payload.id, 'invalid-id', 64)
    const idx = state.templates.findIndex((x) => x.id === id)
    if (idx < 0) throw new ActionError('template-not-found')
    const groupId = state.templates[idx].groupId
    state.templates.splice(idx, 1)
    renumberGroup(state, groupId)
    return {}
  },
  'template/duplicate'(state, payload) {
    const id = reqText(payload.id, 'invalid-id', 64)
    const src = state.templates.find((x) => x.id === id)
    if (!src) throw new ActionError('template-not-found')
    const now = Date.now()
    // A fractional order lands the copy directly after its source once the
    // group is renumbered.
    const copy = {
      id: newId(),
      groupId: src.groupId,
      title: `${src.title} copy`.slice(0, MAX_TITLE),
      content: src.content,
      order: src.order + 0.5,
      createdAt: now,
      updatedAt: now,
    }
    state.templates.push(copy)
    renumberGroup(state, src.groupId)
    return { id: copy.id }
  },
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}
function sendMethodNotAllowed(res, allow) { res.statusCode = 405; res.setHeader('allow', allow); res.end() }

async function readBoundedBody(req) {
  const chunks = []; let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) { req.resume(); return null }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

function rejected(ctx, req, res) {
  const rejection = ctx.connection.requestRejection(req)
  if (rejection === undefined) return false
  res.statusCode = rejection; res.end(); return true
}

export function apply(ctx, rawConfig) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact', path: `${ROUTE_BASE}/state`,
    handler: (req, res) => {
      if (rejected(ctx, req, res)) return
      if (req.method !== 'GET') { sendMethodNotAllowed(res, 'GET'); return }
      try {
        const state = loadState()
        sendJson(res, 200, { state })
      } catch (e) {
        const code = e instanceof ActionError ? e.code : 'state-unreadable'
        sendJson(res, 409, { error: code })
      }
    },
  }), `prompts: GET ${ROUTE_BASE}/state`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact', path: `${ROUTE_BASE}/action`,
    handler: async (req, res) => {
      if (rejected(ctx, req, res)) return
      if (req.method !== 'POST') { sendMethodNotAllowed(res, 'POST'); return }
      const mediaType = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
      if (mediaType !== 'application/json') { sendJson(res, 415, { error: 'content-type-required' }); return }
      const text = await readBoundedBody(req)
      if (text === null) { sendJson(res, 413, { error: 'body-too-large' }); return }
      let body
      try { body = JSON.parse(text) } catch { sendJson(res, 400, { error: 'invalid-json' }); return }
      if (!isObject(body) || typeof body.action !== 'string') { sendJson(res, 400, { error: 'invalid-action' }); return }
      const handler = ACTIONS[body.action]
      if (handler === undefined) { sendJson(res, 400, { error: 'unknown-action' }); return }
      let state
      try { state = loadState() } catch (e) {
        const code = e instanceof ActionError ? e.code : 'state-unreadable'
        sendJson(res, 409, { error: code }); return
      }
      if (body.expectedRevision !== undefined && body.expectedRevision !== state.revision) {
        sendJson(res, 409, { error: 'stale-revision', state }); return
      }
      const payload = isObject(body.payload) ? body.payload : {}
      let result
      try { result = handler(state, payload) ?? {} } catch (e) {
        const code = e instanceof ActionError ? e.code : 'action-failed'
        sendJson(res, 400, { error: code, state }); return
      }
      try { saveState(state) } catch (e) { sendJson(res, 500, { error: 'save-failed' }); return }
      sendJson(res, 200, { state, itemId: typeof result.id === 'string' ? result.id : null })
    },
  }), `prompts: POST ${ROUTE_BASE}/action`)
}