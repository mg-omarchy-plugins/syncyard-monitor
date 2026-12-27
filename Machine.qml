pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons as Commons
import "."
import "Dials.js" as Dials

// The machine under the model. It measures while a page is there. This, the
// dials and the sampler are as in System gauges.
Scope {
  id: root

  property int viewers: 0  // pages someone can see

  readonly property var strings: Server.strings
  readonly property var config: ({ interval: 1000, gauges: {} })

  // ---- readings

  property var catalog: []
  property var readings: ({})
  property var texts: ({})

  readonly property bool wanted: viewers > 0
  onWantedChanged: {
    if (wanted) start()
    else sampler.running = false
  }
  function start() {
    if (!wanted || sampler.running) return
    sampler.command = ["python3", decodeURIComponent(String(Qt.resolvedUrl("sampler.py")).replace(/^file:\/\//, "")), String(config.interval), "--gpu"]
    sampler.running = true
  }

  Timer { id: again; interval: 1000; onTriggered: root.start() }

  Process {
    id: sampler
    // Gone by itself, or stopped while the page was already back.
    onExited: if (root.wanted) again.restart()
    stdout: SplitParser {
      onRead: function(line) {
        var data = null
        try { data = JSON.parse(line) } catch (error) { return }
        if (data.catalog) {
          if (JSON.stringify(data.catalog) !== JSON.stringify(root.catalog)) root.catalog = data.catalog
        } else {
          root.take(data.v || {}, data.t || {})
        }
      }
    }
  }

  // The same for the numbers, which count from one reading to the next in steps
  // of a tenth of a second and arrive as the next one does, like the rings. With
  // less motion they are the readings.
  property var counted: ({})
  property var countedTexts: ({})
  property var earlier: ({ readings: {}, texts: {} })

  function take(values, words) {
    earlier = { readings: readings, texts: texts }
    texts = words
    readings = values
    counter.steps = 0
    count()
    if (viewers > 0 && !Commons.Style.reduceMotion) counter.restart()
    else counter.stop()
  }
  function count() {
    var share = viewers > 0 && !Commons.Style.reduceMotion ? counter.steps * counter.interval / config.interval : 1
    countedTexts = Dials.between(earlier.texts, texts, share)
    counted = Dials.between(earlier.readings, readings, share)
    if (share >= 1) counter.stop()
  }
  Timer {
    id: counter
    property int steps: 0
    interval: 100
    repeat: true
    onTriggered: { steps++; root.count() }
  }

  // ---- gauges

  // One the machine lacks still has a name and a place.
  function gauge(id) {
    for (var i = 0; i < catalog.length; i++) if (catalog[i].id === id) return catalog[i]
    return { id: id, group: id.split(".")[0], kind: "", min: 0, max: 0 }
  }
  function nameOf(gauge) { return strings.t("gauge." + gauge.id) }
  function shareOf(gauge) { return Dials.fraction(readings[gauge.id], gauge, 0) }
  function colorOf(level) {
    return level === "critical" ? Commons.Color.urgent : level === "warning" ? Commons.Color.warning : ""
  }
}
