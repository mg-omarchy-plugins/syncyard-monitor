// What the page says and draws, from what the server's state machine found out.
// No QML in here, so tests/model.test.js can run it.

const PORTS = [9931, 9932]
const MOST_PORTS = 8

function isObject(value) { return !!value && typeof value === "object" && !Array.isArray(value) }

// The settings, made whole. Null when the file cannot be read as ours.
function parse(text) {
  let data = {}
  if (String(text || "").trim()) {
    try { data = JSON.parse(text) } catch (error) { return null }
    if (!isObject(data)) return null
  }
  const ports = (Array.isArray(data.ports) ? data.ports : []).filter((port, at, all) =>
    Number.isInteger(port) && port >= 1 && port <= 65535 && all.indexOf(port) === at)
  return { ports: ports.length > 0 ? ports.slice(0, MOST_PORTS) : PORTS.slice() }
}

// A model's name from a server, as one line of at most 80 characters.
function cleanName(value) {
  if (typeof value !== "string") return ""
  return value.slice(0, 1000).replace(/[\x00-\x1f\x7f-\x9f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80).trim()
}

function count(value) { return typeof value === "number" && isFinite(value) && value > 0 ? value : 0 }

const PHASES = { "Thinking": "status.thinking", "Answering": "status.answering", "Tool call": "status.toolCall" }

// Which words say how the server is doing, and the numbers that go into them.
function status(reading) {
  const percent = typeof reading.percent === "number" && reading.percent >= 0 ? reading.percent : null
  const said = (key, share) => ({ key: key, percent: share ?? null, waiting: Math.floor(count(reading.waiting)) })
  switch (reading.status) {
  case "off":
  case "hidden":
  case "unloaded":
  case "asleep":
    return said("status." + reading.status)
  case "loading":
  case "reading":
    return percent === null ? said("status." + reading.status) : said("status." + reading.status + "Percent", percent)
  case "writing":
    return said(PHASES[reading.phase] || "status.writing")
  }
  return said("status.idle")
}

// The context window as shares of its size, in the order the model sees it:
// cached, new input, input still to be read, output, and what is in use by an
// answer that was over before it could be followed. Together never more than 1.
function bar(reading) {
  const size = count(reading.contextMax)
  const known = typeof reading.input === "number"
  const input = count(reading.input), cached = count(reading.cached), unread = count(reading.unread)
  let left = 1
  const part = (tokens) => {
    const share = size > 0 ? Math.min(left, Math.max(0, tokens) / size) : 0
    left -= share
    return share
  }
  return {
    cached: part(cached),
    input: part(input - cached - unread),
    unread: part(known ? unread : 0),
    output: part(count(reading.output)),
    other: part(known ? 0 : count(reading.context))
  }
}

// What was known of a llama.cpp server, once the page is back. The time away must
// not count into the speed of a read that was going on.
function resumed(reading, now) {
  if (reading.status !== "reading") return reading
  return Object.assign({}, reading, { began: now, readFrom: count(reading.input) - count(reading.cached) })
}

if (typeof module !== "undefined") module.exports = { parse, cleanName, status, bar, resumed }
