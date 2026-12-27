pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons as Commons
import "Model.js" as Model
import "llm.js" as Llm
import "basalt.js" as Basalt

// The model server on this PC: which one it is, how it is doing, and its
// fastest speeds, which outlive the page. It is asked only while a page is there.
//
// Each port is looked at for a server, and how it answers decides the state
// machine: Basalt when its /metrics says so, the llama.cpp one otherwise. That
// is done again when nothing answers, so a server on another port is picked up.
Scope {
  id: root

  property int viewers: 0  // pages someone can see

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }
  readonly property alias strings: strings

  // Which state machine is in use, and its state.
  property bool basalt: false
  property var reading: Llm.start()

  // llama.cpp says its name on another page than its numbers; Basalt on the same.
  property string propsName: ""
  readonly property string model: Model.cleanName(basalt ? reading.model : propsName)
  readonly property bool up: basalt ? !!reading.model : ["idle", "reading", "writing"].includes(reading.status)

  function now() { return Date.now() / 1000 }

  // ---- settings, only ever read: they are changed by editing the file

  property var ports: Model.parse("").ports

  FileView {
    path: (Quickshell.env("XDG_CONFIG_HOME") || Quickshell.env("HOME") + "/.config") + "/omarchy/syncyard-monitor.json"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      var parsed = Model.parse(text())
      if (parsed) root.usePorts(parsed.ports)
      else console.warn("mg.syncyard-monitor: " + path + " is not valid, so it is not used")
    }
    onLoadFailed: function(error) { if (error === FileViewError.FileNotFound) root.usePorts(Model.parse("").ports) }
  }
  function usePorts(wanted) {
    if (JSON.stringify(wanted) !== JSON.stringify(ports)) ports = wanted
  }
  onPortsChanged: {
    strayed = []
    if (port > 0 && !ports.includes(port)) follow(0, false)
    if (viewers > 0) probe(true)
  }

  // ---- asking

  // Ports that sent us elsewhere. QML follows a redirect by itself, and nothing
  // but this PC is to be asked, so they are left alone from then on.
  property var strayed: []

  // Nothing but a GET to this PC. A page that isn't JSON is null.
  function get(at, path, done) {
    if (strayed.includes(at)) {
      const none = { abort: () => {} }
      Qt.callLater(() => done(0, null))
      return none
    }
    const url = "http://127.0.0.1:" + at + path
    const request = new XMLHttpRequest()
    request.onreadystatechange = () => {
      if (request.readyState !== XMLHttpRequest.DONE) return
      const from = String(request.responseURL || "")
      if (from && from !== url) {
        if (!strayed.includes(at)) strayed = strayed.concat([at])
        console.warn("mg.syncyard-monitor: port " + at + " redirects, so it is not asked again")
        done(0, null)
        return
      }
      let reply = null
      try { reply = JSON.parse(request.responseText) } catch (error) { /* the caller goes by the code */ }
      done(request.status, reply)
    }
    request.open("GET", url)
    request.send()
    return request
  }

  // Gone, nothing stays open. Back, there may be another server or another model.
  onViewersChanged: {
    const back = viewers > 0 && !seen
    seen = viewers > 0
    if (!seen) {
      const open = [looking, pending, naming]
      looking = pending = naming = null
      open.forEach(request => { if (request) request.abort() })
    }
    if (!back) return
    resuming = true
    if (!basalt && up) fetchName()
    probe(true)
  }
  property bool seen: false
  property bool resuming: false  // no answer yet since the page is back

  // ---- looking for a server

  property int port: 0
  property real probed: 0
  property var looking: null  // the request under way, with what to do about it
  property var lookedFor: null
  property real looked: 0

  // Often enough to notice another server, rarely enough not to hammer the ports.
  function probe(anew) {
    if (!anew && (looking || now() - probed < 3)) return
    probed = now()
    const old = looking
    looking = null
    if (old) old.abort()
    probeAt(0, 0, 0)
  }
  function look(at, path, done) {
    const request = get(at, path, (code, reply) => {
      if (looking !== request) return
      looking = null
      if (viewers > 0) done(code, reply)
    })
    looking = request
    lookedFor = done
    looked = now()
  }

  // The first port with a server that is ready is followed, or else the first
  // where one is loading, or else the first that answers at all. Without any the
  // port stays as it is, and its failing answers keep this going.
  function probeAt(index, loading, other) {
    if (index >= ports.length) {
      if (loading || other) follow(loading || other, false)
      else if (port === 0) port = ports[0]
      return
    }
    const at = ports[index]
    look(at, "/metrics", (code, reply) => {
      if (code === 0) { probeAt(index + 1, loading, other); return }
      // Only Basalt has this page as JSON with a part "live".
      if (code === 200 && reply && reply.live) { follow(at, true); return }
      look(at, "/slots", (code, reply) => {
        if (code === 200 && Array.isArray(reply)) follow(at, false)
        else probeAt(index + 1, loading || (code === 503 ? at : 0), other || (code > 0 ? at : 0))
      })
    })
  }

  function follow(at, isBasalt) {
    if (at === port && isBasalt === basalt) return
    // Answers still under way are the other server's.
    const open = [pending, naming]
    pending = naming = null
    open.forEach(request => { if (request) request.abort() })
    propsName = ""
    port = at
    reading = isBasalt ? Basalt.start() : Llm.start()
    basalt = isBasalt
    if (at > 0) poll()
  }

  // ---- following it

  property var pending: null
  property real asked: 0
  property var slots: null  // llama.cpp's last answer

  // A server deep in work answers late; only give up after a while.
  readonly property int patience: 10

  function poll() {
    if (viewers === 0) return
    if (looking && now() - looked >= patience) {
      const silent = looking
      looking = null
      silent.abort()
      lookedFor(0, null)
    }
    const late = pending && now() - asked >= patience
    if (late || reading.status === "off" || reading.status === "hidden") probe(false)
    if (naming && now() - named >= patience) {
      const nameless = naming
      naming = null
      nameless.abort()
    }
    if (port === 0 || pending && !late) return
    if (late) {
      const stuck = pending
      pending = null
      stuck.abort()
    }
    asked = now()
    if (!basalt) { ask("/slots", (code, slots) => root.takeLlm({ code: code, slots: slots })); return }
    ask("/metrics", (code, metrics) => {
      if (code !== 200) { root.takeBasalt({ code: code }); return }
      ask("/slots", (code, slots) => root.takeBasalt({ code: code, metrics: metrics, slots: slots }))
    })
  }
  function ask(path, done) {
    const request = get(port, path, (code, reply) => {
      if (pending !== request) return
      pending = null
      if (viewers > 0) done(code, reply)
    })
    pending = request
  }

  function takeLlm(reply) {
    slots = reply
    const from = resuming ? Model.resumed(reading, reply.slots) : reading
    resuming = false
    reading = Llm.step(from, reply, now())
  }
  function takeBasalt(reply) {
    // Another model starts over, also when the change was not seen.
    const name = reply.metrics && reply.metrics.engine ? reply.metrics.engine.model : ""
    const from = name && reading.model && name !== reading.model ? Basalt.start() : reading
    reading = Basalt.step(from, reply)
  }

  // A server that came up: what is it called, and is it llama.cpp at all? While
  // loading, Basalt can look the same.
  onUpChanged: {
    if (basalt) return
    propsName = ""
    if (!up) return
    fetchName()
    probe(true)
  }
  property var naming: null
  property real named: 0

  function fetchName() {
    const old = naming
    naming = null
    if (old) old.abort()
    const request = get(port, "/props", (code, reply) => {
      if (naming !== request) return
      naming = null
      if (basalt) return
      const name = code === 200 && reply ? String(Llm.modelName(reply)) : ""
      // The figures belong to the model that was there before.
      if (propsName && name !== propsName && slots) reading = Llm.step(Llm.start(), slots, now())
      propsName = name
    })
    naming = request
    named = now()
  }

  Timer {
    interval: root.reading.status === "reading" || root.reading.status === "writing" ? 250 : 500
    running: root.viewers > 0
    repeat: true
    triggeredOnStart: true
    onTriggered: root.poll()
  }
}
