/**
 * Host half of compaction-threshold.
 *
 * DSH mounts `@deepseek-ai/dsh-compaction-basic` once per agent preset, and a
 * preset's row config is replaced whole — which is why editing the threshold
 * used to mean copying a preset's entire plugin list. This plugin leaves those
 * lists alone: it watches the four built-in preset rows in the live Loader and,
 * for each one, adds a single `thresholdRatio` to the `compaction-basic` row
 * inside the preset's `compaction` group. Everything else stays bit-for-bit as
 * the bundle declared it.
 *
 * The four ratios are this plugin's own config, so the Plugins page edits an
 * ordinary row through `configEditor`; nothing here rewrites the profile patch.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Cordis function-plugin name. */
export const name = 'compaction-threshold'

/** Services the routes and the row scan need. */
export const inject = ['loader', 'webServer', 'connection']

/** Route shared with the browser half. */
const ROUTE = '/compaction-thresholds'

/** Built-in presets, in display order, with the config key each one reads. */
const MODES = [
  { key: 'standard', preset: 'preset-standard' },
  { key: 'cordis', preset: 'preset-cordis' },
  { key: 'ptc', preset: 'preset-ptc' },
  { key: 'minimal', preset: 'preset-minimal' },
]

/** Ratio used when a preset has no configured value. */
const DEFAULT_RATIO = 0.5

/** Wait this long after a profile reload before re-applying the ratios. */
const RELOAD_DEBOUNCE_MS = 250

/** Largest accepted request body; the payload is four numbers. */
const MAX_BODY_BYTES = 4096

/**
 * Read one accepted ratio, or the default.
 *
 * @param value - untrusted configured value.
 * @returns a number in (0, 1].
 */
function ratioOf(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1
    ? value
    : DEFAULT_RATIO
}

/**
 * Coerce the row config into complete per-mode ratios.
 *
 * @param config - raw plugin config.
 * @returns one ratio per built-in mode.
 */
function normalize(config) {
  const out = {}
  for (const mode of MODES) out[mode.key] = ratioOf(config?.[mode.key])
  return out
}

/**
 * Absolute status file, so a shell can check what the live Loader holds.
 *
 * @returns path under the Harness home cache directory.
 */
function statusPath() {
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME.trim()
    : join(homedir(), '.dsh')
  return join(home, 'cache', 'compaction-threshold.json')
}

/**
 * Locate the `compaction-basic` row inside one preset's plugin list.
 *
 * @param plugins - the preset row's `config.plugins` list.
 * @returns the compaction group and its basic backend row, when present.
 */
function compactionRows(plugins) {
  if (!Array.isArray(plugins)) return {}
  const group = plugins.find(row => row?.id === 'compaction')
  if (!Array.isArray(group?.config)) return { group }
  return { group, basic: group.config.find(row => row?.id === 'compaction-basic') }
}

/**
 * Return a preset plugin list whose compaction backend carries `ratio`.
 *
 * Only the rows on the path to `compaction-basic` are copied; every other row,
 * including its deferred `!!js` expressions, is passed through by reference.
 *
 * @param plugins - the preset row's current plugin list.
 * @param ratio - wanted threshold ratio.
 * @returns the next list and whether anything changed.
 */
function withRatio(plugins, ratio) {
  const next = plugins.map(row => {
    if (row?.id !== 'compaction' || !Array.isArray(row.config)) return row
    const config = row.config.map(child => {
      if (child?.id !== 'compaction-basic') return child
      if (child.config?.thresholdRatio === ratio) return child
      return { ...child, config: { ...(child.config ?? {}), thresholdRatio: ratio } }
    })
    return { ...row, config }
  })
  return { plugins: next, changed: next.some((row, index) => row !== plugins[index]) }
}

/**
 * Preset rows this plugin manages, in declaration order.
 *
 * @param ctx - plugin context carrying `loader`.
 * @returns live Loader entries for the four built-in presets.
 */
function presetEntries(ctx) {
  const wanted = new Map(MODES.map(mode => [mode.preset, mode]))
  const found = []
  for (const entry of ctx.loader.entries()) {
    if (wanted.has(entry.options.id)) found.push(entry)
  }
  return found.sort((left, right) => MODES.findIndex(m => m.preset === left.options.id) - MODES.findIndex(m => m.preset === right.options.id))
}

/**
 * Read the ratios the live Loader currently carries, without touching anything.
 *
 * @param ctx - any context of the composed tree.
 * @returns one ratio per mode, or null when the row or value is absent.
 */
function scan(ctx) {
  const applied = {}
  for (const mode of MODES) applied[mode.key] = null
  try {
    for (const entry of presetEntries(ctx)) {
      const mode = MODES.find(candidate => candidate.preset === entry.options.id)
      const { basic } = compactionRows(entry.options.config?.plugins)
      applied[mode.key] = typeof basic?.config?.thresholdRatio === 'number' ? basic.config.thresholdRatio : null
    }
  } catch {
    // A tree that is being replaced reports what it can; the caller re-scans.
  }
  return applied
}

