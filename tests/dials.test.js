const test = require("node:test")
const assert = require("node:assert/strict")
const Dials = require("../Dials.js")

const usage = { id: "cpu.usage", group: "cpu", kind: "percent", min: 0, max: 100 }
const temp = { id: "cpu.temp", group: "cpu", kind: "celsius", min: 20, max: 100 }
const memory = { id: "memory.temp1", group: "memory", kind: "celsius", min: 20, max: 100 }
const power = { id: "gpu.power", group: "gpu", kind: "watts", min: 0, max: 175 }
const usual = { interval: 1000, gauges: {} }

test("a reading is judged at once, and by its own levels", () => {
  assert.equal(Dials.severity(usual, temp, 79.9), "")
  assert.equal(Dials.severity(usual, temp, 80), "warning")
  assert.equal(Dials.severity(usual, temp, 95), "critical")
  assert.equal(Dials.severity(usual, memory, 75), "warning")
  assert.equal(Dials.severity(usual, power, 9999), "")
  assert.equal(Dials.severity(usual, temp, undefined), "")
  const own = { interval: 1000, gauges: { "cpu.temp": { warnAt: 0, critAt: 60 }, "gpu.power": { warnAt: 150 } } }
  assert.equal(Dials.severity(own, temp, 59), "")
  assert.equal(Dials.severity(own, temp, 60), "critical")
  assert.equal(Dials.severity(own, power, 160), "warning")
})

test("readings", () => {
  assert.equal(Dials.fraction(60, temp), 0.5)
  assert.equal(Dials.fraction(undefined, temp), 0)
  assert.equal(Dials.fraction(5, undefined), 0)
  assert.equal(Dials.fraction(900, usage), 1)
  assert.equal(Dials.fraction(1, { kind: "bits", min: 0, max: 100 }), 0.1)
  assert.deepEqual(Dials.parts("bits", 12.34e6), { number: "12", unit: "Mbit/s" })
  assert.deepEqual(Dials.parts("bytes", 1.5 * 1048576), { number: "1.5", unit: "MiB/s" })
  assert.deepEqual(Dials.parts("percent", 14.2, "8.9 / 62 GiB"), { number: "8.9", unit: "GiB" })
  assert.deepEqual(Dials.parts("percent", 14.2), { number: "14", unit: "%" })
  assert.deepEqual(Dials.parts("celsius", undefined), { number: "\u{2013}", unit: "" })
})

test("counting from one reading to the next", () => {
  const from = { "cpu.usage": 30, "gpu.temp": 50, "cpu.cores": [1, 2], "disk.temp": null }
  const to = { "cpu.usage": 80, "gpu.temp": 40, "cpu.cores": [3, 4], "disk.temp": 45, "fan.a.1": 900 }
  const at = share => Dials.between(from, to, share)
  assert.deepEqual([0, 0.2, 0.4, 0.6, 0.8, 1].map(share => Math.round(at(share)["cpu.usage"])), [30, 40, 50, 60, 70, 80])
  assert.equal(at(0.5)["gpu.temp"], 45)
  assert.deepEqual(at(1), to)
  // What is new or not a number is there at once, and what is gone is gone.
  assert.deepEqual(at(0.2)["cpu.cores"], [3, 4])
  assert.equal(at(0.2)["disk.temp"], 45)
  assert.equal(at(0.2)["fan.a.1"], 900)
  assert.deepEqual(Dials.between({ "cpu.usage": 30 }, {}, 0.5), {})
  assert.deepEqual(Dials.between({}, { "cpu.usage": null }, 0.5), { "cpu.usage": null })
  assert.deepEqual(from["cpu.usage"], 30)

  // Amounts written out, as for memory, count too, unless the unit changes.
  const text = (a, b, share) => Dials.between({ m: a }, { m: b }, share).m
  assert.equal(text("8.0 / 62 GiB", "9.0 / 62 GiB", 0.4), "8.4 / 62 GiB")
  assert.equal(text("8.0 / 62 GiB", "9.0 / 62 GiB", 1), "9.0 / 62 GiB")
  assert.equal(text("900 / 62 MiB", "1.2 / 62 GiB", 0.4), "1.2 / 62 GiB")
  assert.equal(text(undefined, "9.0 / 62 GiB", 0.4), "9.0 / 62 GiB")
})
