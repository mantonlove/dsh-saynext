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
            h('div',null,h('h2',null,'建议统计'),h('p',null,'发出下一句后在本机自动对照，待判断的记录不计入命中率和误判率。')),
            h('div',{className:'sn-switch',role:'group','aria-label':'统计范围'},
              ...[['all','本机全部'],['session','当前会话']].map(([key,label])=>
                h('button',{key,type:'button','aria-pressed':scope === key,onClick:()=>switchScope(key)},label)))),
          error ? h('p',{role:'alert'},error) : null,
          h(SharingControls,{}),
          h('p',{className:'sn-muted'},'版本 ',typeof feedbackVersion === 'string' ? feedbackVersion : '未知',' · ',h('a',{href:'https://github.com/mantonlove/dsh-saynext/releases/latest',target:'_blank',rel:'noreferrer',className:'sn-link'},'查看更新')),
          captureError ? h('p',{role:'status'},'本次运行有统计读写失败，部分回合可能缺失。') : null,
          rows === null ? h('p',null,error ? '统计暂不可用。' : '正在读取本地记录…') : h(React.Fragment,null,
            h('div',{className:'saynext-metrics'},...metricDefinitions.map(([key,title,nLabel,dLabel])=>{
              const [n,d] = metrics[key]
              const fraction = d ? 100*n/d : null
              return h('div',{key,className:'sn-metric sn-m-'+key},
                h('h3',null,title),
                h('strong', null,fraction == null ? '—' : fraction.toLocaleString('zh-CN',{maximumFractionDigits:1}),
                  fraction == null ? null : h('span',null,'%')),
                h('div',{className:'sn-track','aria-hidden':'true'}, h('i',{style:{width:(fraction ?? 0)+'%'}})),
                h('small',null,n+' '+nLabel+' / '+d+' '+dLabel))
            })),
            h('div',{className:'sn-counts'},
              h('span',null,'未生成 ',h('b',null,scoped.filter(r=>!r.text).length),' 轮'),
              h('span',null,'晚到 ',h('b',null,perf.late),' 次'),
              h('span',null,'平均生成耗时 ',h('b',null,averageLatency(perf) ?? '—'),averageLatency(perf) == null ? '' : ' ms'),
              h('span',null,'部分命中 ',h('b',null,metrics.partial),' 条'),
              h('span',null,'填入后改写 ',h('b',null,metrics.rewritten),' 条'),
              h('span',null,'意图待判断 ',h('b',null,metrics.coverage[0]-metrics.intent[1]),' 条'),
              h('span',null,'严重性待判断 ',h('b',null,metrics.coverage[0]-metrics.severe[1]),' 条')),
            h('div',{className:'sn-listhead'},h('h3',null,'建议对照'),
              h('p',null,`采用自动判断 ${metrics.automatic} 条 · 含人工纠正 ${metrics.corrected} 条`)),
            h('div',{className:'sn-filters',role:'group','aria-label':'筛选建议'},
              ...filters.map(([key,title,items])=>h('button',{key,type:'button','aria-pressed':filter === key,
                onClick:()=>{setFilter(key);setLimit(10)}},title,h('span',null,items.length)))),
            reviews.length ? reviews.slice(0,limit).map(row=>h(ReviewCard,{
              key:JSON.stringify([row.sessionId,row.turn]),row,here:row.sessionId === sessionId,
              follow:row.sessionId === sessionId ? followingMessage(chat,row.turn) : undefined,onChange:change,
            })) : h('div',{className:'sn-empty'},h('strong',null,shown.length ? '这项筛选下还没有建议' : '还没有展示过的建议'),
              h('p',null,shown.length ? '切换到「全部」可以查看其他记录。' : '灰字出现后会记在这里。你发出下一句时，插件会自动对照。')),
            reviews.length > limit ? h('button',{type:'button',className:'sn-more',onClick:()=>setLimit(n=>n+10)},'查看更早的建议') : null)))
    }

    const statsStyle = `
      .saynext-stats{--surface:var(--dsw-alias-bg-base,Canvas);--ink:var(--dsw-alias-label-primary,CanvasText);--muted:var(--dsw-alias-label-secondary,color-mix(in srgb,var(--ink) 68%,var(--surface)));--edge:color-mix(in srgb,var(--ink) 17%,transparent);--tint:color-mix(in srgb,var(--ink) 4%,transparent);--accent:var(--dsw-alias-link,light-dark(#2956a9,#9abaff));--warning:var(--dsw-alias-state-warn-label,light-dark(#88420f,#f4b178));color:var(--ink);width:100%;height:100%;min-height:0;overflow:auto;container-type:inline-size;box-sizing:border-box;font:inherit}
      .saynext-stats *{box-sizing:border-box}.sn-page{max-width:1080px;margin:0 auto;padding:clamp(20px,4cqw,48px);line-height:1.52}
      .sn-head,.sn-listhead,.sn-rowhead,.sn-rowfoot,.sn-counts,.sn-filters{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px}
      .sn-head,.sn-listhead{justify-content:space-between}.sn-head h2{font-size:clamp(23px,3.6cqw,32px);letter-spacing:-.04em;line-height:1.2;margin:0;font-weight:680}
      .sn-head p,.sn-listhead p,.sn-empty p{color:var(--muted);font-size:13px;margin:6px 0 0}
      .saynext-stats button,.saynext-stats select{font:inherit;cursor:pointer;color:inherit}.saynext-stats button{border:0;background:transparent}
      .saynext-stats :is(button,select):focus-visible{outline:2px solid var(--accent);outline-offset:3px}
      .sn-switch{padding:3px;border:1px solid var(--edge);border-radius:9px;display:flex;gap:2px;background:var(--tint)}
      .sn-switch button,.sn-filters button{padding:6px 12px;border-radius:6px;font-size:13px;white-space:nowrap}
      .sn-switch [aria-pressed=true]{background:var(--ink);color:var(--dsw-alias-label-primary-inverted,Canvas)}
      .saynext-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin-top:26px;overflow:hidden;border:1px solid var(--edge);border-radius:14px;background:color-mix(in srgb,var(--surface) 86%,transparent)}
      .sn-metric{min-width:0;padding:18px clamp(12px,2cqw,24px);--meter:var(--muted)}.sn-metric+.sn-metric{border-left:1px solid var(--edge)}
      .sn-m-intent{--meter:var(--accent);background:color-mix(in srgb,var(--accent) 5%,transparent)}.sn-m-severe{--meter:var(--warning)}
      .sn-metric h3{font-size:14px;font-weight:600;margin:0}.sn-metric strong{display:block;font-family:inherit;font-size:clamp(26px,3.9cqw,40px);font-weight:620;line-height:1.25;letter-spacing:-.045em;font-variant-numeric:tabular-nums;margin:8px 0 12px}
      .sn-metric strong span{font-size:.48em;margin-left:3px}.sn-metric small,.sn-review small,.sn-review time{font-size:12px;color:var(--muted)}
      .sn-track{height:3px;background:var(--edge);margin-bottom:7px;border-radius:2px}.sn-track i{height:100%;background:var(--meter);display:block;border-radius:inherit}
      .sn-counts{font-size:12px;color:var(--muted);margin:10px 2px 28px}.sn-counts b{color:var(--ink);font-variant-numeric:tabular-nums}
      .sn-listhead h3{font-size:19px;margin:0;letter-spacing:-.02em}.sn-listhead p{margin:0}
      .sn-filters{gap:4px;margin:12px 0}.sn-filters button{color:var(--muted)}.sn-filters button[aria-pressed=true]{color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
      .sn-filters button span{font-variant-numeric:tabular-nums;margin-left:6px}.sn-filters button:hover,.sn-link:hover,.sn-more:hover{background:var(--tint)}
      .sn-review{border:1px solid var(--edge);border-radius:12px;margin:10px 0;overflow:hidden;background:color-mix(in srgb,var(--surface) 90%,transparent)}
      .sn-review[data-severity=high]{border-inline-start:3px solid var(--warning)}
      .sn-rowhead,.sn-rowfoot{padding:11px 16px;gap:7px 10px}.sn-round{font-size:13px;font-weight:650}.sn-source{font-size:12px;color:var(--muted);margin-left:auto}
      .sn-pair,.sn-edit{display:grid;grid-template-columns:1fr 1fr;gap:18px;padding:0 16px}.sn-pair>div,.sn-verdict{min-width:0}
      .sn-pair small{font-weight:550}.sn-pair p{font-size:15px;line-height:1.6;margin:3px 0 7px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:13em;overflow:auto}
      .sn-muted{color:var(--muted)}.sn-rowfoot{border-top:1px solid var(--edge);margin-top:4px}
      .sn-pill{font-size:12px;line-height:1.5;border-radius:4px;padding:2px 7px;background:var(--tint);color:var(--muted)}.sn-good{color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}.sn-warn{color:color-mix(in srgb,var(--warning) 65%,var(--ink));background:color-mix(in srgb,var(--warning) 12%,transparent)}
      .sn-link,.sn-more{font-size:13px!important;color:var(--accent)!important;border-radius:5px;padding:4px 7px}.sn-link{margin-left:auto}
      .sn-edit{padding:14px 16px;background:var(--tint);border-top:1px solid var(--edge)}.sn-verdict label{display:flex;align-items:center;flex-wrap:wrap;gap:7px;font-size:13px;font-weight:600}.sn-verdict small{display:block;margin-top:6px}
      .sn-reason{grid-column:1/-1}.sn-verdict select{min-height:30px;max-width:100%;border-radius:5px;border:1px solid var(--edge);background:Canvas;color:CanvasText;padding:2px 6px}
      .sn-empty{padding:28px 20px;border:1px dashed var(--edge);border-radius:12px;text-align:center}.sn-empty strong{font-size:15px}
      @container (max-width:720px){.saynext-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.sn-metric:nth-child(3){border-left:0}.sn-metric:nth-child(n+3){border-top:1px solid var(--edge)}}
      @container (max-width:540px){.sn-page{padding:16px}.sn-head{align-items:flex-start}.sn-pair,.sn-edit{grid-template-columns:1fr;gap:8px}.sn-counts{margin-bottom:20px}.sn-filters button{padding:5px 8px}.sn-rowhead,.sn-rowfoot{padding:10px 12px}.sn-pair{padding:0 12px}.sn-metric{padding:12px}}
    `


    /**
     * @param {any} props 槽位标准属性：useInput / inputActions / sessionId / useSession
     */
