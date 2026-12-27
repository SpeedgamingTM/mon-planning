// ===== À REMPLIR =====
const REPO = "TON-PSEUDO/planning-data"   // dépôt privé des horaires
const TOKEN = "COLLE-TON-JETON-ICI"
// =====================

const fm = FileManager.local()
const dir = fm.documentsDirectory()
const path = fm.joinPath(dir, "planning.json")
const pausePath = fm.joinPath(dir, "pause.json")
const PAUSE_ID = "planning-pause"
const q = args.queryParameters || {}

// Lit le planning sur GitHub (copie locale en secours si hors ligne)
async function loadData() {
  try {
    const r = new Request("https://api.github.com/repos/" + REPO + "/contents/planning.json")
    r.headers = { Authorization: "Bearer " + TOKEN, Accept: "application/vnd.github.raw+json" }
    const d = await r.loadJSON()
    if (d && typeof d === "object" && !d.message) {
      fm.writeString(path, JSON.stringify(d))
      return d
    }
  } catch (e) {}
  return fm.fileExists(path) ? JSON.parse(fm.readString(path)) : {}
}
const data = await loadData()

const now = new Date()
const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000)
const keyOf = d => d.getFullYear() + "-" +
  String(d.getMonth() + 1).padStart(2, "0") + "-" +
  String(d.getDate()).padStart(2, "0")
const toMin = t => { const [h, m] = t.split(":"); return +h * 60 + +m }
const nowMin = now.getHours() * 60 + now.getMinutes()

// Pause en cours ?
let pauseEnd = null
try {
  if (fm.fileExists(pausePath)) {
    const e = JSON.parse(fm.readString(pausePath)).end
    if (e > now.getTime()) pauseEnd = new Date(e)
  }
} catch (e) {}

// Jour affiché : passe à demain dès que la dernière période est finie
let shown = now
let day = data[keyOf(now)]
let isTomorrow = false
const lastEnd = day && (day.d || day.b)
if (lastEnd && nowMin >= toMin(lastEnd)) {
  shown = tomorrow
  day = data[keyOf(tomorrow)]
  isTomorrow = true
}

// Fin de la journée en cours (pour le minuteur)
let endDate = null
if (!isTomorrow && lastEnd) {
  endDate = new Date(now)
  endDate.setHours(0, toMin(lastEnd), 0, 0)
}

// Période en cours (celle dont on affiche la pause)
let activeMorning = true
if (day) {
  const hasAfternoon = day.c || day.d
  const hasMorning = day.a || day.b
  if (isTomorrow) activeMorning = !!hasMorning || !hasAfternoon
  else activeMorning = !!hasMorning && (!hasAfternoon || (day.b ? nowMin < toMin(day.b) : false))
}

// Toucher le widget : lance (ou annule) la pause
if (q.pause && !config.runsInWidget) {
  if (pauseEnd) {
    fm.remove(pausePath)
    await Notification.removePending([PAUSE_ID])
    pauseEnd = null
  } else if (!isTomorrow && day) {
    const m = +(activeMorning ? day.p : day.q) || 0
    if (m > 0) {
      pauseEnd = new Date(now.getTime() + m * 60 * 1000)
      fm.writeString(pausePath, JSON.stringify({ end: pauseEnd.getTime() }))
      const n = new Notification()
      n.identifier = PAUSE_ID
      n.title = "Fin de la pause"
      n.body = "C'est l'heure de reprendre."
      n.sound = "default"
      n.setTriggerDate(pauseEnd)
      await n.schedule()
    }
  }
}

const compact = (config.widgetFamily || "").startsWith("accessory")
const range = (s, e) => (s || e) ? (s || "?") + "-" + (e || "?") : "Repos"
const w = new ListWidget()
w.url = URLScheme.forRunningScript() + "&pause=1"

function addCountdown(stack, label, date, size, bold) {
  const lab = stack.addText(label)
  lab.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size)
  lab.lineLimit = 1
  const t = stack.addDate(date)
  t.applyTimerStyle()
  t.font = Font.boldSystemFont(size)
  t.lineLimit = 1
}

