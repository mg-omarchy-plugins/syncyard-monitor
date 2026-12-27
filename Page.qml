import QtQuick
import qs.Commons
import qs.Commons as Commons

// How the local model is doing, and the machine under it. Drawn 900 by 640, on
// which all sizes here are based, and enlarged to the room it is given.
Item {
  id: page

  // Whether anyone can see it. Nothing runs while not.
  property bool live: true

  readonly property color foreground: Commons.Color.popups.text
  readonly property int gap: 8

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  component Box: Rectangle {
    color: "transparent"
    radius: Style.cornerRadius
    border.width: 1
    border.color: Util.alpha(page.foreground, 0.3)
  }

  component Words: Text {
    textFormat: Text.PlainText
    color: page.foreground
    font.family: Style.font.family
    font.pixelSize: 18
  }

  Item {
    id: board
    scale: Math.min(page.height / 640, page.width / 900) || 1
    transformOrigin: Item.TopLeft
    width: page.width / scale
    height: page.height / scale

    Box {
      x: page.gap
      y: page.gap
      width: board.width - page.gap * 2
      height: (board.height - page.gap * 5) / 4

      Words {
        anchors.centerIn: parent
        text: strings.t("status.off")
        font { pixelSize: 24; bold: true }
      }
    }
  }
}
