const test = require("node:test")
const assert = require("node:assert")
const Model = require("../Model.js")

test("settings: empty, broken and hostile files", () => {
  assert.deepEqual(Model.parse(""), { ports: [9931, 9932] })
  assert.equal(Model.parse("{oops"), null)
  assert.equal(Model.parse("[]"), null)
  assert.deepEqual(Model.parse('{"ports":[8080]}'), { ports: [8080] })
  assert.deepEqual(Model.parse('{"ports":[8080,"80; rm",0,70000,8080.5,8080,9931]}'), { ports: [8080, 9931] })
  assert.deepEqual(Model.parse('{"ports":"8080"}'), { ports: [9931, 9932] })
  assert.deepEqual(Model.parse('{"ports":[]}'), { ports: [9931, 9932] })
  assert.equal(Model.parse(JSON.stringify({ ports: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] })).ports.length, 8)
})

test("a name from a server becomes one short plain line", () => {
  assert.equal(Model.cleanName("  Some\nModel\t Q4 "), "Some Model Q4")
  assert.equal(Model.cleanName("<img src=x>"), "<img src=x>") // shown as PlainText, so left alone
  assert.equal(Model.cleanName("x".repeat(300)).length, 80)
  assert.equal(Model.cleanName(null), "")
  assert.equal(Model.cleanName({ a: 1 }), "")
})

test("every status has its own words", () => {
  const s = (reading) => Model.status(reading)
  assert.deepEqual(s({ status: "off" }), { key: "status.off", percent: null, waiting: 0 })
  assert.equal(s({ status: "hidden" }).key, "status.hidden")
  assert.equal(s({ status: "loading" }).key, "status.loading")
  assert.deepEqual(s({ status: "loading", percent: 41, waiting: 2 }), { key: "status.loadingPercent", percent: 41, waiting: 2 })
  assert.equal(s({ status: "unloaded" }).key, "status.unloaded")
  assert.equal(s({ status: "asleep" }).key, "status.asleep")
  assert.equal(s({ status: "idle" }).key, "status.idle")
  assert.equal(s({ status: "something new" }).key, "status.idle")
  assert.deepEqual(s({ status: "reading", percent: 33 }), { key: "status.readingPercent", percent: 33, waiting: 0 })
  assert.equal(s({ status: "writing" }).key, "status.writing")
  assert.equal(s({ status: "writing", phase: "Writing" }).key, "status.writing")
  assert.equal(s({ status: "writing", phase: "Thinking" }).key, "status.thinking")
  assert.equal(s({ status: "writing", phase: "Answering" }).key, "status.answering")
  assert.equal(s({ status: "writing", phase: "Tool call" }).key, "status.toolCall")
  assert.equal(s({ status: "writing", phase: "<b>x</b>" }).key, "status.writing")
})

test("a read that just began has no percent, and says so without one", () => {
  assert.deepEqual(Model.status({ status: "reading", percent: null }), { key: "status.reading", percent: null, waiting: 0 })
  assert.equal(Model.status({ status: "reading", percent: "12" }).key, "status.reading")
  assert.equal(Model.status({ status: "idle", waiting: -3 }).waiting, 0)
  assert.equal(Model.status({ status: "idle", waiting: "many" }).waiting, 0)
})

test("the bar is filled in the order the model sees it", () => {
  assert.deepEqual(Model.bar({ contextMax: 64000, context: 23100, input: 21400, cached: 18000, unread: 0, output: 1700 }),
    { cached: 0.28125, input: 0.053125, unread: 0, output: 0.0265625, other: 0 })
  // Still reading: 6000 of the 21400 are to come.
  assert.deepEqual(Model.bar({ contextMax: 64000, context: 21400, input: 21400, cached: 8000, unread: 6000, output: 0 }),
    { cached: 0.125, input: 0.115625, unread: 0.09375, output: 0, other: 0 })
  // An answer that was over before it could be followed.
  assert.deepEqual(Model.bar({ contextMax: 8192, context: 4096, input: null, cached: null, output: null }),
    { cached: 0, input: 0, unread: 0, output: 0, other: 0.5 })
})

test("the bar never leaves its box", () => {
  const empty = { cached: 0, input: 0, unread: 0, output: 0, other: 0 }
  assert.deepEqual(Model.bar({}), empty)
  assert.deepEqual(Model.bar({ contextMax: 0, context: 5, input: 5, cached: 5, output: 5 }), empty)
  assert.deepEqual(Model.bar({ contextMax: null, context: 5 }), empty)
  const full = Model.bar({ contextMax: 100, context: 500, input: 300, cached: 200, unread: -50, output: 400 })
  assert.equal(full.cached, 1)
  assert.equal(full.cached + full.input + full.unread + full.output + full.other, 1)
  assert.equal(Model.bar({ contextMax: 100, context: 10, input: "x", cached: NaN, output: Infinity }).cached, 0)
})

test("a read is timed anew after the page was away", () => {
  const reading = { status: "reading", began: 10, readFrom: 0, input: 6000, cached: 2000, readBest: 900 }
  assert.deepEqual(Model.resumed(reading, 70), { status: "reading", began: 70, readFrom: 4000, input: 6000, cached: 2000, readBest: 900 })
  assert.equal(reading.began, 10)
  const writing = { status: "writing", began: 10, readFrom: 0, input: 6000, cached: 2000 }
  assert.deepEqual(Model.resumed(writing, 70), writing)
  assert.deepEqual(Model.resumed({ status: "off" }, 70), { status: "off" })
})
