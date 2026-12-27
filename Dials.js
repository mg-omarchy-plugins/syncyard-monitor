// What the dials show, as System gauges has it: which readings are too high, how
// they are written, and how they get from one to the next.

// [warning, critical] in the gauge's own unit; 0 is never.
var LEVELS = {
  "cpu.usage": [85, 95], "cpu.temp": [80, 95], "gpu.usage": [0, 0], "gpu.temp": [75, 85], "gpu.memory": [80, 92],
  "memory.usage": [75, 90], "memory.swap": [50, 80], "memory.temp1": [75, 85], "memory.temp2": [75, 85],
  "disk.temp": [60, 75], "net.temp": [75, 90]
}

// ---- too high or not

function levels(config, gauge) {
  var own = config.gauges[gauge.id] || {}
  var usual = LEVELS[gauge.id] || [0, 0]
  return { warnAt: own.warnAt === undefined ? usual[0] : own.warnAt, critAt: own.critAt === undefined ? usual[1] : own.critAt }
}

// "critical", "warning" or "".
function severity(config, gauge, value) {
  if (typeof value !== "number") return ""
  var limits = levels(config, gauge)
  if (limits.critAt > 0 && value >= limits.critAt) return "critical"
  if (limits.warnAt > 0 && value >= limits.warnAt) return "warning"
  return ""
}

// ---- readings

function fraction(value, gauge, max) {
  if (!gauge) return 0
  var top = max > gauge.min ? max : gauge.max
  if (typeof value !== "number" || !(top > gauge.min)) return 0
  var share = Math.max(0, Math.min(1, (value - gauge.min) / (top - gauge.min)))
  // Speeds are mostly a sliver of the most possible, so theirs are drawn on a
  // scale that opens up the low end.
  return gauge.kind === "bits" || gauge.kind === "bytes" ? Math.sqrt(share) : share
}

function scaled(value, base, units) {
  var i = 0
  while (value >= base && i < units.length - 1) { value /= base; i++ }
  return { number: value < 9.95 && i > 0 ? value.toFixed(1) : String(Math.round(value)), unit: units[i] }
}

// The readings, or their texts, on a straight line from one set to the next.
// Whatever has no number on both ends is the next one at once.
function between(from, to, share) {
  if (share >= 1) return to
  var found = {}
  Object.keys(to).forEach(function(id) {
    var a = from[id], b = to[id]
    found[id] = b
    if (typeof a === "number" && typeof b === "number") found[id] = a + (b - a) * share
    else if (typeof a === "string" && typeof b === "string") {
      var start = a.match(/^([\d.]+)( .*)$/), end = b.match(/^([\d.]+)( .*)$/)
      if (start && end && start[2] === end[2])
        found[id] = (Number(start[1]) + (end[1] - start[1]) * share).toFixed((end[1].split(".")[1] || "").length) + end[2]
    }
  })
  return found
}

// A reading as the number and the unit under it. The text is the sampler's
// "8.9 / 62 GiB", which says more about memory than a share does.
function parts(kind, value, text) {
  if (typeof value !== "number") return { number: "\u{2013}", unit: "" }
  var amount = String(text || "").match(/^([\d.]+) \/ \d+ (\S+)$/)
  if (amount) return { number: amount[1], unit: amount[2] }
  if (kind === "bytes") return scaled(value, 1024, ["B/s", "KiB/s", "MiB/s", "GiB/s"])
  if (kind === "bits") return scaled(value, 1000, ["bit/s", "kbit/s", "Mbit/s", "Gbit/s"])
  return { number: String(Math.round(value)), unit: { celsius: "°C", rpm: "rpm", watts: "W" }[kind] || "%" }
}

if (typeof module !== "undefined") module.exports = { severity: severity, fraction: fraction, between: between, parts: parts }
