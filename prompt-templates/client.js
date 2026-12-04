window.__ModuleLoader__.load({
  id: '@local/prompt-templates',
  factory(require) {
    const React = require('react')
    const { useEffect, useMemo, useRef, useState, useSyncExternalStore } = React
    const h = React.createElement

    const NS = 'prompt-templates'
    const PANEL_ID = 'prompt-templates'
    const API = '/prompts'

    /* --------------------------------------------------------------- copy */
    const zh = {
      panel: '提示词库',
      title: '提示词库',
      groups: '分组',
      newGroup: '新建分组',
      renameGroup: '重命名分组',
      deleteGroup: '删除分组',
      groupName: '分组名称',
      group: '分组',
      newTemplate: '新建模板',
      templateTitle: '标题',
      templateContent: '内容',
      edit: '编辑',
      save: '保存',
      cancel: '取消',
      delete: '删除',
      copy: '复制',
      fillPlaceholders: '填充占位符',
      fillPlaceholdersHint: '复制前填写模板中的 {{…}} 占位符；留空则按空值复制。',
      placeholder: '占位符',
      duplicate: '重复',
      emptyGroups: '还没有分组',
      emptyTemplates: '这个分组还没有模板',
      emptyAll: '还没有模板，点击「新建模板」开始。',
      confirmDeleteTemplate: '删除模板',
      confirmDeleteTemplateBody: '删除「{title}」后无法恢复。',
      confirmDeleteGroup: '删除分组',
      confirmDeleteGroupBody: '删除分组「{name}」及其下的所有模板？',
      confirm: '确认',
      search: '搜索模板',
      noContent: '（空内容）',
      stats: '{groups} 个分组 · {templates} 个模板',
      groupRequired: '分组名称不能为空。',
      titleRequired: '标题不能为空。',
      loadFailed: '加载失败。',
      retry: '重试',
      loading: '加载中…',
      dismiss: '关闭提示',
      errGroupMissing: '分组已不存在，请刷新后重试。',
      errTemplateMissing: '模板已不存在，请刷新后重试。',
      errLastGroup: '至少要保留一个分组。',
      errStale: '内容已在别处更新，请重试。',
      errState: '数据文件无法读取。',
      errSave: '写入数据文件失败。',
      errTooLarge: '内容太大，无法保存。',
      errGeneric: '操作失败，请重试。',
    }
    const en = {
      panel: 'Prompt library',
      title: 'Prompt library',
      groups: 'Groups',
      newGroup: 'New group',
      renameGroup: 'Rename group',
      deleteGroup: 'Delete group',
      groupName: 'Group name',
      group: 'Group',
      newTemplate: 'New template',
      templateTitle: 'Title',
      templateContent: 'Content',
      edit: 'Edit',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      copy: 'Copy',
      fillPlaceholders: 'Fill placeholders',
      fillPlaceholdersHint: 'Fill in the {{…}} placeholders before copying. Empty values copy as empty.',
      placeholder: 'Placeholder',
      duplicate: 'Duplicate',
      emptyGroups: 'No groups yet',
      emptyTemplates: 'No templates in this group',
      emptyAll: 'No templates yet. Click "New template" to start.',
      confirmDeleteTemplate: 'Delete template',
      confirmDeleteTemplateBody: 'Deleting "{title}" cannot be undone.',
      confirmDeleteGroup: 'Delete group',
      confirmDeleteGroupBody: 'Delete group "{name}" and all its templates?',
      confirm: 'Confirm',
      search: 'Search templates',
      noContent: '(empty)',
      stats: '{groups} groups · {templates} templates',
      groupRequired: 'Group name is required.',
      titleRequired: 'Title is required.',
      loadFailed: 'Failed to load.',
      retry: 'Retry',
      loading: 'Loading…',
      dismiss: 'Dismiss',
      errGroupMissing: 'That group no longer exists. Refresh and try again.',
      errTemplateMissing: 'That template no longer exists. Refresh and try again.',
      errLastGroup: 'Keep at least one group.',
      errStale: 'This changed elsewhere. Please try again.',
      errState: 'The data file could not be read.',
      errSave: 'The data file could not be written.',
      errTooLarge: 'The content is too large to save.',
      errGeneric: 'The action failed. Please try again.',
    }

    /** Action failures mapped to a sentence the page can show. */
    const ERROR_KEYS = {
      'group-not-found': 'errGroupMissing',
      'invalid-group': 'errGroupMissing',
      'template-not-found': 'errTemplateMissing',
      'invalid-title': 'titleRequired',
      'invalid-name': 'groupRequired',
      'invalid-id': 'errGeneric',
      'last-group': 'errLastGroup',
      'stale-revision': 'errStale',
      'state-unreadable': 'errState',
      'unsupported-version': 'errState',
      'save-failed': 'errSave',
      'body-too-large': 'errTooLarge',
    }
    function errorText(t, code) {
      const key = code === null || code === undefined ? null : ERROR_KEYS[code]
      return t(key ?? 'errGeneric')
    }
    /** Substitute one `{name}` placeholder without treating the value as a pattern. */
    function fill(template, name, value) {
      return template.replace(`{${name}}`, () => value)
    }

    /**
     * Fields for every `{{…}}` slot in first-appearance order. A named slot is
     * asked once and replaces every occurrence; a blank `{{}}` slot is
     * positional, so each occurrence gets its own field.
     */
    function placeholderFields(text) {
      const fields = []
      const seen = new Set()
      let blank = 0
      for (const match of text.matchAll(/\{\{([^{}]*)\}\}/g)) {
        const name = match[1].trim()
        if (name === '') {
          fields.push({ key: `blank:${blank}`, label: null, blank: blank + 1 })
          blank += 1
          continue
        }
        const key = `name:${name}`
        if (seen.has(key)) continue
        seen.add(key)
        fields.push({ key, label: name, blank: 0 })
      }
      return fields
    }

    /** Replace `{{name}}` and `{{}}` slots with their values; unfilled slots stay as written. */
    function fillPlaceholders(text, values) {
      let blank = 0
      return text.replace(/\{\{([^{}]*)\}\}/g, (whole, raw) => {
        const name = raw.trim()
        const key = name === '' ? `blank:${blank++}` : `name:${name}`
        if (!Object.hasOwn(values, key)) return whole
        return values[key]
      })
    }

    /* ---------------------------------------------------------------- icons */
    function icon(paths, size) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        paths.map((p, i) => h('path', { key: i, d: p })))
    }
    const ICON = {
      plus: ['M12 5.5v13', 'M5.5 12h13'],
      edit: ['M4.75 19.25l4.2-.9 9.6-9.6a1.6 1.6 0 0 0 0-2.26l-1.04-1.04a1.6 1.6 0 0 0-2.26 0l-9.6 9.6-.9 4.2Z', 'M13.25 6.75l4 4'],
      trash: ['M5.5 7.5h13', 'M9.5 7.5V5.75h5V7.5', 'M7.25 7.5l.7 11.2h8.1l.7-11.2'],
      copy: ['M9 9h11v11H9z', 'M5 5h11v11'],
      check: ['M5.25 12.5l4.5 4.5L18.75 7.5'],
      folder: ['M4 7.5h6l2 2h8v9H4z'],
      close: ['M6 6l12 12', 'M18 6L6 18'],
    }

    /* ------------------------------------------------------------- controller */
    function createController() {
      let snapshot = { status: 'loading', state: null, error: null, busy: false }
      const listeners = new Set()
      const emit = () => { for (const l of listeners) l() }
      const set = (patch) => { snapshot = { ...snapshot, ...patch }; emit() }

      async function call(path, init) {
        const res = await fetch(API + path, init)
        let body = null
        try { body = await res.json() } catch { body = null }
        if (!res.ok || body === null || typeof body.error === 'string') {
          const failure = new Error(typeof body?.error === 'string' ? body.error : 'http-error')
          failure.code = typeof body?.error === 'string' ? body.error : 'failed'
          if (body?.state !== undefined) failure.state = body.state
          throw failure
        }
        return body
      }

      async function load() {
        set({ status: snapshot.state === null ? 'loading' : 'ready', error: null })
        try {
          const body = await call('/state')
          set({ status: 'ready', state: body.state ?? null, error: null })
        } catch (e) {
          set({ status: 'error', error: e.code ?? 'failed' })
        }
      }

      let chain = Promise.resolve()
      /**
       * Queue one action behind the previous one. Returns `{ ok, code, itemId }`
       * so callers can keep a dialog open and report the failure.
       */
      function run(action, payload) {
        const task = chain.then(() => runNow(action, payload))
        chain = task.then(() => undefined, () => undefined)
        return task
      }
      async function runNow(action, payload) {
        if (snapshot.state === null) return { ok: false, code: 'not-ready', itemId: null }
        set({ busy: true, error: null })
        // A second reader may have written first: adopt its state and retry the
        // same action once instead of dropping the user's edit silently.
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const body = await call('/action', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action, payload: payload ?? {}, expectedRevision: snapshot.state.revision }),
            })
            set({ busy: false, state: body.state ?? snapshot.state, error: null })
            return { ok: true, code: null, itemId: typeof body.itemId === 'string' ? body.itemId : null }
          } catch (e) {
            if (e.code === 'stale-revision' && e.state !== undefined && attempt === 0) {
              set({ busy: true, state: e.state, error: null })
              continue
            }
            set({ busy: false, error: e.code ?? 'failed', state: e.state ?? snapshot.state })
            return { ok: false, code: e.code ?? 'failed', itemId: null }
          }
        }
        set({ busy: false, error: 'stale-revision' })
        return { ok: false, code: 'stale-revision', itemId: null }
      }

      return {
        subscribe(l) { listeners.add(l); if (listeners.size === 1 && !started) { started = true; void load() } return () => listeners.delete(l) },
        get() { return snapshot },
        load, run,
        clearError() { if (snapshot.error !== null) set({ error: null }) },
        dispose() { listeners.clear() },
      }
    }
    let started = false

    /* ------------------------------------------------------------------ page */
    function Page(props) {
      const t = typeof props.t === 'function' ? props.t : (k) => k
      const controller = props.controller
      const snapshot = useSyncExternalStore(controller.subscribe, controller.get)
      const state = snapshot.state
      const groups = state?.groups ?? []
      const templates = state?.templates ?? []
      const busy = snapshot.busy === true

      const [selectedGroupId, setSelectedGroupId] = useState(null)
      const [search, setSearch] = useState('')
      const [modal, setModal] = useState(null) // { type, ... }
      const [modalError, setModalError] = useState(null)
      const [copiedId, setCopiedId] = useState(null)
      const copiedTimer = useRef(null)

      useEffect(() => {
        if (selectedGroupId === null && groups.length > 0) setSelectedGroupId(groups[0].id)
      }, [groups, selectedGroupId])

      // Escape is the only keyboard shortcut that dismisses a dialog; a click on
      // the backdrop is deliberately inert so typed values cannot be lost.
      useEffect(() => {
        if (modal === null) return undefined
        const onKeyDown = (event) => { if (event.key === 'Escape') { setModal(null); setModalError(null) } }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
      }, [modal])

      const visibleTemplates = useMemo(() => {
        let list = templates
        if (selectedGroupId !== null) list = list.filter((tpl) => tpl.groupId === selectedGroupId)
        if (search.trim() !== '') {
          const q = search.trim().toLowerCase()
          list = list.filter((tpl) => tpl.title.toLowerCase().includes(q) || tpl.content.toLowerCase().includes(q))
        }
        return [...list].sort((a, b) => a.order - b.order)
      }, [templates, selectedGroupId, search])

      function closeModal() {
        setModal(null)
        setModalError(null)
      }
      function openNewGroup() {
        setModalError(null)
        setModal({ type: 'group', mode: 'add', name: '' })
      }
      function openRenameGroup(g) {
        setModalError(null)
        setModal({ type: 'group', mode: 'rename', id: g.id, name: g.name })
      }
      function openDeleteGroup(g) {
        setModalError(null)
        setModal({ type: 'confirm', title: t('confirmDeleteGroup'), body: fill(t('confirmDeleteGroupBody'), 'name', g.name), run: async () => {
          const result = await controller.run('group/remove', { id: g.id })
          if (!result.ok) { setModalError(errorText(t, result.code)); return }
          if (selectedGroupId === g.id) {
            setSelectedGroupId(groups.filter((x) => x.id !== g.id)[0]?.id ?? null)
          }
          closeModal()
        } })
      }
      function openNewTemplate() {
        const groupId = selectedGroupId ?? groups[0]?.id ?? null
        if (groupId === null) { openNewGroup(); return }
        setModalError(null)
        setModal({ type: 'template', mode: 'add', groupId, title: '', content: '' })
      }
      function openEditTemplate(tpl) {
        setModalError(null)
        setModal({ type: 'template', mode: 'edit', id: tpl.id, groupId: tpl.groupId, title: tpl.title, content: tpl.content })
      }
      function openDeleteTemplate(tpl) {
        setModalError(null)
        setModal({ type: 'confirm', title: t('confirmDeleteTemplate'), body: fill(t('confirmDeleteTemplateBody'), 'title', tpl.title), run: async () => {
          const result = await controller.run('template/remove', { id: tpl.id })
          if (!result.ok) { setModalError(errorText(t, result.code)); return }
          closeModal()
        } })
      }

      async function saveGroup() {
        const name = modal.name.trim()
        if (name === '') { setModalError(t('groupRequired')); return }
        const result = modal.mode === 'add'
          ? await controller.run('group/add', { name })
          : await controller.run('group/rename', { id: modal.id, name })
        if (!result.ok) { setModalError(errorText(t, result.code)); return }
        if (result.itemId !== null) setSelectedGroupId(result.itemId)
        closeModal()
      }
      async function saveTemplate() {
        const title = modal.title.trim()
        if (title === '') { setModalError(t('titleRequired')); return }
        const result = modal.mode === 'add'
          ? await controller.run('template/add', { groupId: modal.groupId, title, content: modal.content })
          : await controller.run('template/update', { id: modal.id, title, content: modal.content, groupId: modal.groupId })
        if (!result.ok) { setModalError(errorText(t, result.code)); return }
        closeModal()
      }

      async function writeClipboard(text, id) {
        try {
          await navigator.clipboard.writeText(text)
        } catch {
          // fallback
          const ta = document.createElement('textarea')
          ta.value = text
          document.body.appendChild(ta)
          ta.select()
          try { document.execCommand('copy') } catch {}
          document.body.removeChild(ta)
        }
        setCopiedId(id)
        if (copiedTimer.current) clearTimeout(copiedTimer.current)
        copiedTimer.current = setTimeout(() => setCopiedId(null), 1500)
      }

      /** Copy directly, or ask for `{{placeholder}}` values first. */
      function copyContent(tpl) {
        const fields = placeholderFields(tpl.content)
        if (fields.length === 0) { void writeClipboard(tpl.content, tpl.id); return }
        setModalError(null)
        // Every field starts as an empty value, so a field left untouched copies
        // as empty rather than keeping its braces.
        setModal({
          type: 'fill',
          id: tpl.id,
          content: tpl.content,
          fields,
          values: Object.fromEntries(fields.map((field) => [field.key, ''])),
        })
      }

      async function copyFilled() {
        const text = fillPlaceholders(modal.content, modal.values)
        await writeClipboard(text, modal.id)
        closeModal()
      }

      async function duplicate(tpl) {
        // The controller surfaces a failure through `snapshot.error`.
        await controller.run('template/duplicate', { id: tpl.id })
      }

      if (snapshot.status === 'loading') {
        return h('div', { className: 'dsh-pt-loading' }, t('loading'))
      }
      if (snapshot.status === 'error') {
        return h('div', { className: 'dsh-pt-error' },
          h('p', null, t('loadFailed')),
          h('button', { className: 'dsh-pt-btn', onClick: () => controller.load() }, t('retry')))
      }

      const banner = snapshot.error !== null && modal === null
        ? h('div', { className: 'dsh-pt-banner', role: 'alert' },
            h('span', null, errorText(t, snapshot.error)),
            h('button', { className: 'dsh-pt-iconBtn', title: t('dismiss'), onClick: () => controller.clearError() }, icon(ICON.close, 14)))
        : null

      return h('div', { className: 'dsh-pt-root' },
        h('div', { className: 'dsh-pt-scroll' },
          banner,
          h('header', { className: 'dsh-pt-head' },
            h('div', null,
              h('h1', { className: 'dsh-pt-title' }, t('title')),
              h('p', { className: 'dsh-pt-sub' }, fill(fill(t('stats'), 'groups', String(groups.length)), 'templates', String(templates.length)))
            ),
            h('div', { className: 'dsh-pt-headActions' },
              h('div', { className: 'dsh-pt-search' },
                h('input', { className: 'dsh-pt-searchInput', placeholder: t('search'), value: search, onChange: (e) => setSearch(e.target.value) })
              ),
              h('button', { className: 'dsh-pt-btn dsh-pt-btnPrimary', onClick: openNewTemplate }, icon(ICON.plus, 14), ' ', t('newTemplate'))
            )
          ),
          h('div', { className: 'dsh-pt-body' },
            // left column: groups
            h('aside', { className: 'dsh-pt-sidebar' },
              h('div', { className: 'dsh-pt-sidebarHead' },
                h('span', { className: 'dsh-pt-sidebarTitle' }, t('groups')),
                h('button', { className: 'dsh-pt-iconBtn', title: t('newGroup'), onClick: openNewGroup }, icon(ICON.plus, 14))
              ),
              h('ul', { className: 'dsh-pt-groupList' },
                groups.length === 0
                  ? h('li', { className: 'dsh-pt-empty' }, h('strong', null, t('emptyGroups')))
                  : groups.map((g) =>
                      h('li', { key: g.id, className: selectedGroupId === g.id ? 'dsh-pt-group is-active' : 'dsh-pt-group' },
                        h('button', { className: 'dsh-pt-groupBtn', onClick: () => setSelectedGroupId(g.id) },
                          h('span', { className: 'dsh-pt-groupGlyph' }, icon(ICON.folder, 14)),
                          h('span', { className: 'dsh-pt-groupName' }, g.name),
                          h('span', { className: 'dsh-pt-groupCount' }, templates.filter((tpl) => tpl.groupId === g.id).length)
                        ),
                        h('div', { className: 'dsh-pt-groupActions' },
                          h('button', { className: 'dsh-pt-miniBtn', title: t('renameGroup'), onClick: (e) => { e.stopPropagation(); openRenameGroup(g) } }, icon(ICON.edit, 12)),
                          groups.length > 1 ? h('button', { className: 'dsh-pt-miniBtn isDanger', title: t('deleteGroup'), onClick: (e) => { e.stopPropagation(); openDeleteGroup(g) } }, icon(ICON.trash, 12)) : null
                        )
                      )
                    )
              )
            ),
            // right column: templates
            h('section', { className: 'dsh-pt-main' },
              h('div', { className: 'dsh-pt-templateList' },
                visibleTemplates.length === 0
                  ? h('div', { className: 'dsh-pt-empty' }, h('strong', null, templates.length === 0 ? t('emptyAll') : t('emptyTemplates')))
                  : visibleTemplates.map((tpl) =>
                      h('article', { key: tpl.id, className: 'dsh-pt-card' },
                        h('div', { className: 'dsh-pt-cardHead' },
                          h('h3', { className: 'dsh-pt-cardTitle' }, tpl.title),
                          h('div', { className: 'dsh-pt-cardActions' },
                            h('button', { className: 'dsh-pt-iconBtn', title: t('copy'), onClick: () => copyContent(tpl) },
                              copiedId === tpl.id ? icon(ICON.check, 14) : icon(ICON.copy, 14)
                            ),
                            h('button', { className: 'dsh-pt-iconBtn', title: t('duplicate'), onClick: () => duplicate(tpl) }, icon(ICON.copy, 14)),
                            h('button', { className: 'dsh-pt-iconBtn', title: t('edit'), onClick: () => openEditTemplate(tpl) }, icon(ICON.edit, 14)),
                            h('button', { className: 'dsh-pt-iconBtn isDanger', title: t('delete'), onClick: () => openDeleteTemplate(tpl) }, icon(ICON.trash, 14))
                          )
                        ),
                        h('pre', { className: 'dsh-pt-cardContent' }, tpl.content === '' ? t('noContent') : tpl.content)
                      )
                    )
              )
            )
          )
        ),
        // modal — an outside click intentionally does nothing: a dialog closes
        // only through its own buttons or Escape.
        modal !== null ? h('div', { className: 'dsh-pt-modalBackdrop' },
          h('div', { className: modal.type === 'template' ? 'dsh-pt-modal' : 'dsh-pt-modal isCompact', role: 'dialog', 'aria-modal': 'true' },
            modal.type === 'confirm'
              ? h(React.Fragment, null,
                  h('h3', { className: 'dsh-pt-modalTitle' }, modal.title),
                  h('p', { className: 'dsh-pt-modalBody' }, modal.body),
                  modalError !== null ? h('p', { className: 'dsh-pt-modalError', role: 'alert' }, modalError) : null,
                  h('div', { className: 'dsh-pt-modalActions' },
                    h('button', { className: 'dsh-pt-btn', onClick: closeModal }, t('cancel')),
                    h('button', { className: 'dsh-pt-btn dsh-pt-btnDangerSolid', disabled: busy, onClick: () => modal.run() }, t('confirm'))
                  )
                )
              : modal.type === 'group'
              ? h(React.Fragment, null,
                  h('h3', { className: 'dsh-pt-modalTitle' }, modal.mode === 'add' ? t('newGroup') : t('renameGroup')),
                  h('input', {
                    className: 'dsh-pt-input', autoFocus: true, value: modal.name, placeholder: t('groupName'),
                    onChange: (e) => { setModal({ ...modal, name: e.target.value }); setModalError(null) },
                    onKeyDown: (e) => { if (e.key === 'Enter' && !busy) saveGroup() },
                  }),
                  modalError !== null ? h('p', { className: 'dsh-pt-modalError', role: 'alert' }, modalError) : null,
                  h('div', { className: 'dsh-pt-modalActions' },
                    h('button', { className: 'dsh-pt-btn', onClick: closeModal }, t('cancel')),
                    h('button', { className: 'dsh-pt-btn dsh-pt-btnPrimary', disabled: busy, onClick: saveGroup }, t('save'))
                  )
                )
              : modal.type === 'fill'
              ? h(React.Fragment, null,
                  h('h3', { className: 'dsh-pt-modalTitle' }, t('fillPlaceholders')),
                  h('p', { className: 'dsh-pt-modalBody' }, t('fillPlaceholdersHint')),
                  h('div', { className: 'dsh-pt-fields' },
                    modal.fields.map((field, index) => {
                      const label = field.label ?? `${t('placeholder')} ${field.blank}`
                      return h('div', { key: field.key, className: 'dsh-pt-field' },
                        h('label', { className: 'dsh-pt-label' }, label),
                        h('input', {
                          className: 'dsh-pt-input',
                          autoFocus: index === 0,
                          value: modal.values[field.key] ?? '',
                          placeholder: field.label === null ? '{{}}' : `{{${field.label}}}`,
                          'aria-label': label,
                          onChange: (e) => setModal({ ...modal, values: { ...modal.values, [field.key]: e.target.value } }),
                          onKeyDown: (e) => { if (e.key === 'Enter') copyFilled() },
                        })
                      )
                    })
                  ),
                  h('div', { className: 'dsh-pt-modalActions' },
                    h('button', { className: 'dsh-pt-btn', onClick: closeModal }, t('cancel')),
                    h('button', { className: 'dsh-pt-btn dsh-pt-btnPrimary', onClick: copyFilled }, t('copy'))
                  )
                )
              : h(React.Fragment, null,
                  h('h3', { className: 'dsh-pt-modalTitle' }, modal.mode === 'add' ? t('newTemplate') : t('edit')),
                  h('label', { className: 'dsh-pt-label' }, t('templateTitle')),
                  h('input', { className: 'dsh-pt-input', autoFocus: true, value: modal.title, onChange: (e) => { setModal({ ...modal, title: e.target.value }); setModalError(null) } }),
                  h('label', { className: 'dsh-pt-label' }, t('group')),
                  h('select', { className: 'dsh-pt-input', value: modal.groupId ?? '', onChange: (e) => setModal({ ...modal, groupId: e.target.value }) },
                    groups.map((g) => h('option', { key: g.id, value: g.id }, g.name))
                  ),
                  h('label', { className: 'dsh-pt-label' }, t('templateContent')),
                  h('textarea', { className: 'dsh-pt-textarea', value: modal.content, onChange: (e) => setModal({ ...modal, content: e.target.value }) }),
                  modalError !== null ? h('p', { className: 'dsh-pt-modalError', role: 'alert' }, modalError) : null,
                  h('div', { className: 'dsh-pt-modalActions' },
                    h('button', { className: 'dsh-pt-btn', onClick: closeModal }, t('cancel')),
                    h('button', { className: 'dsh-pt-btn dsh-pt-btnPrimary', disabled: busy, onClick: saveTemplate }, t('save'))
                  )
                )
          )
        ) : null,
        // styles
        h('style', { 'data-plugin': NS }, CSS)
      )
    }

    const CSS = `
.dsh-pt-root{box-sizing:border-box;height:100%;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.dsh-pt-scroll{flex:1;min-height:0;overflow:auto;padding:24px clamp(16px,2.5vw,28px) 40px;display:flex;flex-direction:column;gap:14px}
html[data-platform='darwin'] .dsh-pt-scroll{padding-top:calc(24px + var(--dsh-frame-top-clearance,0px))}
.dsh-pt-head{display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px;width:100%;margin-inline:auto;position:sticky;top:0;z-index:6;padding-top:2px;padding-bottom:6px;background:var(--dsw-alias-bg-base)}
.dsh-pt-title{margin:0;font-size:22px;line-height:28px;font-weight:500;letter-spacing:-0.01em}
.dsh-pt-sub{margin:4px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dsh-pt-headActions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.dsh-pt-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-interactive-bg-hover-danger,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-state-error-primary);font-size:12.5px;line-height:18px}
.dsh-pt-search{display:flex;align-items:center;gap:6px;box-sizing:border-box;height:30px;max-width:260px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary)}
.dsh-pt-search:focus-within{border-color:var(--dsw-alias-border-l2);box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.dsh-pt-searchInput{flex:1;min-width:60px;height:26px;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:none}
.dsh-pt-searchInput::placeholder{color:var(--dsw-alias-label-tertiary)}
.dsh-pt-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;height:30px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;white-space:nowrap;cursor:pointer}
.dsh-pt-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-pt-btn:disabled{opacity:.55;cursor:default}
.dsh-pt-btn:focus-visible,.dsh-pt-iconBtn:focus-visible,.dsh-pt-groupBtn:focus-visible,.dsh-pt-input:focus-visible,.dsh-pt-textarea:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dsh-pt-btnPrimary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:var(--dsw-alias-label-primary-inverted);font-weight:500}
.dsh-pt-btnPrimary:hover{filter:brightness(1.05)}
.dsh-pt-btnDanger{border-color:transparent;background:transparent;color:var(--dsw-alias-state-error-primary)}
.dsh-pt-btnDanger:hover{background:var(--dsw-alias-interactive-bg-hover-danger)}
.dsh-pt-btnDangerSolid{border-color:transparent;background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-inverted);font-weight:500}
.dsh-pt-btnDangerSolid:disabled{opacity:.55}
.dsh-pt-iconBtn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.dsh-pt-iconBtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-pt-iconBtn.isDanger:hover{background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary)}
.dsh-pt-body{width:100%;margin-inline:auto;display:grid;grid-template-columns:260px minmax(0,1fr);gap:16px;align-items:start}
.dsh-pt-sidebar{display:flex;flex-direction:column;gap:8px;min-width:0}
.dsh-pt-sidebarHead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px 4px}
.dsh-pt-sidebarTitle{font-size:12px;line-height:16px;font-weight:500;color:var(--dsw-alias-label-secondary);letter-spacing:.02em}
.dsh-pt-groupList{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:2px}
.dsh-pt-group{display:flex;align-items:center;gap:4px;padding:4px 6px;border:1px solid transparent;border-radius:8px}
.dsh-pt-group:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-pt-group.is-active{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l1)}
.dsh-pt-groupBtn{display:flex;align-items:center;gap:8px;flex:1;min-width:0;background:none;border:none;cursor:pointer;color:inherit;font:inherit;padding:2px;text-align:left}
.dsh-pt-groupGlyph{display:inline-flex;color:var(--dsw-alias-label-tertiary)}
.dsh-pt-groupName{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}
.dsh-pt-groupCount{font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.dsh-pt-groupActions{display:flex;gap:2px;opacity:0;transition:opacity .12s}
.dsh-pt-group:hover .dsh-pt-groupActions,.dsh-pt-group.is-active .dsh-pt-groupActions{opacity:1}
.dsh-pt-miniBtn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}
.dsh-pt-miniBtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-pt-miniBtn.isDanger:hover{color:var(--dsw-alias-state-error-primary)}
.dsh-pt-main{display:flex;flex-direction:column;gap:12px;min-width:0}
.dsh-pt-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-pt-templateList{display:flex;flex-direction:column;gap:8px}
.dsh-pt-card{position:relative;box-sizing:border-box;display:flex;flex-direction:column;gap:0;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.dsh-pt-card:hover{border-color:var(--dsw-alias-border-l2)}
.dsh-pt-cardHead{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.dsh-pt-cardTitle{margin:0;font-size:13px;line-height:19px;font-weight:500;color:var(--dsw-alias-label-primary)}
.dsh-pt-cardActions{display:flex;align-items:center;gap:2px;opacity:0;transition:opacity .12s}
.dsh-pt-card:hover .dsh-pt-cardActions,.dsh-pt-card:focus-within .dsh-pt-cardActions{opacity:1}
.dsh-pt-cardContent{margin:8px 0 0;white-space:pre-wrap;word-break:break-word;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-secondary);max-height:140px;overflow:auto;padding:8px 10px;border-radius:7px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}
.dsh-pt-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:32px 16px;color:var(--dsw-alias-label-tertiary);font-size:12.5px;text-align:center}
.dsh-pt-empty strong{font-weight:500;color:var(--dsw-alias-label-secondary)}
.dsh-pt-loading,.dsh-pt-error{padding:24px;text-align:center;color:var(--dsw-alias-label-secondary)}
.dsh-pt-modalBackdrop{position:fixed;inset:0;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.45));display:flex;align-items:center;justify-content:center;z-index:1000}
.dsh-pt-modal{background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:20px;width:min(820px,96vw);max-height:90vh;overflow:auto;display:flex;flex-direction:column;gap:12px;box-shadow:0 18px 40px rgb(0 0 0 / 24%)}
.dsh-pt-modal.isCompact{width:min(460px,96vw)}
.dsh-pt-modalTitle{margin:0;font-size:16px;font-weight:500}
.dsh-pt-modalBody{margin:0;font-size:12.5px;color:var(--dsw-alias-label-secondary)}
.dsh-pt-modalError{margin:0;font-size:12px;line-height:17px;color:var(--dsw-alias-state-error-primary)}
.dsh-pt-modalActions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
.dsh-pt-input{box-sizing:border-box;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:none;height:30px}
.dsh-pt-input::placeholder{color:var(--dsw-alias-label-tertiary)}
.dsh-pt-textarea{box-sizing:border-box;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:18px;outline:none;min-height:260px;resize:vertical}
.dsh-pt-label{font-size:11.5px;color:var(--dsw-alias-label-tertiary);margin-bottom:2px}
.dsh-pt-fields{display:flex;flex-direction:column;gap:10px}
.dsh-pt-field{display:flex;flex-direction:column;gap:2px;min-width:0}
`

    /* ------------------------------------------------------------- apply */
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'prompt-templates: dictionaries')
        const t = ctx.locale.bind(NS)
        const controller = createController()
        ctx.effect(() => () => controller.dispose?.(), 'prompt-templates: controller')

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            { name: 'main', key: PANEL_ID, locale: NS, inject: () => ({ controller }) },
            Page,
          ),
        )

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: 40, label: () => t('panel'), locale: NS },
            function PanelIcon() {
              return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
                h('path', { d: 'M5 6.5h14' }), h('path', { d: 'M5 11h10' }), h('path', { d: 'M5 15.5h12' }))
            },
          ),
        )
      },
    }
  },
})
