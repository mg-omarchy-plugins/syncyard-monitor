import QtQuick
import qs.Commons
import qs.Commons as Commons
import "."
import "Model.js" as Model
import "format.js" as Format

// How the local model is doing, with its context window as one bar, and how the
// machine under it is. Drawn 900 by 640, on which all sizes here are based, and enlarged to the room
// it is given.
Item {
  id: page

  // Whether anyone can see it. Nothing runs while not.
  property bool live: true
  property bool counted: false
  function count(on) {
    if (counted === on) return
    counted = on
    Server.viewers += on ? 1 : -1
    Machine.viewers += on ? 1 : -1
  }
  onLiveChanged: count(live)
  Component.onCompleted: count(live)
  Component.onDestruction: count(false)

  readonly property color foreground: Commons.Color.popups.text
  readonly property color cachedColor: "#6f5bc4"
  readonly property color inputColor: "#b9a6ff"
  readonly property color outputColor: "#2ee6c0"
  readonly property color cpuColor: "#00ff00"
  readonly property color gpuColor: "#ffaa00"
  readonly property color memoryColor: "#3daee9"
  readonly property int gap: 8
  readonly property real rowHeight: (board.height - gap * 5) / 4
  readonly property real cell: (board.width - gap * 3) / 6
  readonly property int glide: live ? Machine.config.interval : 0

  readonly property var strings: Server.strings
  readonly property var reading: Server.reading
  readonly property var said: Model.status(reading)
  readonly property string statusText: {
    var words = strings.t(said.key)
    if (said.percent !== null) words = words.arg(said.percent)
    return said.waiting > 0 ? strings.t("status.waiting").arg(words).arg(said.waiting) : words
  }
  readonly property bool sized: typeof reading.contextMax === "number" && reading.contextMax > 0
  // Tokens guessed ahead, and how many were right: only when the server counts them.
  readonly property bool drafts: typeof reading.offered === "number"

  component Box: Rectangle {
    color: "transparent"
    radius: Style.cornerRadius
    border.width: 1
    border.color: Util.alpha(page.foreground, 0.3)
  }

  // Dials side by side, each saying of what it is.
  component Dials: Box {
    id: dials
    property var keys: []
    property color ringColor
    width: page.cell * keys.length
    height: page.rowHeight

    Repeater {
      model: dials.keys
      Dial {
        required property string modelData
        required property int index
        x: page.cell * index
        y: 8
        width: page.cell
        size: Math.min(width - 16, page.rowHeight - 40)
        key: modelData
        glide: page.glide
        ringColor: dials.ringColor
      }
    }
  }

  component Words: Text {
    textFormat: Text.PlainText
    color: page.foreground
    font.family: Style.font.family
    font.pixelSize: 18
  }

  // A coloured square and what it stands for in the context bar.
  component Key: Row {
    id: key
    property color paint
    property string text
    spacing: 7
    Rectangle { width: 14; height: 14; color: key.paint; anchors.verticalCenter: parent.verticalCenter }
    Words { text: key.text }
  }

  // One "current / max" pair.
  component Figure: Item {
    id: figure
    property string label
    property string kind: "tokens"
    property var current
    property var max

    width: parent.width / (page.drafts ? 7 : 6)
    height: parent.height

    Column {
      anchors.centerIn: parent
      Words { anchors.horizontalCenter: parent.horizontalCenter; text: page.strings.t("figure." + figure.label) }
      Words {
        anchors.horizontalCenter: parent.horizontalCenter
        width: Math.min(implicitWidth, figure.width - 8)
        elide: Text.ElideRight
        text: Format.format(figure.kind, figure.current).number
        font { pixelSize: page.drafts ? 34 : 38; bold: true }
      }
      Words {
        anchors.horizontalCenter: parent.horizontalCenter
        width: Math.min(implicitWidth, figure.width - 8)
        elide: Text.ElideRight
        text: page.strings.t("figure.of").arg(Format.format(figure.kind, figure.max).number)
        font.pixelSize: 20
      }
    }
  }

  Item {
    id: board
    scale: Math.min(page.height / 640, page.width / 900) || 1
    transformOrigin: Item.TopLeft
    width: page.width / scale
    height: page.height / scale

    // The model, what it is doing, and its context window.
    Box {
      x: page.gap
      y: page.gap
      width: board.width - page.gap * 2
      height: page.rowHeight

      Words {
        id: status
        visible: Server.up
        anchors { right: parent.right; top: parent.top; rightMargin: 14; topMargin: 10 }
        text: page.statusText
        color: page.reading.status === "reading" ? page.inputColor : page.reading.status === "writing" ? page.outputColor : page.foreground
        font { pixelSize: 24; bold: true }
      }
      // Without a server the status takes the name's place.
      Words {
        anchors { left: parent.left; right: Server.up ? status.left : parent.right; top: parent.top; leftMargin: 14; rightMargin: 14; topMargin: 10 }
        text: Server.up ? Server.model : page.statusText
        elide: Text.ElideMiddle
        font { pixelSize: 24; bold: true }
      }

      Rectangle {
        id: bar
        anchors { left: parent.left; right: parent.right; verticalCenter: parent.verticalCenter; margins: 14; verticalCenterOffset: 2 }
        height: 30
        color: Util.alpha(page.foreground, 0.14)
        clip: true

        readonly property var shares: Model.bar(page.reading)

        Row {
          Repeater {
            model: [
              { part: "cached", paint: page.cachedColor },
              { part: "input", paint: page.inputColor },
              { part: "unread", paint: Util.alpha(page.inputColor, 0.35) },
              { part: "output", paint: page.outputColor },
              { part: "other", paint: Util.alpha(page.foreground, 0.4) }
            ]
            Rectangle {
              required property var modelData
              width: bar.width * bar.shares[modelData.part]
              height: bar.height
              color: modelData.paint
              Behavior on width { NumberAnimation { duration: Style.duration(250); easing.type: Easing.OutCubic } }
            }
          }
        }
      }

      Row {
        anchors { left: parent.left; bottom: parent.bottom; leftMargin: 14; bottomMargin: 10 }
        spacing: 24
        Key { paint: page.cachedColor; text: page.strings.t("key.cached") }
        Key { paint: page.inputColor; text: page.strings.t("key.input") }
        Key { paint: page.outputColor; text: page.strings.t("key.output") }
      }
      Words {
        visible: page.sized
        anchors { right: parent.right; bottom: parent.bottom; rightMargin: 14; bottomMargin: 10 }
        text: page.strings.t("free").arg(Format.format("tokens", Math.max(0, page.reading.contextMax - (page.reading.context || 0))).number)
      }
    }

    Box {
      x: page.gap
      y: page.gap * 2 + page.rowHeight
      width: board.width - page.gap * 2
      height: page.rowHeight

      Row {
        anchors { fill: parent; leftMargin: 4; rightMargin: 4 }
        Figure { label: "context"; current: page.reading.context; max: page.reading.contextMax }
        Figure { label: "input"; current: page.reading.input; max: page.reading.contextMax }
        Figure { label: "output"; current: page.reading.output; max: page.reading.outputMax }
        Figure { label: "cached"; current: page.reading.cached; max: page.reading.input }
        Figure { label: "read"; kind: "speed"; current: page.reading.readSpeed; max: page.reading.readBest }
        Figure { label: "write"; kind: "speed"; current: page.reading.writeSpeed; max: page.reading.writeBest }
        Figure { visible: page.drafts; label: "drafts"; current: page.reading.accepted; max: page.reading.offered }
      }
    }

    Dials {
      x: page.gap
      y: page.gap * 3 + page.rowHeight * 2
      keys: ["gpu.usage", "gpu.temp", "gpu.memory", "gpu.power"]
      ringColor: page.gpuColor
    }
    Dials {
      x: page.gap * 2 + page.cell * 4
      y: page.gap * 3 + page.rowHeight * 2
      keys: ["cpu.usage", "cpu.temp"]
      ringColor: page.cpuColor
    }
    Dials {
      x: page.gap
      y: page.gap * 4 + page.rowHeight * 3
      keys: ["memory.usage", "memory.swap", "memory.temp1", "memory.temp2"]
      ringColor: page.memoryColor
    }

    // One bar for each processor thread.
    Box {
      id: cores
      readonly property var values: Array.isArray(Machine.readings["cpu.cores"]) ? Machine.readings["cpu.cores"] : []
      x: page.gap * 2 + page.cell * 4
      y: page.gap * 4 + page.rowHeight * 3
      width: page.cell * 2
      height: page.rowHeight

      Row {
        id: threads
        anchors { fill: parent; margins: 9 }
        spacing: 4

        Repeater {
          model: cores.values.length

          Rectangle {
            id: thread
            required property int index
            property real share: Math.max(0, Math.min(1, (Number(cores.values[index]) || 0) / 100))
            Behavior on share { enabled: page.glide > 0; NumberAnimation { duration: Style.duration(page.glide) } }
            width: (threads.width - threads.spacing * (cores.values.length - 1)) / cores.values.length
            height: threads.height
            color: Util.alpha(page.foreground, 0.14)
            Rectangle {
              anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
              height: parent.height * thread.share
              color: page.cpuColor
            }
          }
        }
      }
    }
  }
}
