const fm = FileManager.local()
const path = fm.joinPath(fm.documentsDirectory(), "planning.json")

// Lancé dans l'app : importe le planning copié
if (!config.runsInWidget) {
  try {
    const d = JSON.parse(Pasteboard.paste())
    if (d.planning) fm.writeString(path, JSON.stringify(d.planning))
  } catch (e) {}
}

const data = fm.fileExists(path) ? JSON.parse(fm.readString(path)) : {}
const now = new Date()
const key = now.getFullYear() + "-" +
  String(now.getMonth() + 1).padStart(2, "0") + "-" +
  String(now.getDate()).padStart(2, "0")
const day = data[key]

const w = new ListWidget()
const title = w.addText(now.toLocaleDateString("fr-FR",
  { weekday: "long", day: "numeric", month: "long" }))
title.font = Font.boldSystemFont(16)
w.addSpacer(8)

function line(label, start, end, pause) {
  let text = "Repos"
  if (start || end) {
    text = (start || "?") + " – " + (end || "?")
    if (+pause) text += " (pause " + pause + " min)"
  }
  w.addText(label + " : " + text).font = Font.systemFont(14)
}

if (day) {
  line("Matin", day.a, day.b, day.p)
  line("Après-midi", day.c, day.d, day.q)
} else {
  w.addText("Aucun horaire saisi")
}

w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000)
Script.setWidget(w)
if (!config.runsInWidget) await w.presentMedium()
Script.complete()
