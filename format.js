// Turns token counts and speeds into the few characters a figure has room for.

// One decimal below 10, none above, so a value never needs more than 4 characters
// until it reaches four digits.
function short(n) {
    return Math.abs(n) < 9.95 ? n.toFixed(1) : String(Math.round(n))
}

function tokens(n) {
    if (n < 999.5) return String(Math.round(n))
    if (n < 99950) return (n / 1000).toFixed(1) + "k"
    if (n < 999500) return Math.round(n / 1000) + "k"
    return (n / 1e6).toFixed(1) + "M"
}

function format(kind, value) {
    if (value === undefined || value === null || value === "" || !isFinite(Number(value))) {
        return { number: "–", unit: "" }
    }
    const v = Number(value)
    switch (kind) {
    case "tokens":  return { number: tokens(v), unit: "" }
    case "speed":   return { number: v < 999.5 ? short(v) : tokens(v), unit: "" }
    }
    return { number: String(v), unit: "" }
}

if (typeof module !== "undefined") {
    module.exports = { format }
}
