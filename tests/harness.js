// Runs the JavaScript of Server.qml as it is written, on a made-up clock and
// network. It finds functions and handlers by their indentation of two spaces,
// and the simple properties by their declaration.
const fs = require('fs')
const path = require('path')
const R = path.join(__dirname, '..')
const Llm = require(R + '/llm.js'), Basalt = require(R + '/basalt.js'), Model = require(R + '/Model.js')

function make(servers) {
  const lines = fs.readFileSync(R + '/Server.qml', 'utf8').split('\n')
  const blocks = {}
  for (let i = 0; i < lines.length; i++) {
    let m = lines[i].match(/^  function (\w+)\((.*)\) \{(.*)$/)
    let h = lines[i].match(/^  (on\w+Changed): \{$/)
    if (m && m[3].trim().endsWith('}')) { blocks[m[1]] = 'function(' + m[2] + ') {' + m[3]; continue; }
    if (m || h) {
      const body = []
      let j = i + 1
      while (lines[j] !== '  }') body.push(lines[j++])
      blocks[m ? m[1] : h[1]] = 'function(' + (m ? m[2] : '') + ') {\n' + body.join('\n') + '\n}'
      i = j
    }
  }
  const sim = { t: 0, queue: [], seq: 0, open: new Set(), sent: [], strayed: [], errors: [] }
  sim.at = (dt, fn) => sim.queue.push({ t: sim.t + dt, n: sim.seq++, fn })
  sim.run = (until) => {
    for (;;) {
      sim.queue.sort((a, b) => a.t - b.t || a.n - b.n)
      if (!sim.queue.length || sim.queue[0].t > until) break
      const e = sim.queue.shift(); sim.t = e.t
      try { e.fn(); } catch (err) { sim.errors.push(sim.t.toFixed(2) + ' ' + err.message); }
    }
    sim.t = until
  }
  class XMLHttpRequest {
    constructor() { this.readyState = 0; this.status = 0; this.responseText = ''; this.responseURL = ''; }
    open(method, url) { this.method = method; this.url = url; this.readyState = 1; }
    send() {
      const m = this.url.match(/^http:\/\/127\.0\.0\.1:(\d+)(\/.*)$/)
      sim.sent.push({ t: sim.t, port: m && Number(m[1]), path: m && m[2], url: this.url, method: this.method })
      sim.open.add(this)
      const server = m && servers[Number(m[1])]
      const answer = server ? server(m[2], sim.t) : { code: 0, delay: 0.001 }
      if (answer.hang) return
      sim.at(answer.delay ?? 0.005, () => {
        if (this.readyState === 4 || this.aborted) return
        this.status = answer.code; this.responseURL = answer.code ? this.url : ''; if (answer.to) { this.responseURL = answer.to; sim.strayed.push(answer.to); } this.responseText = answer.body === undefined ? '' : (typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body))
        this.readyState = 4; sim.open.delete(this); this.onreadystatechange()
      })
    }
    abort() {
      if (this.readyState === 4 || this.readyState === 0) return
      this.aborted = true; this.status = 0; this.responseText = ''; this.readyState = 4; sim.open.delete(this)
      this.onreadystatechange();   // Qt calls back at once
      this.readyState = 0
    }
  }
  XMLHttpRequest.DONE = 4

  const state = {}
  for (const line of lines) {
    const p = line.match(/^  (?:readonly )?property (?:int|real|bool|string|var) (\w+): (.*?)(?:  \/\/.*)?$/)
    if (p && !['up', 'model'].includes(p[1])) state[p[1]] = new Function('Llm', 'Basalt', 'Model', 'return ' + p[2])(Llm, Basalt, Model)
  }
  const computeUp = () => state.basalt ? !!state.reading.model : ['idle', 'reading', 'writing'].includes(state.reading.status)
  let up = computeUp()
  const busy = () => state.reading.status === 'reading' || state.reading.status === 'writing'
  let timer = { running: false, gen: 0, interval: 500 }
  const tick = (gen) => { if (gen !== timer.gen || !timer.running) return; scope.poll(); if (gen === timer.gen && timer.running) sim.at(timer.interval / 1000, () => tick(gen)); }
  const timerUpdate = () => {
    const run = state.viewers > 0, interval = busy() ? 250 : 500
    if (run && !timer.running) { timer = { running: true, gen: timer.gen + 1, interval }; const g = timer.gen; sim.at(0, () => tick(g)); }
    else if (!run && timer.running) { timer = { running: false, gen: timer.gen + 1, interval }; }
    else if (run && interval !== timer.interval) { timer = { running: true, gen: timer.gen + 1, interval }; const g = timer.gen; sim.at(interval / 1000, () => tick(g)); }
  }
  const extras = { Llm, Basalt, Model, XMLHttpRequest, console: { warn() {} }, Date: { now: () => sim.t * 1000 + 1e9 }, JSON, String, Array, Math, Object, Qt: { callLater: (fn) => sim.at(0, fn) } }
  const fns = {}
  const scope = new Proxy(state, {
    has: (t, k) => typeof k === 'string' && (k in t || k in fns || k in extras || k === 'up' || k === 'root' || k === 'model'),
    get: (t, k) => k === 'up' ? up : k === 'root' ? scope : k === 'model' ? Model.cleanName(t.basalt ? t.reading.model : t.propsName) : k in fns ? fns[k] : k in extras ? extras[k] : t[k],
    set: (t, k, v) => {
      const changed = t[k] !== v; t[k] = v
      if (!changed) return true
      if (k === 'ports') fns.onPortsChanged()
      if (k === 'viewers') { fns.onViewersChanged(); timerUpdate(); }
      if (k === 'basalt' || k === 'reading') {
        const next = computeUp()
        if (next !== up) { up = next; fns.onUpChanged(); }
        timerUpdate()
      }
      return true
    },
  })
  for (const [name, text] of Object.entries(blocks)) fns[name] = new Function('scope', 'with (scope) { return (' + text + ') }')(scope)
  sim.scope = scope; sim.state = state; sim.blocks = Object.keys(blocks)
  sim.show = () => ({ t: +sim.t.toFixed(2), port: state.port, basalt: state.basalt, status: state.reading.status, up, name: scope.model,
    readBest: state.reading.readBest, writeBest: state.reading.writeBest, open: sim.open.size, pending: !!state.pending, looking: !!state.looking })
  return sim
}

// ---- servers
function llama(name, opts = {}) {
  let task = opts.task ?? 1
  return (path, t) => {
    if (opts.loadingUntil && t < opts.loadingUntil) return { code: 503, body: { error: {} }, delay: opts.delay }
    if (path === '/metrics') return { code: 501, body: { error: {} }, delay: opts.delay }
    if (path === '/props') return { code: 200, body: { model_alias: name }, delay: opts.propsDelay ?? opts.delay }
    if (path === '/slots') {
      const w = opts.writing ? opts.writing(t) : null
      return { code: 200, delay: opts.delay, body: [{ id: 0, id_task: w ? w.task : task, n_ctx: 8192, is_processing: !!w, n_prompt_tokens: w ? 0 : 500,
        n_prompt_tokens_processed: w ? w.processed : 0, n_prompt_tokens_cache: 0, next_token: [{ n_decoded: w ? w.decoded : 0 }], params: { n_predict: -1 } }] }
    }
    return { code: 404, body: {} }
  }
}
function basalt(name, opts = {}) {
  return (path, t) => {
    if (path === '/metrics') return { code: 200, delay: opts.delay, body: { engine: { model: name }, requests: [], best: { prefill: { tok_s: opts.best ?? 5000 }, decode: { tok_s: 100 } }, swap: null, live: { state: 'idle', load: null, queued: 0 } } }
    if (path === '/slots') return { code: 200, delay: opts.delay, body: [{ id: 0, n_ctx: 100000, is_processing: false, ctx_used: 10 }] }
    if (path === '/props') return { code: 200, body: { model_alias: name } }
    return { code: 404, body: {} }
  }
}
const hang = () => ({ hang: true })
const web = () => ({ code: 404, body: 'nope' })
module.exports = { make, llama, basalt, hang, web }
