const test = require("node:test")
const assert = require("node:assert/strict")
const { make, llama, basalt, hang } = require("./harness.js")

// From second 2: a prompt of 30000 tokens read at 1000 a second, then an answer
// at 50 a second for as long as told.
const long = (answer) => (t) => t < 2 || t > 32 + answer ? null
  : { task: 5, processed: Math.min(30000, Math.round((t - 2) * 1000)), decoded: t < 32 ? 0 : 1 + Math.round((t - 32) * 50) }
const start = (servers, until) => {
  const sim = make(servers)
  sim.scope.viewers = 1
  sim.run(until)
  return sim
}
const away = (sim, until) => { sim.scope.viewers = 0; sim.run(until); sim.scope.viewers = 1 }
const near = (value, wanted) => assert.ok(Math.abs(value - wanted) < wanted * 0.1, value + " is not about " + wanted)

test("nothing there, then a server on the second port", () => {
  const servers = {}
  const sim = start(servers, 5)
  assert.equal(sim.state.reading.status, "off")
  servers[9932] = basalt("pack")
  sim.run(10)
  assert.deepEqual([sim.state.port, sim.state.basalt, sim.scope.model], [9932, true, "pack"])
  assert.deepEqual(sim.errors, [])
})

test("a server swapped unseen is followed, without the old fastest speeds", () => {
  const servers = { 9931: llama("model-a", { writing: long(5) }) }
  const sim = start(servers, 40)
  near(sim.state.reading.readBest, 1000)
  away(sim, 60)
  sim.run(61)
  near(sim.state.reading.readBest, 1000) // the same one: kept
  sim.scope.viewers = 0
  servers[9931] = llama("model-b")
  away(sim, 70)
  sim.run(71)
  assert.deepEqual([sim.scope.model, sim.state.reading.readBest], ["model-b", null])
  sim.scope.viewers = 0
  servers[9931] = basalt("pack", { best: 5000 })
  away(sim, 80)
  sim.run(81)
  assert.deepEqual([sim.scope.model, sim.state.basalt, sim.state.reading.readBest], ["pack", true, 5000])
})

test("a read that goes on while the page is away keeps its true speed", () => {
  for (const back of [5.25, 25, 31]) {
    const sim = start({ 9931: llama("model-a", { writing: long(20) }) }, 5)
    away(sim, back)
    sim.run(back + 0.6)
    near(sim.state.reading.readSpeed, 1000)
    sim.run(40)
    near(sim.state.reading.readBest, 1000)
  }
})

test("a read that ended while the page was away is not timed", () => {
  const sim = start({ 9931: llama("model-a", { writing: long(20) }) }, 5)
  away(sim, 45)
  sim.run(46)
  assert.equal(sim.state.reading.status, "writing")
  assert.equal(sim.state.reading.readBest, null)
  near(sim.state.reading.readSpeed, 1000) // as last seen
})

test("an answer that ended while the page was away shows its context alone", () => {
  const sim = start({ 9931: llama("model-a", { task: 5, writing: long(5) }) }, 5)
  away(sim, 60)
  sim.run(61)
  const { status, input, output, context } = sim.state.reading
  assert.deepEqual([status, input, output, context], ["idle", null, null, 500])
})

test("a port that sends us elsewhere is asked once, and never followed there", () => {
  const servers = { 9931: () => ({ code: 200, body: [], to: "https://login.example.invalid/" }), 9932: basalt("pack") }
  const sim = start(servers, 60)
  assert.deepEqual([sim.state.port, sim.scope.model], [9932, "pack"])
  assert.equal(sim.strayed.length, 1)
  // One that begins to while it is followed, and nothing else is there.
  servers[9932] = () => ({ code: 0, to: "https://login.example.invalid/" })
  sim.run(120)
  assert.equal(sim.state.reading.status, "off")
  assert.equal(sim.strayed.length, 2)
  assert.deepEqual(sim.errors, [])
})

test("nothing is asked, and nothing stays open, while the page is away", () => {
  const servers = { 9931: llama("model-a") }
  const sim = start(servers, 5)
  servers[9931] = hang
  sim.run(8)
  assert.ok(sim.open.size > 0)
  sim.scope.viewers = 0
  const sent = sim.sent.length
  assert.equal(sim.open.size, 0)
  sim.run(60)
  assert.equal(sim.sent.length, sent)
})

test("requests to a silent server do not pile up", () => {
  const servers = { 9931: llama("model-a") }
  const sim = start(servers, 5)
  servers[9931] = hang
  for (let i = 0; i < 20; i++) {
    away(sim, sim.t + 0.2)
    sim.run(sim.t + 0.2)
    assert.ok(sim.open.size <= 3, sim.open.size + " open")
  }
  // The name is asked for once, and given up like the rest.
  sim.run(sim.t + 60)
  assert.ok(sim.open.size <= 2, sim.open.size + " open after a minute")
})

test("a silent port does not hide the server on the next one", () => {
  const sim = start({ 9931: hang, 9932: basalt("pack") }, 25)
  assert.equal(sim.scope.model, "pack")
})
