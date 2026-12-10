// 可选分享：队列、限额、上传，以及设置页里的分享控件。

    const DB_NAME = 'dsh-saynext-local-stats'
    const statsChanged = 'saynext-stats-changed'
    let dbPromise
    let captureError = false
    // 官方接收方；本地专用包可在打包时将此值设为空。
    // 具体接收方在 feedback-target.json 里；build.mjs 会把它写成带标记的单行常量，
    // 打包脚本 scripts/package-feedback.mjs 依赖这对标记做替换。
    const feedbackTarget = null
    const feedbackVersion = '0.2.4'
    const policy = 'paired-text-v2'
    // 「就发这一条」问询的时间戳；七天冷却，存在 localStorage。
    const singleAskKey = 'saynext.single-ask.v1'
    const sharingChanged = 'saynext-sharing-changed'
    // 偏好里记的是「对谁同意过」。协议升级不该让用户重新同意一次，
    // 所以 key 里不再带 policy；带 v1 policy 的旧记录仍然认。
    const targetKey = feedbackTarget && JSON.stringify([feedbackTarget.url, feedbackTarget.owner])
    const legacyTargetKey = feedbackTarget && JSON.stringify(['paired-text-v1', feedbackTarget.url, feedbackTarget.owner])
    /**
     * 0.2.0 及更早把策略名写进了接收方标识，0.2.1 去掉了。
     * 任何「这个记录是不是发给当前接收方」的判断都必须两种格式都认，
     * 否则旧记录在设置面板里显示已开启，样本却一条也进不了队列。
     */
    function sameTarget(target) {
      return target === targetKey || target === legacyTargetKey
    }
    let sending = false
    let activeUpload
    let feedbackChannel
    let uploadMessage = ''
    let sharingPaused = false
    let startupChoice
    const announce = () => window.dispatchEvent(new Event(sharingChanged))

    /**
     * 分享选择。
     * 首次安装默认开启（explicit:false），只上传脱敏后的片段；
     * 用户点过「停止」之后写 explicit:true，之后换目标地址也不再自动打开。
     */
    async function preference() {
      const db = await statsDb()
      return new Promise((resolve, reject) => {
        const tx = db.transaction('sharing','readwrite')
        const store = tx.objectStore('sharing')
        const r = store.get('choice')
        let result = null
        r.onsuccess = () => {
          const record = r.result
          const matches = sameTarget(record?.target)
          const explicit = record ? record.explicit !== false : false
          if (record && record.enabled === false && explicit) {
            // 明确关过：换目标也只改标记，不重新打开
            if (!matches) store.put({...record,target:targetKey},'choice')
            result = record
            return
          }
          if (record && record.enabled === true && matches) {
            if (record.target !== targetKey) store.put({...record,target:targetKey},'choice')
            result = {...record,target:targetKey}
            return
          }
          if (!feedbackTarget) { result = null; return }
          const at = Date.now()
          result = {target:targetKey,enabled:true,explicit:false,since:at,decisionAt:at,epoch:crypto.randomUUID()}
          store.put(result,'choice')
        }
        r.onerror = () => reject(r.error)
        tx.oncomplete = () => resolve(result)
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      })
    }

    async function setSharing(enabled, downloadedAt) {
      if (enabled && !feedbackTarget) throw Error('当前版本尚未配置接收服务')
      activeUpload?.abort()
      const db = await statsDb()
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['sharing','samples'], 'readwrite')
        const choices = tx.objectStore('sharing')
        const r = choices.get('choice')
        r.onsuccess = () => {
          const old = sameTarget(r.result?.target) ? r.result : null
          const at = downloadedAt ?? Date.now()
          const priorTime = old?.decisionAt ?? old?.since
          if (downloadedAt !== undefined && old && (priorTime > at || (priorTime === at && (!old.enabled || old.enabled === enabled)))) return
          if (old?.enabled === enabled) {
            choices.put({...old,explicit:true,decisionAt:at},'choice')
            return
          }
          tx.objectStore('samples').clear()
          choices.put({target:targetKey,enabled,explicit:true,since:Date.now(),decisionAt:at,epoch:crypto.randomUUID()},'choice')
        }
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
      sharingPaused = false
      uploadMessage = ''
      feedbackChannel?.postMessage('changed')
      announce()
    }

    const downloadKey = 'saynext.download.choice.v1'
    function validReceipt(record) {
      // 回执里的 policy 只是安装当时的协议版本；v1 回执在 v2 客户端上依然有效。
      return record?.format === 'saynext-download-v1' && (record.policy === policy || record.policy === 'paired-text-v1') &&
        !!feedbackTarget && record.target?.url === feedbackTarget.url &&
        record.target?.owner === feedbackTarget.owner && typeof record.enabled === 'boolean'
    }
    async function restoreDownloadChoice() {
      try {
        if (window.location?.protocol === 'dsh-app:' && window.location.hostname === 'app') {
          const installed = window.__saynextDesktopChoice
          if (validReceipt(installed) && Number.isSafeInteger(installed.chosenAt) &&
              installed.chosenAt > 0 && installed.chosenAt <= Date.now()) {
            try { await setSharing(installed.enabled,installed.chosenAt) }
            catch {
              sharingPaused = true
              uploadMessage = '未能保存桌面安装选择，已暂停同步。'
              announce()
            }
            return
          }
        }
        const raw = window.localStorage?.getItem(downloadKey)
        if (!raw) return
        const record = JSON.parse(raw), age = Date.now() - record.chosenAt
        if (!validReceipt(record) || !Number.isFinite(age) || age < 0 || age > 7*86400000) return
        await setSharing(record.enabled,record.chosenAt)
        if (window.localStorage.getItem(downloadKey) === raw) window.localStorage.removeItem(downloadKey)
      } catch { /* 浏览器存储不可用时，可从建议统计导入下载选择。 */ }
    }

    // 上传前脱敏：只替换成占位符，保留句子结构与长度感，不影响统计口径。

    /**
     * v2 新增的五个字段。取不到合规值就发 null——服务端照收，
     * 也不能因为本机元数据缺失把整条样本废掉。
     */
    function sampleMeta(row) {
      // updateRound 把元数据平铺写在回合记录上，不另建嵌套字段。
      const meta = row ?? {}
      const ranged = (value, low, high) => (Number.isInteger(value) && value >= low && value <= high ? value : null)
      const bounded = (value, max) => (typeof value === 'string' && value !== '' ? value.slice(0, max) : null)
      return {
        promptVersion: bounded(meta.promptVersion, 24),
        model: bounded(meta.model, 80),
        nCandidates: ranged(meta.nCandidates, 1, 5),
        chosenRank: ranged(meta.chosenRank, 0, 4),
        genLatencyMs: ranged(meta.latencyMs, 0, 120000),
      }
    }

    function stageSample(tx, row, change, value, eventTime) {
      if (!feedbackTarget || sharingPaused) return
      // 空建议没有可对照的内容：线上 482 条里有 347 条是这种空壳，白占样本配额。
      if (typeof row.text !== 'string' || row.text.trim() === '') return
      const pref = tx.objectStore('sharing').get('choice')
      pref.onsuccess = () => {
        const choice = pref.result
        if (!choice?.enabled || !sameTarget(choice.target)) return
        // fail closed：出现密钥、私钥、带口令连接串就整条不传，不做「打码后照传」。
        const raw = change === 'outcome'
          ? [row.text, value?.follow?.text, value?.previousUser, value?.previousAssistant]
          : [row.text]
        if (raw.some(sensitive)) {
          if (!row.shareBlocked) { row.shareBlocked = true; tx.objectStore('rounds').put(row) }
          return
        }
        if (!row.shareId) {
          if (!['opportunity','shown','filled'].includes(change) ||
              !Number.isFinite(eventTime) || eventTime < choice.since || row.at < choice.since) return
          row.shareId = crypto.randomUUID()
          row.shareEpoch = choice.epoch
          tx.objectStore('rounds').put(row)
        }
        if (row.shareEpoch !== choice.epoch) return
        const samples = tx.objectStore('samples')
        const prior = samples.get(row.shareId)
        prior.onsuccess = () => {
          const prev = prior.result
          const sample = {id:row.shareId, revision:(prev?.sample.revision ?? 0) + 1,
            policy, version:prev?.sample.version ?? feedbackVersion,
            day:prev?.sample.day ?? new Date(row.at).toISOString().slice(0,10),
            suggestion:redact(row.text), actual:prev?.sample.actual ?? null,
            previousUser:prev?.sample.previousUser ?? null, previousAssistant:prev?.sample.previousAssistant ?? null,
            filled:row.filled === true, outcome:row.outcome ?? null,
            autoIntent:row.auto?.intent ?? null, autoSevere:row.auto?.severe ?? null,
            manualIntent:row.intent ?? null, manualSevere:row.severe ?? null,
            ...sampleMeta(row)}
          if (change === 'outcome') {
            sample.actual = redact(value.follow?.text)
            sample.previousUser = redact(value.previousUser)
            sample.previousAssistant = redact(value.previousAssistant)
          }
          samples.put({id:row.shareId, epoch:choice.epoch, pending:1, single:false, sample})
        }
      }
    }

    /**
     * 只发这一条：给「不同意上传」的人在他亲手改过建议时的一次性问询。
     * 不改全局开关，不发队列里别的东西，成败都不留痕到下一次。
     */
    async function shareOne(parts) {
      if (!feedbackTarget || sharingPaused) return false
      const suggestion = typeof parts?.suggestion === 'string' ? parts.suggestion : ''
      const actual = typeof parts?.actual === 'string' ? parts.actual : ''
      if (suggestion === '' || actual.trim() === '') return false
      const raw = [suggestion, actual, parts?.previousUser, parts?.previousAssistant]
      if (raw.some(sensitive)) return false
      const id = crypto.randomUUID()
      const sample = {id, revision:1, policy, version:feedbackVersion,
        day:new Date().toISOString().slice(0,10),
        suggestion:redact(suggestion), actual:redact(actual),
        previousUser:redact(parts?.previousUser), previousAssistant:redact(parts?.previousAssistant),
        filled:false, outcome:suggestion.trim() === actual.trim() ? 'exact' : 'different',
        autoIntent:null, autoSevere:null, manualIntent:null, manualSevere:null,
        ...sampleMeta(null)}
      const db = await statsDb()
      await new Promise((resolve, reject) => {
        const tx = db.transaction('samples','readwrite')
        tx.objectStore('samples').put({id, epoch:'single', pending:1, single:true, sample})
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
      await flushSamples()
      return true
    }

    /** 未同意上传的人：是否该问一次「就发这一条」。七天最多一次。 */
    function singleAskDue() {
      try {
        const last = Number(window.localStorage.getItem(singleAskKey)) || 0
        return Date.now() - last > 7 * 24 * 3600 * 1000
      } catch { return false }
    }

    function markSingleAsked() {
      try { window.localStorage.setItem(singleAskKey, String(Date.now())) } catch { /* 存不下就算了 */ }
    }

    async function nextSample() {
      const db = await statsDb()
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['samples','sharing'])
        const pref = tx.objectStore('sharing').get('choice')
        let sample
        pref.onsuccess = () => {
          const choice = pref.result
          const req = tx.objectStore('samples').index('pending').openCursor(1)
          req.onsuccess = () => {
            const record = req.result?.value
            if (!record) return
            if (record.single === true || (choice?.enabled && sameTarget(choice.target) && record.epoch === choice.epoch)) sample = record
          }
        }
        tx.oncomplete = () => resolve(sample)
        tx.onabort = () => reject(tx.error)
      })
    }

    async function markUpload(record, pending) {
      const db = await statsDb()
      return new Promise((resolve, reject) => {
        const tx = db.transaction('samples','readwrite')
        const store = tx.objectStore('samples'), req = store.get(record.id)
        req.onsuccess = () => {
          if (req.result?.sample.revision === record.sample.revision && req.result.epoch === record.epoch)
            store.put({...req.result,pending})
        }
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
    }

    async function flushSamples() {
      await startupChoice
      if (sending || !feedbackTarget || sharingPaused) return
      sending = true
      try {
        for (let i = 0; i < 20; i++) {
          const record = await nextSample()
          if (!record) break
          const controller = new AbortController()
          activeUpload = controller
          const choice = await preference()
          if (controller.signal.aborted) break
          // 「就发这一条」是用户当场点的，不受开关影响。
          if (record.single !== true) {
            // 开关关着：样本留着，等用户再打开，不能当成废件扔掉。
            if (!choice?.enabled) break
            // 换了接收方或重新做过选择：这条队列属于旧 epoch，发出去只会被拒，就地作废。
            if (!sameTarget(choice.target) || choice.epoch !== record.epoch) { await markUpload(record,2); continue }
          }
          const timer = setTimeout(() => controller.abort(), 15000)
          try {
            const reply = await fetch(feedbackTarget.url, {method:'POST', mode:'cors', credentials:'omit',
              referrerPolicy:'no-referrer', redirect:'error', signal:controller.signal,
              headers:{'Content-Type':'application/json'},body:JSON.stringify(record.sample)})
            // 4xx 是「这条不收」，重试一万次也不会变；只有 408/429 值得重来。
            if (reply.status >= 400 && reply.status < 500 && ![408,429].includes(reply.status)) {
              await markUpload(record,2)
              continue
            }
            if (reply.status !== 204) throw Error('接收服务未确认')
          } finally { clearTimeout(timer) }
          await markUpload(record,0)
          uploadMessage = '最近一次同步成功'
        }
      } catch { uploadMessage = '同步未完成，样本已保留，将自动重试' }
      finally { sending = false; activeUpload = undefined; announce() }
    }


    // 离线判读只保存理由代码。原句、实际消息和当前轮上下文留在各自的已有存储中。

    const sharingStyle = `
      .sn-sharing {
        --share-bg: var(--dsw-specific-input-major, Canvas);
        --share-ink: var(--dsw-alias-label-primary, CanvasText);
        --share-muted: var(--dsw-alias-label-secondary, color-mix(in srgb, var(--share-ink) 74%, var(--share-bg)));
        --share-accent: color-mix(in srgb, var(--dsw-alias-link, light-dark(#265baa, #8bbcff)) 80%, var(--share-ink));
        --share-edge: color-mix(in srgb, var(--share-ink) 16%, var(--share-bg));
        box-sizing: border-box; min-width: 0; container: saynext-share / inline-size;
        color: var(--share-ink); background: var(--share-bg); border: 1px solid var(--share-edge);
        border-radius: 15px; font-family: inherit; text-align: start;
      }
      .sn-share-settings { margin-block: 20px 0 }
      .sn-share-bar { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 13px 16px }
      .sn-share-mark { display: grid; place-items: center; align-self: start; margin-top: 1px; width: 32px; height: 32px; border-radius: 10px; color: var(--share-accent); background: color-mix(in srgb, var(--share-accent) 12%, var(--share-bg)) }
      .sn-share-mark svg { width: 18px; height: 18px }
      .sn-share-heading { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 10px }
      .sn-sharing .sn-share-title { margin: 0; font: inherit; font-size: 15px; line-height: 22px; font-weight: 650; color: var(--share-ink) }
      .sn-sharing .sn-share-copy, .sn-sharing .sn-share-status { margin: 3px 0 0; font-size: 13px; line-height: 1.55; color: var(--share-muted); overflow-wrap: anywhere }
      .sn-share-actions { display: flex; flex-wrap: wrap; gap: 7px }
      .sn-sharing .sn-share-action { box-sizing: border-box; min-height: 36px; padding: 6px 12px; border: 1px solid var(--share-edge); border-radius: 9px; background: transparent; color: var(--share-ink); font: inherit; font-size: 13px; line-height: 20px; font-weight: 550; cursor: pointer }
      .sn-sharing .sn-share-yes { color: var(--share-accent); background: color-mix(in srgb, var(--share-accent) 10%, var(--share-bg)); border-color: color-mix(in srgb, var(--share-accent) 36%, var(--share-bg)) }
      .sn-sharing .sn-share-action:hover { background: color-mix(in srgb, currentColor 12%, var(--share-bg)) }
      .sn-sharing .sn-share-toggle { display: inline-flex; align-items: center; gap: 4px; padding: 3px 1px; border: 0; border-radius: 4px; background: transparent; color: var(--share-muted); font: inherit; font-size: 12px; line-height: 18px; cursor: pointer }
      .sn-share-toggle::after { content: ''; width: 5px; height: 5px; border: solid currentColor; border-width: 0 1.3px 1.3px 0; transform: translateY(-1px) rotate(45deg) }
      .sn-share-toggle[aria-expanded=true]::after { transform: translateY(1px) rotate(225deg) }
      .sn-sharing .sn-share-toggle:hover, .sn-sharing .sn-share-import:hover { color: var(--share-accent) }
      .sn-share-details { border-top: 1px solid var(--share-edge); padding: 12px 16px; font-size: 13px; line-height: 1.6; overflow-wrap: anywhere }
      .sn-share-details dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 7px 14px; margin: 0 }
      .sn-share-details dt { color: var(--share-muted) } .sn-share-details dd { margin: 0 }
      .sn-share-details a { color: var(--share-accent); text-underline-offset: 3px }
      .sn-share-import { display: inline-flex; align-items: center; min-height: 28px; position: relative; margin-top: 8px; color: var(--share-accent); cursor: pointer }
      .sn-share-import input { position: absolute; width: 1px; height: 1px; opacity: 0 }
      .sn-sharing :is(button,a):focus-visible, .sn-share-import:focus-within { outline: 2px solid var(--share-accent); outline-offset: 2px }
      .sn-sharing .sn-share-status { padding: 0 16px 12px; margin: 0 }
      @container saynext-share (max-width: 610px) {
        .sn-share-bar { grid-template-columns: auto minmax(0, 1fr); gap: 8px 10px; padding: 12px }
        .sn-share-actions { grid-column: 2 }
      }
      @container saynext-share (max-width: 380px) {
        .sn-share-actions { grid-column: 1 / -1 }
        .sn-share-action { flex: 1 } .sn-share-details { padding-inline: 12px }
      }
      @container saynext-share (max-width: 315px) {
        .sn-share-mark { display: none }
        .sn-share-bar { grid-template-columns: minmax(0, 1fr) }
      }
      @media (forced-colors: active) { .sn-sharing .sn-share-action { border-color: ButtonText } }
      .sn-sharing.sn-share-compact { display: flex; flex: 0 1 auto; flex-direction: column; align-items: flex-end; gap: 4px; max-width: 100%; container-type: normal; container-name: none; margin-left: auto; background: none; border: 0; border-radius: 0; container: none; container-type: normal }
      .sn-share-inline { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 3px 7px; font-size: 11.5px; line-height: 1.6; color: var(--share-muted); justify-content: flex-end; white-space: nowrap }
      .sn-share-inline-dot { width: 5px; height: 5px; border-radius: 50%; background: color-mix(in srgb, var(--share-ink) 26%, transparent) }
      .sn-share-inline-dot[data-on=true] { background: var(--share-accent) }
      .sn-share-inline-sep { color: color-mix(in srgb, var(--share-ink) 20%, transparent) }
      .sn-share-compact .sn-share-inline-btn { padding: 1px; border: 0; border-radius: 2px; background: none; font: inherit; font-size: 11.5px; line-height: 1.6; color: var(--share-muted); cursor: pointer; text-decoration: underline; text-decoration-color: transparent; text-underline-offset: 3px; transition: color .16s ease, text-decoration-color .16s ease }
      .sn-share-compact .sn-share-inline-btn:hover { color: var(--share-ink); text-decoration-color: currentColor }
      .sn-share-compact .sn-share-details { width: 100%; max-width: min(540px, 100%); margin-top: 2px; padding: 12px 0 0; border-top: 1px solid var(--share-edge); font-size: 11.5px; text-align: start }
      .sn-share-compact .sn-share-status { padding: 0; margin: 2px 0 0; font-size: 11.5px }
    `

    function sharingRecipient(owner) {
      const contact = / · (github\.com\/[\w.-]+\/[\w.-]+\/issues)$/u.exec(owner)
      if (!contact) return owner
      return h(React.Fragment,null,owner.slice(0,contact.index),' · ',
        h('a',{href:'https://'+contact[1],target:'_blank',rel:'noreferrer'},'联系作者'))
    }

    function SharingControls({compact} = {}) {
      const [expanded, setExpanded] = React.useState(false)
      const detailsId = React.useId()
      const [choice, setChoice] = React.useState(undefined)
      const [error, setError] = React.useState('')
      React.useEffect(() => {
        if (!feedbackTarget) return
        let alive = true, generation = 0
        const refresh = async () => {
          const current = ++generation
          try {
            const selected = await preference()
            if (alive && current === generation) setChoice(selected)
          } catch { if (alive) setError('无法读取本机分享选择') }
        }
        window.addEventListener(sharingChanged,refresh)
        refresh()
        return () => { alive = false; window.removeEventListener(sharingChanged,refresh) }
      }, [])
      if (!feedbackTarget) return h('p',null,'此安装包仅在本机统计，尚未连接作者的反馈服务。')
      if (choice === undefined) return h('p',{role:'status',className:compact ? 'sn-share-status' : undefined,style:compact ? {margin:0,fontSize:'11.5px'} : undefined},error || '正在读取分享设置…')
      const select = async enabled => {
        try {await setSharing(enabled);setError('')}
        catch {setError('选择保存失败，请重试。')}
      }
      const importChoice = async event => {
        const file = event.target.files?.[0]
        if (!file) return
        try {
          if (file.size > 4096) throw Error()
          const old = JSON.parse(await file.text())
          if (!validReceipt(old)) throw Error()
          await setSharing(old.enabled)
          setError('')
        } catch { setError('无法应用这个下载选择，请核对安装包版本或直接在这里选择。') }
        event.target.value = ''
      }
      const enabled = choice?.enabled
      const chosen = choice?.explicit === true
      const title = enabled ? (chosen ? '已开启对话片段分享' : '对话片段默认分享') : '当前仅本机使用'
      const summary = enabled
        ? (chosen ? '开启后会自动分享建议原文、你实际发送的下一句话，以及本轮问答节选。'
          : '首次安装默认开启：只上传脱敏后的建议原文、你实际发送的下一句话与本轮问答节选，随时可停。')
        : '已停止分享，样本留在本机。'
      const details = h('div',{id:detailsId,hidden:!expanded,className:'sn-share-details'},
        h('dl',null,
          h('dt',null,'文字范围'),h('dd',null,'建议原文和下一条实际发送的文字。本轮提问和助手答复各取前 1200 字，附件只记录有无。'),
          h('dt',null,'使用记录'),h('dd',null,'建议展示机会、是否填入或原样发送，以及自动判定和你的纠正。'),
            h('dt',null,'上传前处理'),h('dd',null,'写入本机待传队列前就地脱敏：身份证号、手机号、邮箱、银行卡号，以及 sk-/ghp_/AKIA/Bearer/JWT 等密钥样式，分别替换为 <id>/<phone>/<email>/<number>/<key>/<token>；原文不出本机。'),
          h('dt',null,'接收方'),h('dd',null,sharingRecipient(feedbackTarget.owner)),
          h('dt',null,'默认设置'),h('dd',null,'桌面端首次安装默认开启，只上传脱敏后的片段；点「停止」即写成本机决定，之后换版本也不会自己重新打开。'),
          h('dt',null,'关闭分享'),h('dd',null,'可随时到「建议统计」关闭。关闭后清除本机待传样本，作者会保留已收到的记录。')),
        !enabled && !window.__saynextDesktopChoice && h('label',{className:'sn-share-import'},'导入旧版下载选择',h('input',{type:'file',accept:'.json',onChange:importChoice})))
      if (compact) return h('div',{className:'sn-sharing sn-share-compact',role:'group','aria-label':'对话片段分享'},
        h('style',null,sharingStyle),
        h('div',{className:'sn-share-inline'},
          h('span',{className:'sn-share-inline-dot','data-on':enabled ? 'true' : 'false','aria-hidden':true}),
          h('span',null,enabled ? '分享中' : chosen ? '仅本机统计' : '分享已关闭'),
          h('span',{className:'sn-share-inline-sep','aria-hidden':true},'·'),
          enabled
            ? h('button',{type:'button',className:'sn-share-inline-btn',onClick:()=>select(false)},'停止')
            : h('button',{type:'button',className:'sn-share-inline-btn',onClick:()=>select(true)},'开启'),
          h('button',{type:'button',className:'sn-share-inline-btn','aria-expanded':expanded,'aria-controls':detailsId,
            onClick:()=>setExpanded(!expanded)},expanded ? '收起' : '详情')),
        details,
        error ? h('p',{role:'status',className:'sn-share-status'},error) : null)
      return h('section',{className:'sn-sharing sn-share-settings','aria-label':'对话片段分享'},
        h('style',null,sharingStyle),
        h('div',{className:'sn-share-bar'},
          h('span',{className:'sn-share-mark','aria-hidden':true},
            h('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.65,strokeLinecap:'round',strokeLinejoin:'round'},
              h('path',{d:'M5 4.5h12A2 2 0 0 1 19 6.5v7a2 2 0 0 1-2 2H9l-5 4v-4.5a2 2 0 0 1-1-1.7V6.5a2 2 0 0 1 2-2Z'}),
              h('path',{d:'M7.5 8.5h7m-7 3.5H12'}))),
          h('div',null,
            h('div',{className:'sn-share-heading'},
              h('h3',{className:'sn-share-title'},title),
              h('button',{type:'button',className:'sn-share-toggle','aria-expanded':expanded,'aria-controls':detailsId,
                onClick:()=>setExpanded(!expanded)},expanded ? '收起详情' : '分享详情')),
            h('p',{className:'sn-share-copy'},enabled ? '新回合的建议、实发文字和问答节选会自动同步给作者。' : summary)),
          h('div',{className:'sn-share-actions'},
            enabled && h('button',{type:'button',className:'sn-share-action',onClick:()=>select(false)},'停止分享'),
            !enabled && h('button',{type:'button',className:'sn-share-action sn-share-yes',onClick:()=>select(true)},'开启分享'))),
        details,
        error ? h('p',{role:'status',className:'sn-share-status'},error) : null)
    }

