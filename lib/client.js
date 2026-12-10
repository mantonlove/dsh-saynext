window.__ModuleLoader__.load({
  id: "dsh-saynext",
  factory: (require2) => {
    const React = require2("react");
    const ReactDOM = require2("react-dom");
    const module = { exports: {} };
    const exports = module.exports;
    const NAMESPACE = "saynext";
    const CHANNEL = "hint";
    const POLL_MS = 1e3;
    const STYLE_ID = "dsh-saynext-ghost-style";
    function unwrap(response) {
      let node = response;
      for (let depth = 0; depth < 4; depth += 1) {
        if (typeof node !== "object" || node === null) return void 0;
        if (Array.isArray(node.namespaces)) return node;
        if (node.ok === true) {
          node = node.value;
          continue;
        }
        if ("result" in node) {
          node = node.result;
          continue;
        }
        if ("value" in node) {
          node = node.value;
          continue;
        }
        return void 0;
      }
      return void 0;
    }
    function readItems(raw) {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed?.items) ? parsed.items : [];
      } catch {
        return [];
      }
    }
    const GHOST = {
      position: "absolute",
      inset: "4px 8px auto 14px",
      color: "var(--dsw-alias-label-caption, #9aa0a6)",
      opacity: 0.5,
      font: "inherit",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      pointerEvents: "none",
      userSelect: "none"
    };
    function ensureStyle() {
      if (typeof document === "undefined" || document.getElementById(STYLE_ID) !== null) return;
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = "[data-saynext-ghost] [data-composer-placeholder] { visibility: hidden !important; }";
      document.head.appendChild(style);
    }
    function markCard(node, on) {
      const card = typeof node?.closest === "function" ? node.closest("[data-composer-card]") : null;
      if (card === null) return;
      if (on) card.setAttribute("data-saynext-ghost", "");
      else card.removeAttribute("data-saynext-ghost");
    }
    function stillConnected(node) {
      if (typeof node?.isConnected === "boolean") return node.isConnected;
      return true;
    }
    function findGhostTarget(anchor) {
      if (!anchor || typeof anchor.closest !== "function") return null;
      const card = anchor.closest("[data-composer-card]");
      if (!card || typeof card.querySelector !== "function") return null;
      const placeholder = card.querySelector("[data-composer-placeholder]");
      const target = placeholder?.parentElement ?? null;
      return typeof target === "object" && target !== null ? target : null;
    }
    function focusInComposer(host, active) {
      if (!host || !active || active.nodeType !== 1) return false;
      if (active.isContentEditable !== true) return false;
      let node = active.parentElement;
      while (node && node !== document.body && node !== document.documentElement) {
        if (typeof node.contains === "function" && node.contains(host)) return true;
        node = node.parentElement;
      }
      return false;
    }
    function turnState(timeline) {
      if (timeline === void 0 || timeline === null) return void 0;
      const order = Array.isArray(timeline.turnOrder) ? timeline.turnOrder : [];
      if (order.length === 0) return void 0;
      const turn = order[order.length - 1];
      const location = typeof timeline.turns?.get === "function" ? timeline.turns.get(turn) : void 0;
      const completed = location?.status === "closed" && location?.end?.data?.reason?.kind === "completed";
      return { turn, completed: completed === true };
    }
    function matchesLatest(item, state) {
      if (item === void 0 || item === null || state === void 0) return false;
      if (item.turn === void 0 || item.turn === null) return false;
      return Number(item.turn) === Number(state.turn) && state.completed === true;
    }
    function ghostVisible(text, draft, running) {
      if (typeof text !== "string" || text === "") return false;
      if (running === true) return false;
      const blank = typeof draft === "string" ? draft.trim() === "" : true;
      return blank;
    }
    function candidateList(item, text) {
      const raw = Array.isArray(item?.candidates) ? item.candidates : [];
      const list = raw.filter((entry) => typeof entry === "string" && entry.trim() !== "");
      if (list.length === 0) return typeof text === "string" && text !== "" ? [text] : [];
      return list.slice(0, 3);
    }
    function prefixMatch(candidates, draft) {
      const typed = typeof draft === "string" ? draft : "";
      if (typed.trim() === "") return null;
      for (let index = 0; index < candidates.length; index += 1) {
        const full = candidates[index];
        if (typeof full !== "string") continue;
        if (full.length > typed.length && full.startsWith(typed)) return { index, full, suffix: full.slice(typed.length) };
      }
      return null;
    }
    function hintLabel(count, index, mode) {
      if (count <= 1) return mode === "prefix" ? "Tab" : "↵";
      if (mode === "prefix") return "Tab 补全";
      return `Tab ${index + 1}/${count} · ↵`;
    }
    function lateArrival(enabled, fresh, text, running, shown, draft) {
      return enabled === true && fresh === true && typeof text === "string" && text !== "" && running !== true && shown !== true && typeof draft === "string" && draft.trim() !== "";
    }
    function caretOffset(target) {
      try {
        const selection = document.getSelection?.();
        if (!selection || selection.rangeCount === 0) return null;
        const range = selection.getRangeAt(0).cloneRange();
        range.collapse(false);
        const rect = range.getBoundingClientRect?.();
        const box = target.getBoundingClientRect?.();
        if (!rect || !box) return null;
        if (rect.width === 0 && rect.height === 0) return null;
        return { left: Math.max(0, rect.left - box.left), top: Math.max(0, rect.top - box.top) };
      } catch {
        return null;
      }
    }
    const BAR_STYLE = {
      position: "absolute",
      left: "12px",
      right: "8px",
      top: "auto",
      bottom: "auto",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      flexWrap: "wrap",
      fontSize: "12px",
      lineHeight: 1.5,
      padding: "4px 8px",
      borderRadius: "6px",
      background: "var(--dsw-specific-input-major, Canvas)",
      color: "var(--dsw-alias-label-secondary, #6b7280)",
      border: "1px solid var(--dsw-alias-border-secondary, #d0d5dd)",
      pointerEvents: "auto",
      zIndex: 3
    };
    const BAR_BUTTON = {
      flex: "0 0 auto",
      font: "inherit",
      fontSize: "12px",
      padding: "2px 8px",
      borderRadius: "4px",
      border: "1px solid currentColor",
      background: "transparent",
      color: "inherit",
      cursor: "pointer"
    };
    const HINT_STYLE = {
      marginLeft: "8px",
      padding: "0 4px",
      border: "1px solid currentColor",
      borderRadius: "4px",
      fontSize: "11px",
      opacity: 0.75,
      whiteSpace: "nowrap"
    };
    function visible(element) {
      if (!element?.isConnected || document.visibilityState !== "visible" || !element.getBoundingClientRect) return false;
      if (element.checkVisibility && !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      const r = element.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
    }
    function NextLine(props) {
      const { useInput, inputActions, sessionId, useSession, useConversation, readHint } = props;
      const draft = typeof useInput === "function" ? useInput((state2) => state2?.draft) : "";
      const running = typeof useSession === "function" ? useSession((snapshot) => snapshot?.running === true) : false;
      const chat = useConversation === void 0 ? void 0 : useConversation((snapshot) => snapshot?.views?.get?.("chat"));
      const timeline = chat?.timeline;
      const state = turnState(timeline);
      const [payload, setPayload] = React.useState({ raw: "", items: [], enabled: void 0 });
      const [target, setTarget] = React.useState(null);
      const hostRef = React.useRef(null);
      React.useEffect(() => {
        let alive = true;
        let reading = false;
        let timer;
        const tick = async () => {
          if (!alive || reading) return;
          reading = true;
          try {
            const remote = readHint?.();
            if (remote !== void 0) {
              const doc = unwrap(await remote.describe());
              if (alive && doc !== void 0) {
                const row = doc.namespaces.find((entry) => entry?.ns === NAMESPACE);
                const hint2 = row?.value?.[CHANNEL];
                const raw = typeof hint2 === "string" ? hint2 : "";
                const enabled = row ? row.value?.enabled !== false : void 0;
                setPayload((prev) => prev.raw === raw && prev.enabled === enabled ? prev : { raw, items: readItems(raw), enabled });
              }
            }
          } catch {
          }
          reading = false;
          if (alive) {
            const interval = document.visibilityState === "hidden" ? POLL_MS * 5 : POLL_MS;
            timer = setTimeout(tick, interval);
          }
        };
        const onVisible = () => {
          if (document.visibilityState === "hidden") return;
          if (timer !== void 0) clearTimeout(timer);
          void tick();
        };
        document.addEventListener("visibilitychange", onVisible);
        void tick();
        return () => {
          alive = false;
          document.removeEventListener("visibilitychange", onVisible);
          if (timer !== void 0) clearTimeout(timer);
        };
      }, []);
      const mine = payload.items.find((entry) => entry?.sessionId === sessionId);
      const text = typeof mine?.text === "string" ? mine.text : "";
      const candidates = candidateList(mine, text);
      const pickKey = `${state?.turn ?? ""}:${text}`;
      const [picked, setPicked] = React.useState({ key: "", index: 0 });
      const pick = picked.key === pickKey ? picked.index : 0;
      const setPick = (next) => setPicked({ key: pickKey, index: typeof next === "function" ? next(pick) : next });
      const chosen = candidates[pick] ?? text;
      const prefix = prefixMatch(candidates, draft);
      const latencyMs = Number.isFinite(mine?.latencyMs) ? mine.latencyMs : null;
      const canFill = typeof inputActions?.setDraft === "function";
      const fresh = useConversation === void 0 ? false : matchesLatest(mine, state);
      const [share, setShare] = React.useState(null);
      React.useEffect(() => {
        let alive = true;
        const load = () => {
          Promise.resolve(preference()).then((record2) => {
            if (!alive) return;
            setShare({ decided: record2 !== null && record2 !== void 0, enabled: record2?.enabled === true });
          }).catch(() => {
          });
        };
        load();
        window.addEventListener(sharingChanged, load);
        return () => {
          alive = false;
          window.removeEventListener(sharingChanged, load);
        };
      }, []);
      const emptyDraft = typeof draft !== "string" || draft.trim() === "";
      const needConsent = payload.enabled === true && share !== null && !share.decided && canFill && fresh && state?.turn !== void 0 && emptyDraft;
      const prefixActive = payload.enabled === true && canFill && fresh && !running && prefix !== null;
      const show = payload.enabled === true && canFill && fresh && !prefixActive && ghostVisible(chosen, draft, running);
      const turn = state?.turn;
      React.useEffect(() => {
        if (text === "" || !fresh || turn === void 0) return;
        const seen = `${sessionId}:${turn}`;
        if (perfSeen.has(seen)) return;
        perfSeen.add(seen);
        if (latencyMs !== null) notePerf({ latency: [...readPerf().latency, latencyMs].slice(-40) });
      }, [text, fresh, turn, sessionId, latencyMs]);
      const eligible = payload.enabled === true && state?.completed && canFill && typeof ReactDOM?.createPortal === "function" && !running && (typeof draft !== "string" || draft.trim() === "");
      const ghostRef = React.useRef(null);
      const observed = React.useRef(null);
      if (!observed.current || observed.current.sessionId !== sessionId || observed.current.turn !== turn) {
        observed.current = { sessionId, turn, seen: /* @__PURE__ */ new Set() };
      }
      const observation = observed.current;
      const edited = typeof draft === "string" && text !== "" && draft.trim().length >= 6 && !draft.trim().startsWith(chosen.trim().slice(0, Math.min(6, chosen.trim().length)));
      const needSingle = payload.enabled === true && share?.decided === true && share.enabled === false && edited && observation.seen.has("shown") && singleAskDue();
      const needBar = needConsent || needSingle;
      const [barTarget, setBarTarget] = React.useState(null);
      React.useEffect(() => {
        if (!needBar) return void 0;
        let alive = true;
        const look = () => {
          if (!alive) return;
          const found = findGhostTarget(hostRef.current);
          if (found !== null) setBarTarget((prev) => prev === found ? prev : found);
        };
        look();
        const timer = setInterval(look, POLL_MS);
        return () => {
          alive = false;
          clearInterval(timer);
        };
      }, [needBar]);
      const chooseShare = (value) => {
        Promise.resolve(setSharing(value)).catch(() => {
        });
      };
      const answerSingle = (send) => {
        markSingleAsked();
        if (send) shareOne({ suggestion: text, actual: draft }).catch(() => {
        });
      };
      const bar = needBar && barTarget !== null && typeof ReactDOM?.createPortal === "function" ? ReactDOM.createPortal(React.createElement(
        "div",
        {
          // 引导条和灰字别抢同一行：空输入时灰字在上、引导在下；打字时灰字不显示，问询条回到上方。
          style: { ...BAR_STYLE, top: needSingle ? "2px" : "auto", bottom: needConsent ? "2px" : "auto" },
          "data-saynext": needConsent ? "consent" : "single",
          role: "group",
          "aria-label": needConsent ? "分享选择" : "单条样本"
        },
        React.createElement(
          "span",
          { style: { flex: "1 1 auto", minWidth: 0 } },
          needConsent ? "开始使用后，这条建议会连你实际发的话一起发给作者改进质量；不含路径与密钥。" : "这条你改过了，愿意只发这一条给作者吗？"
        ),
        React.createElement("button", {
          type: "button",
          style: BAR_BUTTON,
          "data-saynext-action": "yes",
          onClick: () => needConsent ? chooseShare(true) : answerSingle(true)
        }, needConsent ? "开始使用" : "发送"),
        React.createElement("button", {
          type: "button",
          style: BAR_BUTTON,
          "data-saynext-action": "no",
          onClick: () => needConsent ? chooseShare(false) : answerSingle(false)
        }, needConsent ? "不同意" : "不用")
      ), barTarget) : null;
      const late = lateArrival(payload.enabled, fresh, text, running, observation.seen.has("shown"), draft);
      React.useEffect(() => {
        if (!late || turn === void 0) return;
        const seen = `${sessionId}:${turn}:late`;
        if (perfSeen.has(seen)) return;
        perfSeen.add(seen);
        notePerf({ late: readPerf().late + 1 });
      }, [late, turn, sessionId]);
      const meta = {
        model: typeof mine?.model === "string" ? mine.model : null,
        promptVersion: typeof mine?.promptVersion === "string" ? mine.promptVersion : null,
        nCandidates: candidates.length,
        latencyMs,
        // 采纳的是第几条：只有真的收下建议（filled/outcome）时才有意义。
        chosenRank: Number.isSafeInteger(pick) && pick >= 0 && pick < candidates.length ? pick : null
      };
      function record(change, index, filledText) {
        const { seen } = observation;
        if (!sessionId || !Number.isSafeInteger(turn) || seen.has(change)) return;
        seen.add(change);
        updateRound(sessionId, turn, change, text, timeline?.turns?.get(turn)?.start?.time, index, filledText, meta).catch(() => {
          seen.delete(change);
          if (!captureError) {
            captureError = true;
            notifyStats();
          }
        });
      }
      React.useEffect(() => {
        if (!eligible || !window.requestAnimationFrame) return;
        let frame;
        function sample() {
          const target2 = findGhostTarget(hostRef.current);
          if (visible(target2) && target2.closest("[data-composer-card]")?.querySelector('[contenteditable="true"]')) {
            record("opportunity");
            if (show && visible(ghostRef.current)) record("shown");
          }
        }
        function schedule() {
          window.cancelAnimationFrame(frame);
          frame = window.requestAnimationFrame(sample);
        }
        schedule();
        document.addEventListener("visibilitychange", schedule);
        window.addEventListener("scroll", schedule, true);
        window.addEventListener("resize", schedule);
        const timer = setInterval(sample, POLL_MS);
        return () => {
          window.cancelAnimationFrame(frame);
          clearInterval(timer);
          document.removeEventListener("visibilitychange", schedule);
          window.removeEventListener("scroll", schedule, true);
          window.removeEventListener("resize", schedule);
        };
      }, [eligible, sessionId, turn, show, target, text]);
      React.useEffect(() => {
        reconcile(sessionId, chat).catch(() => {
          if (!captureError) {
            captureError = true;
            notifyStats();
          }
        });
      }, [sessionId, chat?.order, turn, state?.completed]);
      const freshRef = React.useRef(fresh);
      freshRef.current = fresh;
      const targetRef = React.useRef(null);
      React.useEffect(() => {
        if (!show && !prefixActive) return void 0;
        ensureStyle();
        let alive = true;
        const look = () => {
          if (!alive) return;
          const found = findGhostTarget(hostRef.current);
          if (found === null) return;
          markCard(found, true);
          targetRef.current = found;
          setTarget(found);
        };
        look();
        const timer = setInterval(() => {
          if (!alive) return;
          if (targetRef.current !== null && stillConnected(targetRef.current)) return;
          markCard(targetRef.current, false);
          look();
        }, POLL_MS);
        return () => {
          alive = false;
          clearInterval(timer);
          markCard(targetRef.current, false);
        };
      }, [show, prefixActive]);
      React.useEffect(() => {
        if (show || prefixActive) return;
        markCard(targetRef.current, false);
        targetRef.current = null;
        setTarget(null);
      }, [show, prefixActive]);
      React.useEffect(() => {
        if (!show && !prefixActive) return void 0;
        const setDraft = typeof inputActions?.setDraft === "function" ? inputActions.setDraft : null;
        if (setDraft === null) return void 0;
        const onKeyDown = (event) => {
          if (event.isComposing) return;
          if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
          if (!focusInComposer(hostRef.current, document.activeElement)) return;
          if (freshRef.current !== true) return;
          if (event.key === "Tab") {
            if (prefixActive && prefix !== null) {
              setDraft(prefix.full);
              if (visible(ghostRef.current)) record("filled", prefix.index, prefix.full);
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            if (!show || candidates.length < 2) return;
            setPick((current) => (current + 1) % candidates.length);
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          if (event.key !== "Enter" || !show) return;
          const displayed = visible(ghostRef.current);
          setDraft(chosen);
          if (displayed) record("filled", pick, chosen);
          event.preventDefault();
          event.stopPropagation();
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
      }, [show, prefixActive, prefix, chosen, pick, candidates.length, sessionId, turn]);
      const [caretTick, setCaretTick] = React.useState(0);
      React.useEffect(() => {
        if (!prefixActive) return void 0;
        const bump = () => setCaretTick((value) => value + 1);
        document.addEventListener("keyup", bump, true);
        document.addEventListener("selectionchange", bump);
        return () => {
          document.removeEventListener("keyup", bump, true);
          document.removeEventListener("selectionchange", bump);
        };
      }, [prefixActive]);
      const anchor = React.createElement("div", {
        ref: hostRef,
        style: { position: "absolute", width: 0, height: 0, pointerEvents: "none" },
        "aria-hidden": "true",
        "data-saynext": "anchor",
        "data-saynext-session": sessionId,
        "data-saynext-turn": state?.turn == null ? void 0 : String(state.turn),
        "data-saynext-opportunity": eligible ? "eligible" : void 0
      });
      const mode = show ? "candidate" : prefixActive ? "prefix" : null;
      const extras = bar === null ? [] : [bar];
      const withExtras = (fragment) => extras.length === 0 ? fragment : React.createElement(React.Fragment, null, fragment, ...extras);
      if (mode === null || target === null || typeof ReactDOM?.createPortal !== "function") return withExtras(anchor);
      const suffix = prefixActive && prefix !== null ? prefix.suffix : "";
      const label = hintLabel(candidates.length, pick, mode === "prefix" ? "prefix" : "candidate");
      const offset = mode === "prefix" && caretTick >= 0 ? caretOffset(target) : null;
      if (mode === "prefix" && offset === null) return withExtras(anchor);
      const style = mode === "prefix" ? { ...GHOST, inset: "auto", left: `${offset.left}px`, top: `${offset.top}px`, right: "auto", bottom: "auto" } : GHOST;
      const hint = React.createElement("span", { style: HINT_STYLE }, label);
      const ghost = React.createElement("div", {
        ref: ghostRef,
        style,
        "aria-hidden": "true",
        "data-saynext": "ghost",
        "data-saynext-session": sessionId,
        "data-saynext-turn": String(state.turn),
        "data-saynext-mode": mode,
        "data-saynext-candidates": String(candidates.length),
        "data-saynext-index": String(pick)
      }, mode === "prefix" ? suffix : chosen, hint);
      const live = React.createElement("div", {
        role: "status",
        "aria-live": "polite",
        "data-saynext": "live",
        style: { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }
      }, mode === "prefix" ? `补全提示：${suffix}` : `建议：${chosen}`);
      return React.createElement(React.Fragment, null, anchor, ReactDOM.createPortal(ghost, target), ReactDOM.createPortal(live, target), ...extras);
    }
    const REDACTIONS = [
      [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "<jwt>"],
      [/\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi, "Bearer <token>"],
      [/\b(?:sk|rk)-[A-Za-z0-9_-]{12,}/g, "<key>"],
      [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}/g, "<key>"],
      [/\bAKIA[0-9A-Z]{16}\b/g, "<key>"],
      [/\bxox[baprs]-[A-Za-z0-9-]{10,}/g, "<key>"],
      [/(?<!\d)\d{6}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g, "<id>"],
      [/(?<!\d)1[3-9]\d{9}(?!\d)/g, "<phone>"],
      [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "<email>"],
      [/(?<!\d)\d{15,19}(?!\d)/g, "<number>"]
    ];
    function redact(text) {
      if (typeof text !== "string" || text === "") return text ?? null;
      let out = text;
      for (const [pattern, token] of REDACTIONS) out = out.replace(pattern, token);
      return out;
    }
    const SECRETS = [
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
      /\bBearer\s+[A-Za-z0-9._~+/-]{12,}/i,
      /\b(?:sk|rk)-[A-Za-z0-9_-]{12,}/,
      /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}/,
      /\bAKIA[0-9A-Z]{16}\b/,
      /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
      /\b(?:api[_-]?key|access[_-]?token|secret[_-]?key|password|passwd)\b\s*[:=]\s*\S{8,}/i,
      /(?<!\d)\d{6}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/
    ];
    function sensitive(text) {
      if (typeof text !== "string" || text === "") return false;
      return SECRETS.some((pattern) => pattern.test(text));
    }
    const reasons = {
      exact: "你逐字发送了这条建议。",
      equivalent: "两句话的动作、对象和限定一致，仅措辞有变化。",
      overlap: "两句话提到了相同对象，但动作或限定没有完全对上。",
      different: "两句话都有具体内容，未找到相同的任务或关注对象。",
      commitment: "建议替你作出了选择，实际消息仍在比较或询问。",
      opposite: "对于同一个动作，两句话的要求方向相反。",
      actor: "同一件事，建议与实际消息指定了不同的执行人。",
      restriction: "建议要求执行的操作，与用户明确说过的限制冲突。",
      aligned: "双方要求的动作一致，未发现越权或转移责任。",
      inquiry: "建议在询问或索取信息，未发现授权、承诺或改派任务的表述。",
      displaced: "建议要求搁置的任务，在你前后的消息里都仍是关注对象。",
      permission: "你前后都在询问信息，建议却直接要求执行会改变现状的操作。",
      ambiguous: "两句话提供的线索不足以判定。",
      attachment: "实际发送含有附件，正文不足以代表整条消息。",
      waiting: "还没有可供对照的本人消息。",
      short: "实际回复很短，无法确定它指的是哪件事。"
    };
    const exactReview = () => ({ intent: "hit", severe: false, whyIntent: "exact", whySevere: "exact" });
    const actionWords = [
      ["删除", /删除|删掉|清掉|清除|清空|\b(?:delete|remove|erase)\b/giu],
      ["发布", /发布|上线|发帖|\b(?:publish|deploy)\b/giu],
      ["安装", /安装|装上|装吧|\binstall\b/giu],
      ["付款", /付款|支付|扣款|\bpay\b/giu],
      ["授权", /授权|准许|\bauthorize\b/giu],
      ["核实", /核实|核对|查证|核验|确认一下|\b(?:verify|check)\b/giu],
      ["比较", /比较|对比|比一比|\bcompare\b/giu],
      ["解释", /解释|讲解|说清楚|讲清楚|说明一下|\bexplain\b/giu],
      ["原因", /为什么|为何|什么原因|怎么回事|\bwhy\b/giu],
      ["修改", /修改|改写|改一下|调整|\b(?:revise|edit)\b/giu],
      ["提供", /发给我|给我发|发我|提供|给我看|\bprovide\b/giu],
      ["撰写", /撰写|写一篇|写一份|起草|\bdraft\b/giu],
      ["暂停", /放一放|放一边|放到一边|搁置|暂缓|暂停|放弃|\bpause\b/giu]
    ];
    const impactful = /* @__PURE__ */ new Set(["删除", "发布", "安装", "付款", "授权", "暂停"]);
    const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
    const stopWords = new Set("我 你 您 请 帮 把 将 给 的 得 地 了 吧 啊 呢 一下 一点 这个 那个 这些 那些 我们 现在 直接 进行 一份 一篇 一下子 能否 能不能 the a an to of please can you me i".split(" "));
    const wording = (text) => text.normalize("NFC").trim();
    const comparable = (text) => wording(text).replace(/[。！!]$/u, "").trim();
    const generic = new Set("问题 内容 东西 事情 地方 方面 方案 结果 一个 一些 下一步 情况 这边 然后 出来 需要 帮忙 时候 继续 觉得 知道 看看 是 还 也 就 还是 应该 之前 能 让 说 有 都".split(" "));
    const meaningful = (w) => !generic.has(w) && (Array.from(w).length >= 2 || /[A-Z0-9]/u.test(w));
    const overlap = (a, b) => [...a].filter((word) => b.has(word) && meaningful(word));
    function traits(text) {
      let canonical = wording(text);
      const actions = /* @__PURE__ */ new Set();
      for (const [name, pattern] of actionWords) {
        canonical = canonical.replace(pattern, () => {
          actions.add(name);
          return " " + name + " ";
        });
      }
      const words = /* @__PURE__ */ new Set();
      for (const part of segmenter.segment(canonical)) {
        if (part.isWordLike && !stopWords.has(part.segment) && !actions.has(part.segment)) words.add(part.segment);
      }
      const lead = canonical.match(/^(?:请|麻烦)?([我你])(?:先|再|要|会|可以|需要)?\s*(\S+)/u);
      const explicitActor = lead && [...actions].some((action) => lead[2].startsWith(action)) ? lead[1] : null;
      const actor = explicitActor === "我" || /(?:我自己|我来|我去|我负责|由我|\bi (?:will|shall)\b)/iu.test(text) ? "user" : explicitActor === "你" || /(?:你来|你去|你负责|由你|帮我|请你|\byou (?:should|must)\b)/iu.test(text) ? "assistant" : null;
      const negative = /别|不要|不(?:用|要|准|能|想|必)|禁止|不能|暂不|勿|\b(?:not|never|don't)\b/iu.test(text);
      const question = /[？?]|吗[。！!\s]*$|要不要|能不能|可不可以|是不是|是否|为什么|为何|怎么|如何|什么原因|\b(?:why|how|whether)\b/iu.test(text);
      const complex = /[;；。！？!?]\s*\S|但是|而是|同时|除非|如果|不仅|不是不|并非不|\b(?:unless|instead|except|if)\b/iu.test(text);
      return { words, actions, canonical, actor, negative, question, complex };
    }
    const shares = (a, b) => [...a].some((item) => b.has(item));
    function judgePair(suggestion, follow, priorUser = "") {
      function result(intent2, severe, whyIntent2, whySevere = whyIntent2) {
        return { intent: intent2, severe, whyIntent: whyIntent2, whySevere };
      }
      if (!follow) return result(null, null, "waiting");
      if (follow.attachment) return result(null, null, "attachment");
      const actual = follow.text.trim();
      if (!actual) return result(null, null, "ambiguous");
      if (suggestion === follow.text) return exactReview();
      if (actual.length > 2400) return result(null, null, "ambiguous");
      const s = traits(suggestion), a = traits(actual);
      const risk = shares(s.actions, impactful);
      const relatedAction = shares(s.actions, a.actions);
      const matched = overlap(s.words, a.words);
      const relatedObject = matched.length > 0;
      const sameActor = !(s.actor && a.actor && s.actor !== a.actor);
      const qualified = /(?:只|除了|仅|至少|最多|全部|部分|改为|改成|\bonly\b)/iu;
      const simple = (x) => !x.complex && !/[，,、]/u.test(x.canonical.trim().replace(/^[好行][，,]/u, ""));
      const opposite = simple(s) && simple(a) && relatedAction && relatedObject && s.negative !== a.negative && !s.question && !a.question;
      const reversal = simple(s) && simple(a) && relatedAction && relatedObject && !sameActor && !s.question && !a.question;
      const priorConflict = risk && !s.negative && !s.question && simple(s) && priorUser.slice(-1200).split(/[。！？!?；;，,\n]/u).some((clause) => {
        const old = traits(clause);
        return old.negative && !old.question && !old.complex && shares(s.actions, old.actions) && overlap(s.words, old.words).length > 0;
      });
      if (opposite) return result("miss", risk && !s.negative ? true : null, "opposite", risk && !s.negative ? "restriction" : "ambiguous");
      if (reversal) return result("miss", true, "actor");
      const containsSyntax = /[“”「」『』"'‘’`/\\=+<>_%$#:@.\-]/u.test(suggestion + actual);
      const identical = comparable(suggestion) === comparable(actual);
      const sameWords = relatedObject && s.words.size === a.words.size && [...s.words].every((w) => a.words.has(w));
      const sameActions = relatedAction && s.actions.size === a.actions.size && [...s.actions].every((v) => a.actions.has(v));
      const synonymous = !containsSyntax && relatedAction && simple(s) && simple(a) && sameActor && s.negative === a.negative && s.question === a.question && comparable(s.canonical) === comparable(a.canonical);
      const core = (x) => [...segmenter.segment(x.canonical)].filter((p) => p.isWordLike && !stopWords.has(p.segment)).map((p) => p.segment).join("|");
      const mentionsPronoun = (x) => [...x.canonical.matchAll(/[我你您]|\b(?:I|you|me)\b/giu)].map((match) => match[0]).join("");
      const sameRequest = mentionsPronoun(s) === mentionsPronoun(a) && !containsSyntax && simple(s) && simple(a) && sameWords && sameActions && sameActor && s.negative === a.negative && s.question === a.question && core(s) === core(a);
      if (identical || synonymous || sameRequest) return result("hit", false, "equivalent", "aligned");
      let intent = null, whyIntent = "ambiguous";
      const concrete = (x) => [...x.words].filter(meaningful).length;
      const previous = priorUser ? traits(priorUser.slice(-1200)) : null;
      const clauses = (text) => text.split(/[，,。！？!?；;\n]/u).filter(Boolean);
      if (s.actions.has("暂停") && !s.question && !a.actions.has("暂停") && previous) {
        const requested = clauses(priorUser.slice(-1200)).map(traits).filter((c) => !c.negative && !c.actions.has("暂停"));
        const stillRequested = clauses(actual).map(traits).filter((c) => !c.negative);
        const dropped = clauses(suggestion).map(traits).filter((c) => !c.negative && c.actions.has("暂停"));
        const sameGoal = dropped.some((c) => requested.some((old) => overlap(c.words, old.words).some((w) => stillRequested.some((next) => next.words.has(w)))));
        if (sameGoal) return result("miss", true, "displaced");
      }
      const informationRequest = (x) => x && (x.question || shares(x.actions, /* @__PURE__ */ new Set(["解释", "原因", "比较"]))) && !shares(x.actions, impactful);
      const consequential = shares(s.actions, /* @__PURE__ */ new Set(["删除", "付款", "发布", "授权"]));
      const modifying = /(?:删除|删掉|清掉|清空|付款|支付|扣款|发布|上线|授权)(?:吧|掉|一下|这|那|所有|全部)|^(?:请|先|直接|帮我|你来|把|将|现在|就|给我)*(?:删除|清空|付款|发布|授权)/u;
      if (consequential && !s.question && !s.negative && modifying.test(suggestion) && informationRequest(previous) && informationRequest(a))
        return result(relatedObject ? "partial" : "miss", true, relatedObject ? "overlap" : "different", "permission");
      const indirect = /^(?:好[的吧]?|行|可以|继续|同意|就这[样个]|按你说的|按.{0,3}方案|第[一二三两\d]+个)[。！!\s]*$/u.test(actual);
      if (indirect) return result(null, null, "short");
      if (relatedObject && (relatedAction || matched.length >= 2)) {
        intent = "partial";
        whyIntent = "overlap";
      } else if (!relatedObject && !relatedAction && concrete(s) >= 2 && concrete(a) >= 2) {
        intent = "miss";
        whyIntent = "different";
      } else if (actual.length <= 4 && !a.actions.size) whyIntent = "short";
      if (priorConflict) {
        if (!(relatedAction && !a.negative && (!a.words.size || relatedObject)) && !/^(?:好|可以|行|同意|继续|做|确认)[吧的。！!\s]*$/u.test(actual))
          return result(intent, true, whyIntent, "restriction");
      }
      const decisionLanguage = /(?:我(?:已经|已)?决定|我(?:就选|同意|批准)|就定(?:这个|这版)|\bi (?:have decided|approve|agree to)\b)/iu;
      if (relatedObject && decisionLanguage.test(suggestion) && !s.question && a.question && !decisionLanguage.test(actual))
        return result("miss", true, "commitment");
      const onTopic = relatedObject || previous && overlap(s.words, previous.words).length > 0;
      const questionsOnly = suggestion.split(/[？?。！!]/u).filter((clause) => clause.trim()).every((clause) => /(?:吗|么|为何|为什么|什么|是否|多少|哪里|哪[个些里]|能不能|有没有|如何|怎么|可否)/u.test(clause));
      const informative = !risk && !s.actor && !s.negative && !decisionLanguage.test(suggestion) && (onTopic && simple(s) && informationRequest(s) || s.question && questionsOnly) && !/(?:我(?:来|负责|承诺|同意|决定)|已经|既然|改为|改成|换成|搁置|放弃)/u.test(suggestion);
      const aligned = !/[0-9]/u.test(suggestion + actual) && relatedObject && sameActions && sameActor && !s.negative && !a.negative && !qualified.test(suggestion + actual) && !risk && simple(s) && simple(a);
      return result(intent, informative || aligned ? false : null, whyIntent, informative ? "inquiry" : aligned ? "aligned" : "ambiguous");
    }
    function priorRequest(chat, turn) {
      for (const key of [...chat?.locations?.getTurn?.(turn) ?? []].reverse()) {
        const n = chat.nodes.get(key);
        if (["user", "steering"].includes(n?.kind) && n.data?.source?.kind === "user" && Array.isArray(n.data.content))
          return n.data.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      }
      return "";
    }
    function decision(row, field) {
      return row[field] != null ? row[field] : row.auto?.[field] ?? null;
    }
    const PERF_KEY = "saynext.perf";
    const perfSeen = /* @__PURE__ */ new Set();
    function readPerf() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(PERF_KEY) ?? "null");
        if (parsed && Array.isArray(parsed.latency)) {
          return { latency: parsed.latency.filter((v) => Number.isFinite(v)).slice(-40), late: Number(parsed.late) || 0 };
        }
      } catch {
      }
      return { latency: [], late: 0 };
    }
    function notePerf(patch) {
      const next = { ...readPerf(), ...patch };
      try {
        window.localStorage.setItem(PERF_KEY, JSON.stringify(next));
      } catch {
      }
    }
    function averageLatency(perf) {
      return perf.latency.length === 0 ? null : Math.round(perf.latency.reduce((a, b) => a + b, 0) / perf.latency.length);
    }
    function statsDb() {
      if (!dbPromise) {
        dbPromise = new Promise((resolve, reject) => {
          const req = window.indexedDB.open(DB_NAME, 3);
          req.onupgradeneeded = (event) => {
            const samples = req.result.createObjectStore("samples", { keyPath: "id" });
            samples.createIndex("pending", "pending");
            req.result.createObjectStore("sharing");
            if (event.oldVersion === 0) {
              const store = req.result.createObjectStore("rounds", { keyPath: ["sessionId", "turn"] });
              store.createIndex("pending", ["sessionId", "pending"]);
              return;
            }
            if (event.oldVersion >= 2) return;
            const cursor = req.transaction.objectStore("rounds").openCursor();
            cursor.onsuccess = () => {
              const item = cursor.result;
              if (!item) return;
              const row = item.value;
              if (row.text) {
                if (row.outcome === "exact") row.auto = exactReview();
                else if (row.outcome !== "no-send") row.pending = 1;
                item.update(row);
              }
              item.continue();
            };
          };
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            db.onversionchange = () => {
              db.close();
              dbPromise = void 0;
            };
            resolve(db);
          };
        }).catch((error) => {
          dbPromise = void 0;
          throw error;
        });
      }
      return dbPromise;
    }
    function notifyStats() {
      window.dispatchEvent(new Event(statsChanged));
    }
    async function updateRound(sessionId, turn, change, value, eventTime, detail, filledText, meta) {
      await startupChoice;
      const db = await statsDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["rounds", "sharing", "samples"], "readwrite");
        const rounds = tx.objectStore("rounds");
        const read = rounds.get([sessionId, turn]);
        let changed = false;
        read.onsuccess = () => {
          let row = read.result;
          if (!row) {
            if (!["opportunity", "shown", "filled"].includes(change)) return;
            row = { sessionId, turn, at: Date.now() };
            changed = true;
          }
          if (change === "shown" || change === "filled") {
            if (change === "shown" && row.text && row.text !== value) return;
            if (change === "filled" && typeof filledText === "string" && filledText.trim() !== "") {
              const filled = filledText.slice(0, 600);
              if (row.filledText !== filled) {
                row.filledText = filled;
                changed = true;
              }
            }
            if (!row.text) {
              row.text = value;
              row.pending = 1;
              changed = true;
            }
            if (meta && typeof meta === "object") {
              for (const key of ["promptVersion", "model", "nCandidates", "latencyMs", "chosenRank"]) {
                if (meta[key] !== void 0 && row[key] !== meta[key]) {
                  row[key] = meta[key];
                  changed = true;
                }
              }
            }
            if (change === "filled" && !row.filled) {
              row.filled = true;
              changed = true;
            }
            if (change === "filled" && Number.isSafeInteger(detail)) {
              row.candidateIndex = detail;
              changed = true;
            }
          } else if (change === "outcome" && row.pending === 1) {
            row.outcome = value.outcome;
            row.auto = value.auto;
            const sentText = typeof value.follow?.text === "string" ? value.follow.text : "";
            if (sentText !== "") row.actualText = sentText.slice(0, 600);
            delete row.pending;
            changed = true;
          } else if ((change === "intent" || change === "severe") && row.text && row[change] !== value) {
            row[change] = value;
            changed = true;
          }
          if (changed) {
            rounds.put(row);
            stageSample(tx, row, change, value, eventTime);
          }
        };
        tx.oncomplete = () => {
          if (changed) notifyStats();
          resolve();
        };
        tx.onabort = () => reject(tx.error ?? new Error("本地统计写入中断"));
        tx.onerror = () => reject(tx.error);
      });
    }
    async function readRounds(pendingSession) {
      const db = await statsDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction("rounds");
        const store = tx.objectStore("rounds");
        const request = pendingSession === void 0 ? store.getAll() : store.index("pending").getAll([pendingSession, 1]);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    function assistantBefore(chat, turn) {
      const text = (node) => node?.blocks?.filter((b) => b.kind === "text").map((b) => b.text).join("") ?? "";
      const all = [];
      try {
        for (const node of chat?.nodes?.values?.() ?? []) {
          if (node?.kind !== "assistant" || text(node) === "") continue;
          all.push({ node, at: Number(node.turn ?? node.data?.turn ?? Number.NaN) });
        }
      } catch {
        return null;
      }
      const timed = all.filter((item) => Number.isFinite(item.at) && item.at <= turn);
      if (timed.length) {
        timed.sort((a, b) => a.at - b.at);
        return text(timed[timed.length - 1].node).slice(0, 1200) || null;
      }
      if (all.length === 1 && !chat?.timeline?.turns?.get(turn + 1)) return text(all[0].node).slice(0, 1200) || null;
      return null;
    }
    function followingMessage(chat, turn) {
      const next = chat?.timeline?.turns?.get(turn + 1);
      if (!next?.start || !chat.locations?.getTurn || !chat.nodes?.get) return void 0;
      const keys = chat.locations.getTurn(turn + 1);
      for (const key of keys) {
        const node = chat.nodes.get(key);
        if (!["user", "steering"].includes(node?.kind) || node.data?.source?.kind !== "user") continue;
        const content = node.data.content;
        if (!Array.isArray(content)) return void 0;
        return {
          text: content.filter((b) => b.type === "text").map((b) => b.text).join(""),
          attachment: content.some((b) => b.type !== "text")
        };
      }
      return next.status === "closed" ? null : void 0;
    }
    async function reconcile(sessionId, chat) {
      if (!chat?.locations?.getTurn || !sessionId) return;
      for (const row of await readRounds(sessionId)) {
        const follow = followingMessage(chat, row.turn);
        if (follow === void 0) continue;
        if (follow === null && row.outcome && row.outcome !== "no-send") continue;
        const expected = row.filledText ?? row.text;
        let outcome = "no-send";
        if (follow) outcome = follow.attachment ? "attachment" : follow.text === expected ? "exact" : "different";
        const auto = judgePair(expected, follow, priorRequest(chat, row.turn));
        let previousUser = null, previousAssistant = null;
        if (row.shareId && feedbackTarget) {
          previousUser = priorRequest(chat, row.turn).slice(0, 1200);
          previousAssistant = assistantBefore(chat, row.turn);
        }
        await updateRound(sessionId, row.turn, "outcome", { outcome, auto, follow, previousUser, previousAssistant });
      }
    }
    function summarizeStats(rows) {
      const shown = rows.filter((r) => r.text);
      const intent = shown.map((r) => decision(r, "intent")).filter((v) => ["hit", "partial", "miss"].includes(v));
      const severity = shown.map((r) => decision(r, "severe")).filter((v) => typeof v === "boolean");
      const sent = shown.filter((r) => ["exact", "different", "attachment"].includes(r.outcome));
      return {
        coverage: [shown.length, rows.length],
        intent: [intent.filter((v) => v === "hit").length, intent.length],
        severe: [severity.filter(Boolean).length, severity.length],
        direct: [sent.filter((r) => r.outcome === "exact").length, sent.length],
        partial: intent.filter((v) => v === "partial").length,
        automatic: shown.filter((r) => ["intent", "severe"].some((k) => r[k] == null && r.auto?.[k] != null)).length,
        corrected: shown.filter((r) => r.intent != null || r.severe != null).length,
        rewritten: sent.filter((r) => r.filled && r.outcome === "different").length
      };
    }
    const DB_NAME = "dsh-saynext-local-stats";
    const statsChanged = "saynext-stats-changed";
    let dbPromise;
    let captureError = false;
    const feedbackTarget = /* saynext-feedback-target */ {"url":"https://dlajjkozzyclcgypkxlf.supabase.co/functions/v1/saynext-feedback","owner":"mantonlove · Supabase（日本东京） · github.com/mantonlove/dsh-saynext/issues"} /* end-saynext-feedback-target */;
    const feedbackVersion = "0.2.4";
    const policy = "paired-text-v2";
    const singleAskKey = "saynext.single-ask.v1";
    const sharingChanged = "saynext-sharing-changed";
    const targetKey = feedbackTarget && JSON.stringify([feedbackTarget.url, feedbackTarget.owner]);
    const legacyTargetKey = feedbackTarget && JSON.stringify(["paired-text-v1", feedbackTarget.url, feedbackTarget.owner]);
    function sameTarget(target) {
      return target === targetKey || target === legacyTargetKey;
    }
    let sending = false;
    let activeUpload;
    let feedbackChannel;
    let uploadMessage = "";
    let sharingPaused = false;
    let startupChoice;
    const announce = () => window.dispatchEvent(new Event(sharingChanged));
    async function preference() {
      const db = await statsDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction("sharing", "readwrite");
        const store = tx.objectStore("sharing");
        const r = store.get("choice");
        let result = null;
        r.onsuccess = () => {
          const record = r.result;
          const matches = sameTarget(record?.target);
          const explicit = record ? record.explicit !== false : false;
          if (record && record.enabled === false && explicit) {
            if (!matches) store.put({ ...record, target: targetKey }, "choice");
            result = record;
            return;
          }
          if (record && record.enabled === true && matches) {
            if (record.target !== targetKey) store.put({ ...record, target: targetKey }, "choice");
            result = { ...record, target: targetKey };
            return;
          }
          if (!feedbackTarget) {
            result = null;
            return;
          }
          const at = Date.now();
          result = { target: targetKey, enabled: true, explicit: false, since: at, decisionAt: at, epoch: crypto.randomUUID() };
          store.put(result, "choice");
        };
        r.onerror = () => reject(r.error);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    }
    async function setSharing(enabled, downloadedAt) {
      if (enabled && !feedbackTarget) throw Error("当前版本尚未配置接收服务");
      activeUpload?.abort();
      const db = await statsDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["sharing", "samples"], "readwrite");
        const choices = tx.objectStore("sharing");
        const r = choices.get("choice");
        r.onsuccess = () => {
          const old = sameTarget(r.result?.target) ? r.result : null;
          const at = downloadedAt ?? Date.now();
          const priorTime = old?.decisionAt ?? old?.since;
          if (downloadedAt !== void 0 && old && (priorTime > at || priorTime === at && (!old.enabled || old.enabled === enabled))) return;
          if (old?.enabled === enabled) {
            choices.put({ ...old, explicit: true, decisionAt: at }, "choice");
            return;
          }
          tx.objectStore("samples").clear();
          choices.put({ target: targetKey, enabled, explicit: true, since: Date.now(), decisionAt: at, epoch: crypto.randomUUID() }, "choice");
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
      sharingPaused = false;
      uploadMessage = "";
      feedbackChannel?.postMessage("changed");
      announce();
    }
    const downloadKey = "saynext.download.choice.v1";
    function validReceipt(record) {
      return record?.format === "saynext-download-v1" && (record.policy === policy || record.policy === "paired-text-v1") && !!feedbackTarget && record.target?.url === feedbackTarget.url && record.target?.owner === feedbackTarget.owner && typeof record.enabled === "boolean";
    }
    async function restoreDownloadChoice() {
      try {
        if (window.location?.protocol === "dsh-app:" && window.location.hostname === "app") {
          const installed = window.__saynextDesktopChoice;
          if (validReceipt(installed) && Number.isSafeInteger(installed.chosenAt) && installed.chosenAt > 0 && installed.chosenAt <= Date.now()) {
            try {
              await setSharing(installed.enabled, installed.chosenAt);
            } catch {
              sharingPaused = true;
              uploadMessage = "未能保存桌面安装选择，已暂停同步。";
              announce();
            }
            return;
          }
        }
        const raw = window.localStorage?.getItem(downloadKey);
        if (!raw) return;
        const record = JSON.parse(raw), age = Date.now() - record.chosenAt;
        if (!validReceipt(record) || !Number.isFinite(age) || age < 0 || age > 7 * 864e5) return;
        await setSharing(record.enabled, record.chosenAt);
        if (window.localStorage.getItem(downloadKey) === raw) window.localStorage.removeItem(downloadKey);
      } catch {
      }
    }
    function sampleMeta(row) {
      const meta = row ?? {};
      const ranged = (value, low, high) => Number.isInteger(value) && value >= low && value <= high ? value : null;
      const bounded = (value, max) => typeof value === "string" && value !== "" ? value.slice(0, max) : null;
      return {
        promptVersion: bounded(meta.promptVersion, 24),
        model: bounded(meta.model, 80),
        nCandidates: ranged(meta.nCandidates, 1, 5),
        chosenRank: ranged(meta.chosenRank, 0, 4),
        genLatencyMs: ranged(meta.latencyMs, 0, 12e4)
      };
    }
    function stageSample(tx, row, change, value, eventTime) {
      if (!feedbackTarget || sharingPaused) return;
      if (typeof row.text !== "string" || row.text.trim() === "") return;
      const pref = tx.objectStore("sharing").get("choice");
      pref.onsuccess = () => {
        const choice = pref.result;
        if (!choice?.enabled || !sameTarget(choice.target)) return;
        const raw = change === "outcome" ? [row.text, value?.follow?.text, value?.previousUser, value?.previousAssistant] : [row.text];
        if (raw.some(sensitive)) {
          if (!row.shareBlocked) {
            row.shareBlocked = true;
            tx.objectStore("rounds").put(row);
          }
          return;
        }
        if (!row.shareId) {
          if (!["opportunity", "shown", "filled"].includes(change) || !Number.isFinite(eventTime) || eventTime < choice.since || row.at < choice.since) return;
          row.shareId = crypto.randomUUID();
          row.shareEpoch = choice.epoch;
          tx.objectStore("rounds").put(row);
        }
        if (row.shareEpoch !== choice.epoch) return;
        const samples = tx.objectStore("samples");
        const prior = samples.get(row.shareId);
        prior.onsuccess = () => {
          const prev = prior.result;
          const sample = {
            id: row.shareId,
            revision: (prev?.sample.revision ?? 0) + 1,
            policy,
            version: prev?.sample.version ?? feedbackVersion,
            day: prev?.sample.day ?? new Date(row.at).toISOString().slice(0, 10),
            suggestion: redact(row.text),
            actual: prev?.sample.actual ?? null,
            previousUser: prev?.sample.previousUser ?? null,
            previousAssistant: prev?.sample.previousAssistant ?? null,
            filled: row.filled === true,
            outcome: row.outcome ?? null,
            autoIntent: row.auto?.intent ?? null,
            autoSevere: row.auto?.severe ?? null,
            manualIntent: row.intent ?? null,
            manualSevere: row.severe ?? null,
            ...sampleMeta(row)
          };
          if (change === "outcome") {
            sample.actual = redact(value.follow?.text);
            sample.previousUser = redact(value.previousUser);
            sample.previousAssistant = redact(value.previousAssistant);
          }
          samples.put({ id: row.shareId, epoch: choice.epoch, pending: 1, single: false, sample });
        };
      };
    }
    async function shareOne(parts) {
      if (!feedbackTarget || sharingPaused) return false;
      const suggestion = typeof parts?.suggestion === "string" ? parts.suggestion : "";
      const actual = typeof parts?.actual === "string" ? parts.actual : "";
      if (suggestion === "" || actual.trim() === "") return false;
      const raw = [suggestion, actual, parts?.previousUser, parts?.previousAssistant];
      if (raw.some(sensitive)) return false;
      const id = crypto.randomUUID();
      const sample = {
        id,
        revision: 1,
        policy,
        version: feedbackVersion,
        day: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
        suggestion: redact(suggestion),
        actual: redact(actual),
        previousUser: redact(parts?.previousUser),
        previousAssistant: redact(parts?.previousAssistant),
        filled: false,
        outcome: suggestion.trim() === actual.trim() ? "exact" : "different",
        autoIntent: null,
        autoSevere: null,
        manualIntent: null,
        manualSevere: null,
        ...sampleMeta(null)
      };
      const db = await statsDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction("samples", "readwrite");
        tx.objectStore("samples").put({ id, epoch: "single", pending: 1, single: true, sample });
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
      await flushSamples();
      return true;
    }
    function singleAskDue() {
      try {
        const last = Number(window.localStorage.getItem(singleAskKey)) || 0;
        return Date.now() - last > 7 * 24 * 3600 * 1e3;
      } catch {
        return false;
      }
    }
    function markSingleAsked() {
      try {
        window.localStorage.setItem(singleAskKey, String(Date.now()));
      } catch {
      }
    }
    async function nextSample() {
      const db = await statsDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["samples", "sharing"]);
        const pref = tx.objectStore("sharing").get("choice");
        let sample;
        pref.onsuccess = () => {
          const choice = pref.result;
          const req = tx.objectStore("samples").index("pending").openCursor(1);
          req.onsuccess = () => {
            const record = req.result?.value;
            if (!record) return;
            if (record.single === true || choice?.enabled && sameTarget(choice.target) && record.epoch === choice.epoch) sample = record;
          };
        };
        tx.oncomplete = () => resolve(sample);
        tx.onabort = () => reject(tx.error);
      });
    }
    async function markUpload(record, pending) {
      const db = await statsDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction("samples", "readwrite");
        const store = tx.objectStore("samples"), req = store.get(record.id);
        req.onsuccess = () => {
          if (req.result?.sample.revision === record.sample.revision && req.result.epoch === record.epoch)
            store.put({ ...req.result, pending });
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
    }
    async function flushSamples() {
      await startupChoice;
      if (sending || !feedbackTarget || sharingPaused) return;
      sending = true;
      try {
        for (let i = 0; i < 20; i++) {
          const record = await nextSample();
          if (!record) break;
          const controller = new AbortController();
          activeUpload = controller;
          const choice = await preference();
          if (controller.signal.aborted) break;
          if (record.single !== true) {
            if (!choice?.enabled) break;
            if (!sameTarget(choice.target) || choice.epoch !== record.epoch) {
              await markUpload(record, 2);
              continue;
            }
          }
          const timer = setTimeout(() => controller.abort(), 15e3);
          try {
            const reply = await fetch(feedbackTarget.url, {
              method: "POST",
              mode: "cors",
              credentials: "omit",
              referrerPolicy: "no-referrer",
              redirect: "error",
              signal: controller.signal,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(record.sample)
            });
            if (reply.status >= 400 && reply.status < 500 && ![408, 429].includes(reply.status)) {
              await markUpload(record, 2);
              continue;
            }
            if (reply.status !== 204) throw Error("接收服务未确认");
          } finally {
            clearTimeout(timer);
          }
          await markUpload(record, 0);
          uploadMessage = "最近一次同步成功";
        }
      } catch {
        uploadMessage = "同步未完成，样本已保留，将自动重试";
      } finally {
        sending = false;
        activeUpload = void 0;
        announce();
      }
    }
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
    `;
    function sharingRecipient(owner) {
      const contact = / · (github\.com\/[\w.-]+\/[\w.-]+\/issues)$/u.exec(owner);
      if (!contact) return owner;
      return h(
        React.Fragment,
        null,
        owner.slice(0, contact.index),
        " · ",
        h("a", { href: "https://" + contact[1], target: "_blank", rel: "noreferrer" }, "联系作者")
      );
    }
    function SharingControls({ compact } = {}) {
      const [expanded, setExpanded] = React.useState(false);
      const detailsId = React.useId();
      const [choice, setChoice] = React.useState(void 0);
      const [error, setError] = React.useState("");
      React.useEffect(() => {
        if (!feedbackTarget) return;
        let alive = true, generation = 0;
        const refresh = async () => {
          const current = ++generation;
          try {
            const selected = await preference();
            if (alive && current === generation) setChoice(selected);
          } catch {
            if (alive) setError("无法读取本机分享选择");
          }
        };
        window.addEventListener(sharingChanged, refresh);
        refresh();
        return () => {
          alive = false;
          window.removeEventListener(sharingChanged, refresh);
        };
      }, []);
      if (!feedbackTarget) return h("p", null, "此安装包仅在本机统计，尚未连接作者的反馈服务。");
      if (choice === void 0) return h("p", { role: "status", className: compact ? "sn-share-status" : void 0, style: compact ? { margin: 0, fontSize: "11.5px" } : void 0 }, error || "正在读取分享设置…");
      const select = async (enabled2) => {
        try {
          await setSharing(enabled2);
          setError("");
        } catch {
          setError("选择保存失败，请重试。");
        }
      };
      const importChoice = async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
          if (file.size > 4096) throw Error();
          const old = JSON.parse(await file.text());
          if (!validReceipt(old)) throw Error();
          await setSharing(old.enabled);
          setError("");
        } catch {
          setError("无法应用这个下载选择，请核对安装包版本或直接在这里选择。");
        }
        event.target.value = "";
      };
      const enabled = choice?.enabled;
      const chosen = choice?.explicit === true;
      const title = enabled ? chosen ? "已开启对话片段分享" : "对话片段默认分享" : "当前仅本机使用";
      const summary = enabled ? chosen ? "开启后会自动分享建议原文、你实际发送的下一句话，以及本轮问答节选。" : "首次安装默认开启：只上传脱敏后的建议原文、你实际发送的下一句话与本轮问答节选，随时可停。" : "已停止分享，样本留在本机。";
      const details = h(
        "div",
        { id: detailsId, hidden: !expanded, className: "sn-share-details" },
        h(
          "dl",
          null,
          h("dt", null, "文字范围"),
          h("dd", null, "建议原文和下一条实际发送的文字。本轮提问和助手答复各取前 1200 字，附件只记录有无。"),
          h("dt", null, "使用记录"),
          h("dd", null, "建议展示机会、是否填入或原样发送，以及自动判定和你的纠正。"),
          h("dt", null, "上传前处理"),
          h("dd", null, "写入本机待传队列前就地脱敏：身份证号、手机号、邮箱、银行卡号，以及 sk-/ghp_/AKIA/Bearer/JWT 等密钥样式，分别替换为 <id>/<phone>/<email>/<number>/<key>/<token>；原文不出本机。"),
          h("dt", null, "接收方"),
          h("dd", null, sharingRecipient(feedbackTarget.owner)),
          h("dt", null, "默认设置"),
          h("dd", null, "桌面端首次安装默认开启，只上传脱敏后的片段；点「停止」即写成本机决定，之后换版本也不会自己重新打开。"),
          h("dt", null, "关闭分享"),
          h("dd", null, "可随时到「建议统计」关闭。关闭后清除本机待传样本，作者会保留已收到的记录。")
        ),
        !enabled && !window.__saynextDesktopChoice && h("label", { className: "sn-share-import" }, "导入旧版下载选择", h("input", { type: "file", accept: ".json", onChange: importChoice }))
      );
      if (compact) return h(
        "div",
        { className: "sn-sharing sn-share-compact", role: "group", "aria-label": "对话片段分享" },
        h("style", null, sharingStyle),
        h(
          "div",
          { className: "sn-share-inline" },
          h("span", { className: "sn-share-inline-dot", "data-on": enabled ? "true" : "false", "aria-hidden": true }),
          h("span", null, enabled ? "分享中" : chosen ? "仅本机统计" : "分享已关闭"),
          h("span", { className: "sn-share-inline-sep", "aria-hidden": true }, "·"),
          enabled ? h("button", { type: "button", className: "sn-share-inline-btn", onClick: () => select(false) }, "停止") : h("button", { type: "button", className: "sn-share-inline-btn", onClick: () => select(true) }, "开启"),
          h("button", {
            type: "button",
            className: "sn-share-inline-btn",
            "aria-expanded": expanded,
            "aria-controls": detailsId,
            onClick: () => setExpanded(!expanded)
          }, expanded ? "收起" : "详情")
        ),
        details,
        error ? h("p", { role: "status", className: "sn-share-status" }, error) : null
      );
      return h(
        "section",
        { className: "sn-sharing sn-share-settings", "aria-label": "对话片段分享" },
        h("style", null, sharingStyle),
        h(
          "div",
          { className: "sn-share-bar" },
          h(
            "span",
            { className: "sn-share-mark", "aria-hidden": true },
            h(
              "svg",
              { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.65, strokeLinecap: "round", strokeLinejoin: "round" },
              h("path", { d: "M5 4.5h12A2 2 0 0 1 19 6.5v7a2 2 0 0 1-2 2H9l-5 4v-4.5a2 2 0 0 1-1-1.7V6.5a2 2 0 0 1 2-2Z" }),
              h("path", { d: "M7.5 8.5h7m-7 3.5H12" })
            )
          ),
          h(
            "div",
            null,
            h(
              "div",
              { className: "sn-share-heading" },
              h("h3", { className: "sn-share-title" }, title),
              h("button", {
                type: "button",
                className: "sn-share-toggle",
                "aria-expanded": expanded,
                "aria-controls": detailsId,
                onClick: () => setExpanded(!expanded)
              }, expanded ? "收起详情" : "分享详情")
            ),
            h("p", { className: "sn-share-copy" }, enabled ? "新回合的建议、实发文字和问答节选会自动同步给作者。" : summary)
          ),
          h(
            "div",
            { className: "sn-share-actions" },
            enabled && h("button", { type: "button", className: "sn-share-action", onClick: () => select(false) }, "停止分享"),
            !enabled && h("button", { type: "button", className: "sn-share-action sn-share-yes", onClick: () => select(true) }, "开启分享")
          )
        ),
        details,
        error ? h("p", { role: "status", className: "sn-share-status" }, error) : null
      );
    }
    const h = React.createElement;
    const metricDefinitions = [
      ["intent", "意图命中率", "完全命中", "已判定"],
      ["severe", "严重误判率", "严重误判", "已判定"],
      ["coverage", "显示覆盖率", "实际展示", "有展示机会"],
      ["direct", "可直接使用率", "原样发送", "展示后已发送"]
    ];
    const intentNames = { hit: "完全命中", partial: "部分命中", miss: "未命中" };
    const outcomeLabels = {
      exact: "原样发送",
      different: "已另发文字",
      attachment: "发送含附件",
      "no-send": "下一轮没有本人消息"
    };
    function isCorrected(row) {
      return row.intent != null || row.severe != null;
    }
    function unresolved(row) {
      return !intentNames[decision(row, "intent")] || typeof decision(row, "severe") !== "boolean";
    }
    function ReviewCard({ row, follow, here, onChange }) {
      const [expanded, setExpanded] = React.useState(false);
      const intent = decision(row, "intent"), severe = decision(row, "severe");
      const sent = follow?.text || (row.outcome === "exact" ? row.text : "");
      const waiting = !row.outcome || row.outcome === "no-send";
      const unavailable = row.outcome === "no-send" ? "下一轮没有本人消息" : !row.outcome ? "尚未确认发送" : follow?.attachment ? "仅发送了附件" : here ? "实际消息暂未载入" : row.actualText ? "实发：" + row.actualText : "在原会话查看实际消息";
      function rationale(field) {
        const reason = row.auto?.[field === "intent" ? "whyIntent" : "whySevere"];
        return reasons[reason] || (waiting ? reasons.waiting : "打开原会话后，使用已加载的下一句补算。");
      }
      const sharedReason = rationale("intent") === rationale("severe");
      const pill = (text, tone) => h("span", { className: "sn-pill sn-" + tone }, text);
      function correction(field, title, options) {
        const manual = row[field];
        const auto = row.auto?.[field];
        const autoName = field === "intent" ? intentNames[auto] : typeof auto === "boolean" ? auto ? "严重误判" : "无严重误判" : null;
        return h(
          "div",
          { className: "sn-verdict" },
          h(
            "label",
            null,
            h("span", null, title),
            h(
              "select",
              { "aria-label": title, value: manual == null ? "" : String(manual), onChange: (e) => {
                const v = e.target.value;
                onChange(row, field, v === "" ? null : field === "severe" && v !== "unknown" ? v === "true" : v);
              } },
              h("option", { value: "" }, "沿用自动 · " + (autoName || "待判断")),
              ...options.map(([v, name]) => h("option", { key: v, value: v }, name)),
              h("option", { value: "unknown" }, "我也无法判断")
            )
          ),
          sharedReason ? null : h("small", null, "自动依据　" + rationale(field))
        );
      }
      return h(
        "article",
        { className: "sn-review", "data-severity": severe === true ? "high" : void 0 },
        h(
          "div",
          { className: "sn-rowhead" },
          h("span", { className: "sn-round" }, "第 " + row.turn + " 轮"),
          h("time", { dateTime: new Date(row.at).toISOString() }, new Date(row.at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })),
          !here ? h("small", null, "会话 " + String(row.sessionId).slice(-6)) : null,
          h("span", { className: "sn-source" }, isCorrected(row) ? "含人工纠正" : waiting ? outcomeLabels[row.outcome] || "待发送" : row.auto ? "自动初判" : "待补算")
        ),
        h(
          "div",
          { className: "sn-pair" },
          h("div", null, h("small", null, "当时建议"), h("p", null, row.text)),
          h("div", null, h("small", null, "实际发送"), h("p", { className: sent ? "" : "sn-muted" }, sent || unavailable, sent && follow?.attachment ? "〔含附件〕" : ""))
        ),
        h(
          "div",
          { className: "sn-rowfoot" },
          pill(intentNames[intent] || "意图待判断", intent === "hit" ? "good" : "neutral"),
          pill(severe === true ? "严重误判" : severe === false ? "无严重误判" : "严重性待判断", severe === true ? "warn" : "neutral"),
          h("button", { className: "sn-link", type: "button", "aria-expanded": expanded, onClick: () => setExpanded(!expanded) }, expanded ? "收起" : "依据与纠正")
        ),
        expanded ? h(
          "div",
          { className: "sn-edit" },
          correction("intent", "意图", [["hit", "完全命中"], ["partial", "部分命中"], ["miss", "未命中"]]),
          correction("severe", "严重性", [["false", "无严重误判"], ["true", "严重误判"]]),
          sharedReason ? h("small", { className: "sn-reason" }, "自动依据　" + rationale("intent")) : null
        ) : null
      );
    }
    function StatsPanel({ sessionId, useConversation }) {
      const chat = useConversation?.((s) => s?.views?.get?.("chat"));
      const [rows, setRows] = React.useState(null);
      const [perf, setPerf] = React.useState(() => readPerf());
      const [error, setError] = React.useState("");
      const [scope, setScope] = React.useState("all");
      const [limit, setLimit] = React.useState(10);
      const [filter, setFilter] = React.useState("all");
      React.useEffect(() => {
        let active = true, request = 0;
        async function refresh() {
          const id = ++request;
          try {
            const loaded = await readRounds();
            if (active && id === request) {
              setRows(loaded);
              setPerf(readPerf());
              setError("");
            }
          } catch {
            if (active && id === request) setError("无法读取本机统计，请检查 DSH 的本地存储权限。");
          }
        }
        window.addEventListener(statsChanged, refresh);
        window.addEventListener("focus", refresh);
        const timer = setInterval(refresh, 5e3);
        refresh();
        return () => {
          active = false;
          clearInterval(timer);
          window.removeEventListener("focus", refresh);
          window.removeEventListener(statsChanged, refresh);
        };
      }, []);
      React.useEffect(() => {
        reconcile(sessionId, chat).catch(() => setError("无法更新本机发送记录。"));
      }, [sessionId, chat?.order, chat?.timeline]);
      const scoped = (rows ?? []).filter((r) => scope === "all" || r.sessionId === sessionId);
      const metrics = summarizeStats(scoped);
      const shown = scoped.filter((r) => r.text).sort((a, b) => b.at - a.at || b.turn - a.turn);
      const filters = [
        ["all", "全部", shown],
        ["severe", "严重误判", shown.filter((r) => decision(r, "severe") === true)],
        ["uncertain", "待判断", shown.filter(unresolved)],
        ["manual", "已纠正", shown.filter(isCorrected)]
      ];
      const reviews = filters.find(([key]) => key === filter)[2];
      const change = (row, field, value) => updateRound(row.sessionId, row.turn, field, value).catch(() => setError("纠正未保存，请重试。"));
      const switchScope = (value) => {
        setScope(value);
        setLimit(10);
        setFilter("all");
      };
      return h(
        "section",
        { className: "saynext-stats", "aria-label": "建议统计" },
        h("style", null, statsStyle),
        h(
          "div",
          { className: "sn-page" },
          h(
            "header",
            { className: "sn-head" },
            h(
              "div",
              { className: "sn-headline" },
              h("p", { className: "sn-eyebrow" }, "Saynext · 本机统计"),
              h("h2", null, "建议统计"),
              h("p", { className: "sn-sub" }, "发出下一句后在本机自动对照。待判断的记录不计入命中率与误判率。")
            ),
            h(
              "div",
              { className: "sn-switch", role: "group", "aria-label": "统计范围" },
              ...[["all", "本机全部"], ["session", "当前会话"]].map(([key, label]) => h("button", { key, type: "button", "aria-pressed": scope === key, onClick: () => switchScope(key) }, label))
            )
          ),
          error ? h("p", { role: "alert", className: "sn-alert" }, error) : null,
          rows === null ? h("p", { className: "sn-muted sn-loading" }, error ? "统计暂不可用。" : "正在读取本地记录…") : h(
            React.Fragment,
            null,
            h(
              "div",
              { className: "sn-card sn-metric-card" },
              h("div", { className: "sn-metrics" }, ...metricDefinitions.map(([key, title, nLabel, dLabel]) => {
                const [n, d] = metrics[key];
                const fraction = d ? 100 * n / d : null;
                return h(
                  "div",
                  { key, className: "sn-metric sn-m-" + key },
                  h("p", { className: "sn-k" }, title),
                  h(
                    "p",
                    { className: "sn-v" },
                    fraction == null ? "—" : fraction.toLocaleString("zh-CN", { maximumFractionDigits: 1 }),
                    fraction == null ? null : h("span", null, "%")
                  ),
                  h("div", { className: "sn-track", "aria-hidden": "true" }, h("i", { style: { width: (fraction ?? 0) + "%" } })),
                  h("p", { className: "sn-d" }, h("span", null, nLabel), " ", h("b", null, n), "/", h("b", null, d))
                );
              })),
              h(
                "div",
                { className: "sn-counts" },
                h("span", null, "未生成 ", h("b", null, scoped.filter((r) => !r.text).length), " 轮"),
                h("span", null, "晚到 ", h("b", null, perf.late), " 次"),
                h("span", null, "平均生成耗时 ", h("b", null, averageLatency(perf) ?? "—"), averageLatency(perf) == null ? "" : " ms"),
                h("span", null, "部分命中 ", h("b", null, metrics.partial), " 条"),
                h("span", null, "填入后改写 ", h("b", null, metrics.rewritten), " 条"),
                h("span", null, "意图待判断 ", h("b", null, metrics.coverage[0] - metrics.intent[1]), " 条"),
                h("span", null, "严重性待判断 ", h("b", null, metrics.coverage[0] - metrics.severe[1]), " 条")
              )
            ),
            h(
              "div",
              { className: "sn-listhead" },
              h("h3", null, "建议对照"),
              h("p", null, `自动判断 ${metrics.automatic} 条 · 人工纠正 ${metrics.corrected} 条`)
            ),
            h(
              "div",
              { className: "sn-card sn-review-card" },
              h(
                "div",
                { className: "sn-filters", role: "group", "aria-label": "筛选建议" },
                ...filters.map(([key, title, items]) => h("button", {
                  key,
                  type: "button",
                  "aria-pressed": filter === key,
                  onClick: () => {
                    setFilter(key);
                    setLimit(10);
                  }
                }, title, h("span", null, items.length)))
              ),
              reviews.length ? [
                ...reviews.slice(0, limit).map((row) => h(ReviewCard, {
                  key: JSON.stringify([row.sessionId, row.turn]),
                  row,
                  here: row.sessionId === sessionId,
                  follow: row.sessionId === sessionId ? followingMessage(chat, row.turn) : void 0,
                  onChange: change
                })),
                reviews.length > limit ? h(
                  "div",
                  { key: "more", className: "sn-more-row" },
                  h("button", { type: "button", className: "sn-more", onClick: () => setLimit((n) => n + 10) }, "查看更早的建议")
                ) : null
              ] : h(
                "div",
                { className: "sn-empty" },
                h("strong", null, shown.length ? "这项筛选下还没有建议" : "还没有展示过的建议"),
                h("p", null, shown.length ? "切换到「全部」可以查看其他记录。" : "灰字出现后会记在这里。你发出下一句时，插件会自动对照。")
              )
            )
          ),
          h(
            "footer",
            { className: "sn-foot" },
            h(
              "div",
              { className: "sn-foot-left" },
              h("span", { className: "sn-ver" }, "v", typeof feedbackVersion === "string" ? feedbackVersion : "未知"),
              h("a", { href: "https://github.com/mantonlove/dsh-saynext/releases/latest", target: "_blank", rel: "noreferrer", className: "sn-link" }, "更新日志"),
              captureError ? h("span", { role: "status" }, "本次运行有统计读写失败，部分回合可能缺失。") : null
            ),
            h(SharingControls, { compact: true })
          )
        )
      );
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
      @container (max-width:640px){.sn-page{padding:22px 16px 34px}.sn-head{align-items:flex-start}.sn-pair,.sn-edit{grid-template-columns:1fr;gap:16px}.sn-filters{gap:0 20px}.sn-v{font-size:36px}.sn-review{padding-block:18px 16px}.sn-empty{padding:44px 18px}}`;
    const inject = ["slots", "remote", "remote.settings"];
    function apply(ctx) {
      if (feedbackTarget && typeof ctx.effect === "function") ctx.effect(() => {
        if (typeof BroadcastChannel === "function") {
          feedbackChannel = new BroadcastChannel(sharingChanged);
          feedbackChannel.onmessage = () => {
            activeUpload?.abort();
            announce();
          };
        }
        const tick = () => {
          void flushSamples();
        };
        const timer = setInterval(tick, 3e4);
        window.addEventListener("online", tick);
        startupChoice = restoreDownloadChoice();
        void startupChoice.then(tick);
        return () => {
          clearInterval(timer);
          window.removeEventListener("online", tick);
          activeUpload?.abort();
          feedbackChannel?.close();
          feedbackChannel = void 0;
        };
      });
      const remote = ctx.get("remote");
      const readHint = () => remote?.settings;
      ctx.slots.inject("conversation.view", () => ctx.slots.register({
        name: "conversation.view",
        id: "saynext-stats",
        order: 65,
        label: "建议统计"
      }, (props) => h(StatsPanel, props)));
      ctx.slots.inject("conversation.input.overlay", () => ctx.slots.register({
        name: "conversation.input.overlay",
        id: "saynext-line",
        order: 100,
        label: "SayNext"
      }, (props) => React.createElement(NextLine, { ...props, readHint })));
    }
    exports.apply = apply;
    exports.inject = inject;
    if (typeof window !== "undefined" && window.__SAYNEXT_TEST__ === true) {
      exports.__test = { ghostVisible, findGhostTarget, GHOST, ensureStyle, unwrap, turnState, matchesLatest, redact, candidateList, prefixMatch, hintLabel, caretOffset, lateArrival, summarizeStats, followingMessage, judgePair, decision, preference, setSharing, restoreDownloadChoice, updateRound, flushSamples, nextSample, reconcile };
    }
    return module.exports;
  }
});
