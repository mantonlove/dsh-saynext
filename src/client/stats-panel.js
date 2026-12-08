// 统计面板：指标、每轮复盘卡片与样式。

    const h = React.createElement
    const metricDefinitions = [
      ['intent', '意图命中率', '完全命中', '已判定'],
      ['severe', '严重误判率', '严重误判', '已判定'],
      ['coverage', '显示覆盖率', '实际展示', '有展示机会'],
      ['direct', '可直接使用率', '原样发送', '展示后已发送'],
    ]
    const intentNames = {hit:'完全命中', partial:'部分命中', miss:'未命中'}
    const outcomeLabels = {
      exact:'原样发送', different:'已另发文字', attachment:'发送含附件', 'no-send':'下一轮没有本人消息',
    }
    function isCorrected(row) { return row.intent != null || row.severe != null }
    function unresolved(row) {
      return !intentNames[decision(row,'intent')] || typeof decision(row,'severe') !== 'boolean'
    }

    function ReviewCard({row, follow, here, onChange}) {
      const [expanded, setExpanded] = React.useState(false)
      const intent = decision(row,'intent'), severe = decision(row,'severe')
      const sent = follow?.text || (row.outcome === 'exact' ? row.text : '')
      const waiting = !row.outcome || row.outcome === 'no-send'
      const unavailable = row.outcome === 'no-send' ? '下一轮没有本人消息' : !row.outcome ? '尚未确认发送'
        : follow?.attachment ? '仅发送了附件' : here ? '实际消息暂未载入'
          : row.actualText ? '实发：' + row.actualText : '在原会话查看实际消息'
      function rationale(field) {
        const reason = row.auto?.[field === 'intent' ? 'whyIntent' : 'whySevere']
        return reasons[reason] || (waiting ? reasons.waiting : '打开原会话后，使用已加载的下一句补算。')
      }
      const sharedReason = rationale('intent') === rationale('severe')
      const pill = (text,tone) => h('span',{className:'sn-pill sn-'+tone},text)
      function correction(field, title, options) {
        const manual = row[field]
        const auto = row.auto?.[field]
        const autoName = field === 'intent' ? intentNames[auto] : typeof auto === 'boolean' ? (auto ? '严重误判' : '无严重误判') : null
        return h('div',{className:'sn-verdict'},
          h('label', null, h('span', null, title),
            h('select', {'aria-label':title,value:manual == null ? '' : String(manual), onChange:e => {
              const v = e.target.value
              onChange(row, field, v === '' ? null : field === 'severe' && v !== 'unknown' ? v === 'true' : v)
            }}, h('option',{value:''},'沿用自动 · '+(autoName || '待判断')),
            ...options.map(([v,name])=>h('option',{key:v,value:v},name)),h('option',{value:'unknown'},'我也无法判断'))),
          sharedReason ? null : h('small',null,'自动依据　'+rationale(field)))
      }
      return h('article',{className:'sn-review', 'data-severity':severe === true ? 'high' : undefined},
        h('div',{className:'sn-rowhead'},
          h('span',{className:'sn-round'},'第 '+row.turn+' 轮'),
          h('time',{dateTime:new Date(row.at).toISOString()},new Date(row.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})),
          !here ? h('small',null,'会话 '+String(row.sessionId).slice(-6)) : null,
          h('span',{className:'sn-source'},isCorrected(row) ? '含人工纠正' : waiting ? outcomeLabels[row.outcome] || '待发送' : row.auto ? '自动初判' : '待补算')),
        h('div',{className:'sn-pair'},
          h('div',null,h('small',null,'当时建议'),h('p',null,row.text)),
          h('div',null,h('small',null,'实际发送'),h('p',{className:sent ? '' : 'sn-muted'},sent || unavailable, sent && follow?.attachment ? '〔含附件〕' : ''))),
        h('div',{className:'sn-rowfoot'},
          pill(intentNames[intent] || '意图待判断',intent === 'hit' ? 'good' : 'neutral'),
          pill(severe === true ? '严重误判' : severe === false ? '无严重误判' : '严重性待判断',severe === true ? 'warn' : 'neutral'),
          h('button',{className:'sn-link',type:'button','aria-expanded':expanded,onClick:()=>setExpanded(!expanded)},expanded ? '收起' : '依据与纠正')),
        expanded ? h('div',{className:'sn-edit'},
          correction('intent','意图',[['hit','完全命中'],['partial','部分命中'],['miss','未命中']]),
          correction('severe','严重性',[['false','无严重误判'],['true','严重误判']]),
          sharedReason ? h('small',{className:'sn-reason'},'自动依据　'+rationale('intent')) : null) : null)
    }


    function StatsPanel({sessionId, useConversation}) {
      const chat = useConversation?.(s => s?.views?.get?.('chat'))
      const [rows, setRows] = React.useState(null)
      const [perf, setPerf] = React.useState(() => readPerf())
      const [error, setError] = React.useState('')
      const [scope, setScope] = React.useState('all')
      const [limit, setLimit] = React.useState(10)
      const [filter, setFilter] = React.useState('all')
      React.useEffect(() => {
        let active = true, request = 0
        async function refresh() {
          const id = ++request
          try {
            const loaded = await readRounds()
            if (active && id === request) { setRows(loaded); setPerf(readPerf()); setError('') }
          } catch {
            if (active && id === request) setError('无法读取本机统计，请检查 DSH 的本地存储权限。')
          }
        }
        window.addEventListener(statsChanged, refresh)
        window.addEventListener('focus', refresh)
        const timer = setInterval(refresh, 5000)
        refresh()
        return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener(statsChanged, refresh) }
      }, [])
      React.useEffect(() => {
        reconcile(sessionId, chat).catch(() => setError('无法更新本机发送记录。'))
      }, [sessionId, chat?.order, chat?.timeline])
      const scoped = (rows ?? []).filter(r => scope === 'all' || r.sessionId === sessionId)
      const metrics = summarizeStats(scoped)
      const shown = scoped.filter(r => r.text).sort((a,b)=>b.at-a.at || b.turn-a.turn)
      const filters = [
        ['all','全部',shown], ['severe','严重误判',shown.filter(r=>decision(r,'severe') === true)],
        ['uncertain','待判断',shown.filter(unresolved)], ['manual','已纠正',shown.filter(isCorrected)],
      ]
      const reviews = filters.find(([key])=>key === filter)[2]
      const change = (row, field, value) => updateRound(row.sessionId, row.turn, field, value)
        .catch(() => setError('纠正未保存，请重试。'))
      const switchScope = value => { setScope(value); setLimit(10); setFilter('all') }
      return h('section', {className:'saynext-stats', 'aria-label':'建议统计'},
        h('style',null,statsStyle), h('div',{className:'sn-page'},
          h('header',{className:'sn-head'},
            h('div',{className:'sn-headline'},
              h('p',{className:'sn-eyebrow'},'Saynext · 本机统计'),
              h('h2',null,'建议统计'),
              h('p',{className:'sn-sub'},'发出下一句后在本机自动对照。待判断的记录不计入命中率与误判率。')),
            h('div',{className:'sn-switch',role:'group','aria-label':'统计范围'},
              ...[['all','本机全部'],['session','当前会话']].map(([key,label])=>
                h('button',{key,type:'button','aria-pressed':scope === key,onClick:()=>switchScope(key)},label)))),
          error ? h('p',{role:'alert',className:'sn-alert'},error) : null,
          rows === null ? h('p',{className:'sn-muted sn-loading'},error ? '统计暂不可用。' : '正在读取本地记录…') : h(React.Fragment,null,
            h('div',{className:'sn-card sn-metric-card'},
              h('div',{className:'sn-metrics'},...metricDefinitions.map(([key,title,nLabel,dLabel])=>{
                const [n,d] = metrics[key]
                const fraction = d ? 100*n/d : null
                return h('div',{key,className:'sn-metric sn-m-'+key},
                  h('p',{className:'sn-k'},title),
                  h('p',{className:'sn-v'},fraction == null ? '—' : fraction.toLocaleString('zh-CN',{maximumFractionDigits:1}),
                    fraction == null ? null : h('span',null,'%')),
                  h('div',{className:'sn-track','aria-hidden':'true'}, h('i',{style:{width:(fraction ?? 0)+'%'}})),
                  h('p',{className:'sn-d'},h('span',null,nLabel),' ',h('b',null,n),'/',h('b',null,d)))
              })),
              h('div',{className:'sn-counts'},
                h('span',null,'未生成 ',h('b',null,scoped.filter(r=>!r.text).length),' 轮'),
                h('span',null,'晚到 ',h('b',null,perf.late),' 次'),
                h('span',null,'平均生成耗时 ',h('b',null,averageLatency(perf) ?? '—'),averageLatency(perf) == null ? '' : ' ms'),
                h('span',null,'部分命中 ',h('b',null,metrics.partial),' 条'),
                h('span',null,'填入后改写 ',h('b',null,metrics.rewritten),' 条'),
                h('span',null,'意图待判断 ',h('b',null,metrics.coverage[0]-metrics.intent[1]),' 条'),
                h('span',null,'严重性待判断 ',h('b',null,metrics.coverage[0]-metrics.severe[1]),' 条'))),
            h('div',{className:'sn-listhead'},h('h3',null,'建议对照'),
              h('p',null,`自动判断 ${metrics.automatic} 条 · 人工纠正 ${metrics.corrected} 条`)),
            h('div',{className:'sn-card sn-review-card'},
              h('div',{className:'sn-filters',role:'group','aria-label':'筛选建议'},
                ...filters.map(([key,title,items])=>h('button',{key,type:'button','aria-pressed':filter === key,
                  onClick:()=>{setFilter(key);setLimit(10)}},title,h('span',null,items.length)))),
              reviews.length ? [
                ...reviews.slice(0,limit).map(row=>h(ReviewCard,{
                  key:JSON.stringify([row.sessionId,row.turn]),row,here:row.sessionId === sessionId,
                  follow:row.sessionId === sessionId ? followingMessage(chat,row.turn) : undefined,onChange:change,
                })),
                reviews.length > limit ? h('div',{key:'more',className:'sn-more-row'},
                  h('button',{type:'button',className:'sn-more',onClick:()=>setLimit(n=>n+10)},'查看更早的建议')) : null,
              ] : h('div',{className:'sn-empty'},h('strong',null,shown.length ? '这项筛选下还没有建议' : '还没有展示过的建议'),
                h('p',null,shown.length ? '切换到「全部」可以查看其他记录。' : '灰字出现后会记在这里。你发出下一句时，插件会自动对照。')))),
          h('footer',{className:'sn-foot'},
            h('div',{className:'sn-foot-left'},
              h('span',{className:'sn-ver'},'v',typeof feedbackVersion === 'string' ? feedbackVersion : '未知'),
              h('a',{href:'https://github.com/mantonlove/dsh-saynext/releases/latest',target:'_blank',rel:'noreferrer',className:'sn-link'},'更新日志'),
              captureError ? h('span',{role:'status'},'本次运行有统计读写失败，部分回合可能缺失。') : null),
            h(SharingControls,{compact:true}))))
    }

    const statsStyle = `      .saynext-stats{--sn-ink:var(--dsw-alias-label-primary,CanvasText);--sn-bg:var(--dsw-specific-input-major,Canvas);--sn-muted:var(--dsw-alias-label-secondary,color-mix(in srgb,var(--sn-ink) 66%,var(--sn-bg)));--sn-faint:color-mix(in srgb,var(--sn-ink) 50%,var(--sn-bg));--sn-edge:color-mix(in srgb,var(--sn-ink) 15%,transparent);--sn-card:color-mix(in srgb,var(--sn-bg) 94%,var(--sn-ink));--sn-inset:color-mix(in srgb,var(--sn-ink) 5%,transparent);--sn-wash:color-mix(in srgb,var(--sn-ink) 5%,transparent);--sn-warn:var(--dsw-alias-state-warn-label,light-dark(#8d4a14,#eab183));--sn-shadow:0 1px 2px color-mix(in srgb,var(--sn-ink) 6%,transparent),0 10px 24px -22px color-mix(in srgb,var(--sn-ink) 55%,transparent),0 34px 64px -48px color-mix(in srgb,var(--sn-ink) 70%,transparent);color:var(--sn-ink);width:100%;height:100%;min-height:0;overflow:auto;container-type:inline-size;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Hiragino Sans GB","Helvetica Neue",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
      .saynext-stats *{box-sizing:border-box}
      .sn-page{max-width:1100px;margin:0 auto;padding:clamp(30px,5cqw,64px) clamp(22px,4.4cqw,52px) 48px;line-height:1.62}
      .sn-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px 30px;flex-wrap:wrap;padding-bottom:26px;border-bottom:1px solid var(--sn-edge);box-shadow:0 5px 0 -4px var(--sn-edge)}
      .sn-eyebrow{margin:0 0 14px;font-size:12.5px;line-height:1;letter-spacing:.18em;text-transform:uppercase;color:var(--sn-faint)}
      .sn-head h2{margin:0;font-size:clamp(36px,5.2cqw,48px);font-weight:600;line-height:1.1;letter-spacing:-.045em}
      .sn-sub{margin:13px 0 0;max-width:58ch;font-size:15.5px;line-height:1.65;color:var(--sn-muted)}
      .saynext-stats button,.saynext-stats select{font:inherit;cursor:pointer;color:inherit}
      .saynext-stats button{border:0;background:transparent}
      .saynext-stats :is(button,select,a):focus-visible{outline:2px solid var(--sn-ink);outline-offset:3px;border-radius:4px}
      .sn-switch{display:inline-flex;gap:2px;padding:3px;border:1px solid var(--sn-edge);border-radius:11px;background:var(--sn-inset)}
      .sn-switch button{padding:8px 17px;border-radius:9px;font-size:14px;line-height:1.3;color:var(--sn-muted);transition:color .16s ease,background .16s ease}
      .sn-switch button:hover{color:var(--sn-ink)}
      .sn-switch [aria-pressed=true]{color:var(--sn-ink);background:var(--sn-card);box-shadow:0 1px 2px color-mix(in srgb,var(--sn-ink) 8%,transparent),inset 0 0 0 1px var(--sn-edge)}
      .sn-alert{margin:22px 0 0;padding:13px 18px;border:1px solid color-mix(in srgb,var(--sn-warn) 42%,transparent);border-radius:10px;font-size:14px;color:color-mix(in srgb,var(--sn-warn) 82%,var(--sn-ink))}
      .sn-loading{margin:40px 0;font-size:15px;color:var(--sn-muted)}
      .sn-card{position:relative;border:1px solid var(--sn-edge);border-radius:18px;background:var(--sn-card);background-image:linear-gradient(180deg,color-mix(in srgb,var(--sn-ink) 2.6%,transparent),transparent 180px);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--sn-ink) 4%,transparent),var(--sn-shadow);overflow:hidden}
      .sn-metric-card{margin-top:clamp(28px,5cqw,48px)}
      .sn-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
      .sn-metric{min-width:0;padding:30px clamp(18px,2.6cqw,32px) 26px;text-align:center}
      .sn-metric+.sn-metric{border-inline-start:1px solid var(--sn-edge)}
      .sn-k{margin:0;font-size:15px;line-height:1.45;color:var(--sn-muted)}
      .sn-v{margin:16px 0 0;font-size:clamp(46px,6.4cqw,66px);font-weight:600;line-height:1;letter-spacing:-.055em;font-variant-numeric:tabular-nums}
      .sn-v span{margin-left:5px;font-size:.36em;font-weight:500;letter-spacing:0;color:var(--sn-muted)}
      .sn-track{height:2px;margin:20px 0 14px;background:color-mix(in srgb,var(--sn-ink) 9%,transparent);overflow:hidden}
      .sn-track i{display:block;height:100%;background:var(--sn-ink);border-radius:0 2px 2px 0;transition:width .4s cubic-bezier(.22,.61,.36,1)}
      .sn-m-severe .sn-track i{background:var(--sn-warn)}
      .sn-d{margin:0;font-size:14px;line-height:1.55;color:var(--sn-faint);font-variant-numeric:tabular-nums}
      .sn-d span{color:var(--sn-faint)}
      .sn-d b{font-weight:560;color:var(--sn-muted);letter-spacing:.01em}
      .sn-counts{display:flex;flex-wrap:wrap;margin:0;padding:17px clamp(18px,2.6cqw,32px) 19px;border-top:1px solid var(--sn-edge);background:var(--sn-inset);font-size:14px;line-height:1.8;color:var(--sn-faint)}
      .sn-counts span{display:inline-flex;align-items:baseline;gap:5px}
      .sn-counts span+span{margin-left:24px}
      .sn-counts b{font-weight:560;color:var(--sn-muted);font-variant-numeric:tabular-nums}
      .sn-listhead{display:flex;flex-direction:column;gap:7px;margin-top:clamp(34px,5.4cqw,52px)}
      .sn-listhead h3{margin:0;font-size:24px;font-weight:600;letter-spacing:-.02em}
      .sn-listhead p{margin:0;font-size:14px;color:var(--sn-faint);font-variant-numeric:tabular-nums}
      .sn-filters{display:flex;flex-wrap:wrap;gap:0 32px;margin:0;padding:0 clamp(18px,2.6cqw,30px);border-bottom:1px solid var(--sn-edge);background:var(--sn-inset)}
      .sn-filters button{padding:17px 0 14px;margin-bottom:-1px;border-radius:0;border-bottom:1.5px solid transparent;font-size:15px;line-height:1.3;color:var(--sn-muted);transition:color .16s ease,border-color .16s ease}
      .sn-filters button:hover{color:var(--sn-ink)}
      .sn-filters button[aria-pressed=true]{color:var(--sn-ink);border-bottom-color:var(--sn-ink)}
      .sn-filters button span{margin-left:8px;font-size:13px;color:var(--sn-faint);font-variant-numeric:tabular-nums}
      .sn-filters button[aria-pressed=true] span{color:var(--sn-muted)}
      .sn-review-card{margin-top:26px}
      .sn-review{position:relative;padding:30px clamp(18px,2.6cqw,30px) 28px;border-bottom:1px solid var(--sn-edge);transition:background .18s ease}
      .sn-review:hover{background:var(--sn-wash)}
      .sn-review:last-of-type{border-bottom:0}
      .sn-review[data-severity=high]::before{content:'';position:absolute;inset-block:26px 24px;inset-inline-start:0;width:3px;background:var(--sn-warn)}
      .sn-rowhead,.sn-rowfoot{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px}
      .sn-rowhead>*+*::before{content:'·';margin-right:11px;color:color-mix(in srgb,var(--sn-ink) 30%,transparent)}
      .sn-round{font-size:16px;font-weight:600;font-variant-numeric:tabular-nums}
      .sn-review small,.sn-review time{font-size:14px;line-height:1.5;color:var(--sn-faint);font-variant-numeric:tabular-nums}
      .sn-source{font-size:13.5px!important;letter-spacing:.02em}
      .sn-pair{display:grid;grid-template-columns:1fr 1fr;gap:36px;padding:20px 0 18px}
      .sn-pair>div{min-width:0}
      .sn-pair small{display:block;margin-bottom:9px;font-size:13.5px;letter-spacing:.07em;color:var(--sn-faint)}
      .sn-pair p{margin:0;font-size:17px;line-height:1.78;white-space:pre-wrap;overflow-wrap:anywhere;max-height:13em;overflow:auto}
      .sn-muted{color:var(--sn-faint)}
      .sn-rowfoot{gap:24px}
      .sn-pill{display:inline-flex;align-items:center;gap:7px;padding:0;background:none;font-size:14px;line-height:1.5;color:var(--sn-muted)}
      .sn-pill::before{content:'';width:5px;height:5px;border-radius:50%;background:var(--sn-faint)}
      .sn-good{color:var(--sn-ink)}.sn-good::before{background:var(--sn-ink)}
      .sn-warn{color:color-mix(in srgb,var(--sn-warn) 78%,var(--sn-ink))}.sn-warn::before{background:var(--sn-warn)}
      .sn-link{padding:2px 0;border-radius:0;font-size:14px!important;color:var(--sn-muted)!important;text-decoration:none}
      .sn-link:hover{color:var(--sn-ink)!important;text-decoration:underline;text-underline-offset:3px}
      .sn-review .sn-link{margin-left:4px}
      .sn-edit{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:10px;padding:18px;border-radius:12px;background:var(--sn-inset);box-shadow:inset 0 0 0 1px var(--sn-edge)}
      .sn-verdict{min-width:0}
      .sn-verdict label{display:flex;align-items:center;flex-wrap:wrap;gap:9px;font-size:14.5px;font-weight:560}
      .sn-verdict small{display:block;margin-top:8px;font-size:13.5px;color:var(--sn-faint)}
      .sn-reason{grid-column:1/-1}
      .sn-verdict select{min-height:36px;max-width:100%;padding:5px 11px;border:1px solid var(--sn-edge);border-radius:8px;background:var(--sn-card);color:var(--sn-ink);font-size:14px}
      .sn-empty{padding:64px 30px 60px;text-align:center}
      .sn-empty strong{font-size:16px;font-weight:560}
      .sn-empty p{margin:10px 0 0;font-size:14px;line-height:1.65;color:var(--sn-faint)}
      .sn-more-row{display:flex;justify-content:center;padding:18px;border-top:1px solid var(--sn-edge)}
      .sn-more{padding:10px 22px!important;border:1px solid var(--sn-edge)!important;border-radius:999px;font-size:14px!important;color:var(--sn-muted)!important;transition:color .16s ease,border-color .16s ease}
      .sn-more:hover{color:var(--sn-ink)!important;border-color:var(--sn-muted)!important}
      .sn-foot{display:flex;align-items:center;justify-content:space-between;gap:12px 20px;flex-wrap:wrap;margin-top:clamp(30px,5cqw,44px);padding-top:20px;border-top:1px solid var(--sn-edge);font-size:13.5px;color:var(--sn-faint)}
      .sn-foot-left{display:flex;align-items:center;flex-wrap:wrap;gap:5px 10px}
      .sn-ver{font-variant-numeric:tabular-nums;letter-spacing:.01em}
      .sn-foot-left .sn-link::before{content:'·';margin-right:9px;color:var(--sn-edge)}
      @container (max-width:760px){.sn-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.sn-metric:nth-child(2n){border-inline-start:1px solid var(--sn-edge)}.sn-metric:nth-child(2n+1){border-inline-start:0}.sn-metric:nth-child(n+3){border-top:1px solid var(--sn-edge)}}
      @container (max-width:640px){.sn-page{padding:22px 16px 34px}.sn-head{align-items:flex-start}.sn-pair,.sn-edit{grid-template-columns:1fr;gap:16px}.sn-filters{gap:0 20px}.sn-v{font-size:36px}.sn-review{padding-block:18px 16px}.sn-empty{padding:44px 18px}}`