if (compact) {
  // Écran verrouillé : 3 lignes courtes
  w.setPadding(0, 0, 0, 0)
  const pause = day ? (activeMorning ? day.p : day.q) : 0
  const pauseText = +pause ? " · pause " + pause + " min" : ""
  if (pauseEnd) {
    const row = w.addStack()
    row.layoutHorizontally()
    addCountdown(row, "Pause ", pauseEnd, 11, true)
  } else if (endDate) {
    const row = w.addStack()
    row.layoutHorizontally()
    addCountdown(row, "Fin dans ", endDate, 11, true)
    if (pauseText) {
      const p = row.addText(pauseText)
      p.font = Font.boldSystemFont(11)
      p.lineLimit = 1
    }
  } else {
    const h = w.addText((isTomorrow ? "Demain " : "") +
      shown.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) +
      pauseText)
    h.font = Font.boldSystemFont(11)
    h.minimumScaleFactor = 0.5
    h.lineLimit = 1
  }
  if (day) {
    const l1 = w.addText("Matin " + range(day.a, day.b))
    const l2 = w.addText("Après-midi " + range(day.c, day.d))
    l1.font = Font.systemFont(12)
    l2.font = Font.systemFont(12)
    ;(activeMorning ? l1 : l2).font = Font.boldSystemFont(12)
    for (const l of [l1, l2]) { l.minimumScaleFactor = 0.5; l.lineLimit = 1 }
  } else {
    const n = w.addText("Aucun horaire saisi")
    n.font = Font.systemFont(12)
    n.lineLimit = 1
  }
} else {
  // Écran d'accueil
  w.setPadding(10, 12, 10, 12)
  const dateText = shown.toLocaleDateString("fr-FR",
    { weekday: "long", day: "numeric", month: "long" })
  const top = w.addStack()
  top.layoutHorizontally()
  top.centerAlignContent()
  const title = top.addText((isTomorrow ? "Demain · " : "") + dateText)
  title.font = Font.boldSystemFont(14)
  title.minimumScaleFactor = 0.6
  title.lineLimit = 1
  if (pauseEnd) {
    top.addSpacer()
    addCountdown(top, "Pause ", pauseEnd, 13, true)
  } else if (endDate) {
    top.addSpacer()
    addCountdown(top, "Fin dans ", endDate, 13, false)
  }
  w.addSpacer(6)

  const block = (label, start, end, pause, active) => {
    const l = w.addText(label)
    l.font = Font.systemFont(11)
    l.textOpacity = active ? 1 : 0.7
    const t = w.addText((start || end) ? (start || "?") + " - " + (end || "?") : "Repos")
    t.font = Font.boldSystemFont(18)
    t.minimumScaleFactor = 0.5
    t.lineLimit = 1
    if (active && +pause) {
      const p = w.addText("pause " + pause + " min")
      p.font = Font.systemFont(11)
      p.lineLimit = 1
    }
    w.addSpacer(4)
  }

  if (day) {
    block("Matin", day.a, day.b, day.p, activeMorning)
    block("Après-midi", day.c, day.d, day.q, !activeMorning)
  } else {
    w.addText("Aucun horaire saisi")
  }
}

// Rafraîchissement : prochaine fin de période / de pause, ou 15 min au plus
let next = new Date(now.getTime() + 15 * 60 * 1000)
if (!isTomorrow && day) {
  for (const e of [day.b, day.d]) {
    if (e && toMin(e) > nowMin) {
      const d = new Date(now)
      d.setHours(0, toMin(e) + 1, 0, 0)
      if (d < next) next = d
    }
  }
}
if (pauseEnd) {
  const pe = new Date(pauseEnd.getTime() + 1000)
  if (pe < next) next = pe
}
w.refreshAfterDate = next
Script.setWidget(w)
if (!config.runsInWidget) await w.presentMedium()
Script.complete()