/**
 * Push the configured ratios into every preset row that differs.
 *
 * @param ctx - plugin context carrying `loader`.
 * @param values - complete per-mode ratios.
 * @returns per-mode outcome: `applied`, `unchanged`, or the failure text.
 */
async function applyRatios(ctx, values) {
  const report = {}
  for (const entry of presetEntries(ctx)) {
    const mode = MODES.find(candidate => candidate.preset === entry.options.id)
    const plugins = entry.options.config?.plugins
    if (!Array.isArray(plugins)) {
      report[mode.key] = 'missing-plugins'
      continue
    }
    const { plugins: next, changed } = withRatio(plugins, values[mode.key])
    if (!changed) {
      report[mode.key] = 'unchanged'
      continue
    }
    try {
      await entry.update({ config: { ...entry.options.config, plugins: next } })
      report[mode.key] = 'applied'
    } catch (error) {
      report[mode.key] = `failed: ${String(error?.message ?? error)}`
    }
  }
  return report
}

/**
 * Write one JSON response without caching.
 *
 * @param res - response to write.
 * @param status - HTTP status code.
 * @param payload - JSON-serializable body.
 */
function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/**
 * Apply the composition's trust fence before a route touches state.
 *
 * @param ctx - plugin context carrying `connection`.
 * @param req - incoming request.
 * @param res - response, written when the request is refused.
 * @returns true when the request was already answered.
 */
function rejected(ctx, req, res) {
  const rejection = ctx.connection.requestRejection(req)
  if (rejection === undefined) return false
  res.statusCode = rejection
  res.end()
  return true
}

/**
 * Collect a bounded request body as UTF-8 text.
 *
 * @param req - request to drain.
 * @returns body text, or null past the ceiling.
 */
async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

/**
 * Register the read and save routes, then keep the presets in sync.
 *
 * @param ctx - plugin context.
 * @param config - the row's configured ratios.
 */
export function apply(ctx, config) {
  const state = { values: normalize(config), last: null }
  const root = ctx.root
  let timer

  const sync = async () => {
    const applied = await applyRatios(ctx, state.values)
    state.last = { applied, live: scan(ctx), at: new Date().toISOString() }
    try {
      const file = statusPath()
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, JSON.stringify({ values: state.values, ...state.last }, null, 2), 'utf8')
    } catch {
      // A status file is diagnostics only; the ratio update already happened.
    }
  }

  const onReload = () => {
    clearTimeout(timer)
    timer = setTimeout(() => { void sync().catch(() => {}) }, RELOAD_DEBOUNCE_MS)
  }
  root.on('app-boot/config-reload', onReload)
  ctx.effect(() => () => {
    clearTimeout(timer)
    root.off('app-boot/config-reload', onReload)
  }, 'compaction-threshold: reload listener')

  void sync().catch(() => {})

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    handler: async (req, res) => {
      if (rejected(ctx, req, res)) return
      if (req.method === 'GET') {
        sendJson(res, 200, {
          values: state.values,
          live: scan(ctx),
          modes: MODES.map(mode => ({ key: mode.key, preset: mode.preset })),
          last: state.last,
        })
        return
      }
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'GET, POST')
        res.end()
        return
      }
      const text = await readBody(req)
      if (text === null) {
        sendJson(res, 413, { error: 'body too large' })
        return
      }
      let body
      try {
        body = JSON.parse(text)
      } catch {
        sendJson(res, 400, { error: 'invalid JSON' })
        return
      }
      const invalid = MODES
        .map(mode => mode.key)
        .filter(key => body?.[key] !== undefined
          && !(typeof body[key] === 'number' && Number.isFinite(body[key]) && body[key] > 0 && body[key] <= 1))
      if (invalid.length > 0) {
        sendJson(res, 400, { error: 'ratio must be a number in (0, 1]', fields: invalid })
        return
      }
      const next = normalize({ ...state.values, ...body })
      const editor = ctx.get('configEditor')
      const entry = ctx.fiber.entry
      if (editor === undefined || entry === undefined) {
        const report = await applyRatios(ctx, next)
        state.values = next
        sendJson(res, 200, {
          persisted: false,
          values: next,
          live: scan(ctx),
          report,
          note: 'configuration editor unavailable',
        })
        return
      }
      try {
        await editor.edit(entry, () => next)
      } catch (error) {
        sendJson(res, 409, { error: String(error?.message ?? error) })
        return
      }
      // The editor restarts this plugin with the saved config; wait for the
      // replacement instance to push the ratios into the presets before answering.
      await new Promise(resolve => setTimeout(resolve, 150))
      let live = scan(root)
      const deadline = Date.now() + 3000
      while (Date.now() < deadline && MODES.some(mode => live[mode.key] !== next[mode.key])) {
        await new Promise(resolve => setTimeout(resolve, 150))
        live = scan(root)
      }
      sendJson(res, 200, { persisted: true, values: next, live })
    },
  }), `compaction-threshold: ${ROUTE}`)
}
