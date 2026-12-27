const test = require("node:test")
const assert = require("node:assert/strict")
const { format } = require("../format.js")

const shown = (kind, v) => { const f = format(kind, v); return f.number + "|" + f.unit }

test("a missing sensor shows a dash, a zero reading shows zero", () => {
    assert.equal(shown("speed", undefined), "–|")
    assert.equal(shown("speed", NaN), "–|")
    assert.equal(shown("speed", ""), "–|")
    assert.equal(shown("speed", 0), "0.0|")
})
test("token counts stay short", () => {
    assert.equal(shown("tokens", 0), "0|")
    assert.equal(shown("tokens", 942), "942|")
    assert.equal(shown("tokens", 6174), "6.2k|")
    assert.equal(shown("tokens", 65536), "65.5k|")
    assert.equal(shown("tokens", 131072), "131k|")
    assert.equal(shown("tokens", 999960), "1.0M|")
    assert.equal(shown("tokens", 1048576), "1.0M|")
    assert.equal(shown("tokens", null), "–|")
})
test("speeds keep a decimal only while slow", () => {
    assert.equal(shown("speed", 8.34), "8.3|")
    assert.equal(shown("speed", 42.4), "42|")
    assert.equal(shown("speed", 3035.5), "3.0k|")
    assert.equal(shown("speed", null), "–|")
})
