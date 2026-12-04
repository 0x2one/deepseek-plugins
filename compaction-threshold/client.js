/**
 * Browser half of compaction-threshold.
 *
 * Adds the configuration section to this bundle's page in Plugins. The four
 * built-in modes each get one percentage input; saving posts the ratios to the
 * Host half, which writes this plugin's own row config and pushes the values
 * into the live preset rows.
 */
window.__ModuleLoader__.load({
  id: '@local/compaction-threshold',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale namespace owned by this plugin. */
    const NS = 'compactionThreshold'
    /** Package name this section configures; the page renders every detail section with its subject. */
    const PACKAGE = '@local/compaction-threshold'
    /** Host route shared with the Host half. */
    const ROUTE = '/compaction-thresholds'

    const zh = {
      title: '自动压缩阈值',
      hint: '会话在请求总量达到上下文窗口的该比例时触发自动压缩。改动立即写入四个内置模式，下一个新会话生效。',
      standard: '标准',
      cordis: '创造',
      ptc: 'PTC',
      minimal: '极简',
      percent: '触发比例（%）',
      save: '保存',
      saving: '保存中…',
      saved: '已保存',
      loadFailed: '读取配置失败',
      saveFailed: '保存失败',
      invalid: '请输入 1 到 100 之间的数字',
      applied: '已写入',
      unchanged: '无变化',
      failed: '写入失败',
      missingPlugins: '该模式未挂载压缩插件',
      unavailable: '配置编辑器不可用，仅本次运行有效',
      newSession: '已写入模式，新开会话生效',
    }
    const en = {
      title: 'Auto-compaction threshold',
      hint: 'A session compacts automatically once its request reaches this share of the context window. Saves into all four built-in modes; new sessions use it.',
      standard: 'Standard',
      cordis: 'Creator',
      ptc: 'PTC',
      minimal: 'Minimal',
      percent: 'Trigger ratio (%)',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      loadFailed: 'Could not read the configuration',
      saveFailed: 'Could not save',
      invalid: 'Enter a number between 1 and 100',
      applied: 'Applied',
      unchanged: 'Unchanged',
      failed: 'Failed',
      missingPlugins: 'This mode mounts no compaction backend',
      unavailable: 'Configuration editor unavailable; changed for this run only',
      newSession: 'Applied to the modes; new sessions use it',
    }

    const MODES = ['standard', 'cordis', 'ptc', 'minimal']

    /** One label/value row. */
    function Row(props) {
      const { t, mode, value, onChange, disabled, outcome } = props
      const id = `compaction-threshold-${mode}`
      return h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', padding: '6px 0' } },
        h('label', { htmlFor: id, style: { flex: '0 0 96px', color: 'var(--dsw-alias-label-primary)', fontSize: '13px' } }, t(mode)),
        h('input', {
          id,
          type: 'number',
          min: 1,
          max: 100,
          step: 1,
          value,
          disabled,
          inputMode: 'numeric',
          'aria-label': `${t(mode)} — ${t('percent')}`,
          onChange: event => onChange(event.target.value),
          style: {
            width: '88px',
            padding: '6px 8px',
            fontSize: '13px',
            color: 'var(--dsw-alias-label-primary)',
            background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid var(--dsw-alias-border-l1)',
            borderRadius: '6px',
          },
        }),
        h('span', { style: { color: 'var(--dsw-alias-label-secondary)', fontSize: '12px' } }, '%'),
        outcome === undefined
          ? null
          : h('span', {
            style: {
              fontSize: '12px',
              color: outcome === 'applied' || outcome === 'unchanged'
                ? 'var(--dsw-alias-state-success-primary)'
                : 'var(--dsw-alias-state-error-primary)',
            },
          }, outcome === 'applied'
            ? t('applied')
            : outcome === 'unchanged'
              ? t('unchanged')
              : outcome === 'missing-plugins'
                ? t('missingPlugins')
                : t('failed')),
      )
    }

    /** The configuration block on this bundle's page, between its description and its rows. */
    function Section(props) {
      const { t, view } = props
      const [values, setValues] = React.useState(null)
      const [draft, setDraft] = React.useState(null)
      const [status, setStatus] = React.useState('')
      const [error, setError] = React.useState('')
      const [applied, setApplied] = React.useState(null)
      const [busy, setBusy] = React.useState(false)

      React.useEffect(() => {
        let live = true
        fetch(ROUTE, { credentials: 'same-origin', headers: { accept: 'application/json' } })
          .then(response => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
          .then(body => {
            if (!live) return
            setValues(body.values ?? null)
            setDraft(Object.fromEntries(MODES.map(mode => [mode, Math.round((body.values?.[mode] ?? 0.5) * 100)])))
          })
          .catch(() => { if (live) setError(t('loadFailed')) })
        return () => { live = false }
      }, [t])

      // The page asks each configuration entry for a one-liner first; this block
      // only exists as the form on the page itself.
      if (view === 'summary') return null

      const dirty = values !== null && draft !== null
        && MODES.some(mode => Math.round((values[mode] ?? 0.5) * 100) !== draft[mode])

      const save = async () => {
        if (draft === null) return
        const bad = MODES.some(mode => !Number.isInteger(draft[mode]) || draft[mode] < 1 || draft[mode] > 100)
        if (bad) {
          setError(t('invalid'))
          return
        }
        setBusy(true)
        setError('')
        try {
          const response = await fetch(ROUTE, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', 'accept': 'application/json' },
            body: JSON.stringify(Object.fromEntries(MODES.map(mode => [mode, draft[mode] / 100]))),
          })
          const body = await response.json().catch(() => ({}))
          if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`)
          const requested = Object.fromEntries(MODES.map(mode => [mode, draft[mode] / 100]))
          const live = body.live ?? null
          setValues(body.values ?? values)
          setApplied(live === null
            ? null
            : Object.fromEntries(MODES.map(mode => [mode,
              body.report?.[mode] === 'missing-plugins'
                ? 'missing-plugins'
                : live[mode] === requested[mode] ? 'applied' : 'failed'])))
          setStatus(body.persisted === false ? t('unavailable') : t('newSession'))
        } catch {
          setError(t('saveFailed'))
        } finally {
          setBusy(false)
        }
      }

      const heading = h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '8px' } },
        h('h3', { style: { margin: '0', fontSize: '14px', color: 'var(--dsw-alias-label-primary)' } }, t('title')),
        h('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, 'compaction-basic.thresholdRatio'))

      if (draft === null) {
        return h('section', { style: { marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--dsw-alias-border-l1)' } },
          heading,
          h('p', { style: { margin: '8px 0 0', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } },
            error === '' ? t('hint') : error))
      }

      return h('section', { style: { marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--dsw-alias-border-l1)' } },
        heading,
        h('p', { style: { margin: '8px 0 12px', fontSize: '12px', lineHeight: '1.5', color: 'var(--dsw-alias-label-secondary)' } }, t('hint')),
        h('div', { role: 'group', 'aria-label': t('title') },
          ...MODES.map(mode => h(Row, {
            key: mode,
            t,
            mode,
            value: draft[mode],
            disabled: busy,
            outcome: applied?.[mode] ?? undefined,
            onChange: text => {
              setStatus('')
              setApplied(null)
              setDraft(current => ({ ...current, [mode]: Number(text) }))
            },
          }))),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', marginTop: '12px' } },
          h('button', {
            type: 'button',
            disabled: busy || !dirty,
            onClick: save,
            style: {
              padding: '6px 14px',
              fontSize: '13px',
              borderRadius: '6px',
              border: '1px solid var(--dsw-alias-border-l1)',
              background: busy || !dirty ? 'var(--dsw-alias-bg-layer-2)' : 'var(--dsw-alias-button-primary-fill)',
              color: busy || !dirty ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-label-primary-foreground)',
              cursor: busy || !dirty ? 'default' : 'pointer',
            },
          }, busy ? t('saving') : t('save')),
          h('span', { role: 'status', style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, status),
          h('span', { role: 'alert', style: { fontSize: '12px', color: 'var(--dsw-alias-state-error-primary)' } }, error)))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'compaction-threshold: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: PACKAGE,
          order: 10,
          locale: NS,
        }, Section)), 'compaction-threshold: bundle configuration')
      },
    }
  },
})
