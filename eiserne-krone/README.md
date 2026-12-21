# Eiserne Krone

*Könige sterben. Dynastien überdauern.*

Dark-Medieval-Grand-Strategy für iPhone und iPad als HTML5-Web-App: ein kleines Königreich auf einer prozeduralen
Hexagon-Welt regieren, Wirtschaft und Arbeitskräfte lenken, Land nehmen, Kriege führen – Monat für Monat, offline, ohne
Werbung oder Käufe.

## Starten
```
npm install
npm run dev        # Entwicklungsserver, im Browser öffnen (auch im WLAN per IP)
npm run build      # statischer Build nach dist/ (beliebig hostbar)
npm run preview    # Build lokal ansehen
```

## Prüfen
```
npm run typecheck && npm test        # Unit-, Integrations- und Simulationstests
npm run build && npm run e2e         # Browser-Durchlauf (Chromium/Playwright)
npm run sim -- 100 4                 # Headless-Balancing-Simulation
```

## Dokumentation
`AGENTS.md` (Einstieg für jeden KI-Assistenten) · `CLAUDE.md` (Regeln) · `PROJECT_STATUS.md` · `GAME_DESIGN.md` · `ARCHITECTURE.md` · `DATA_MODELS.md` · `BALANCING.md` ·
`AI_DESIGN.md` · `ART_DIRECTION.md` · `TESTING.md` · `ROADMAP.md` · `CHANGELOG.md`

## Spätere iOS-App (noch nicht umgesetzt)
Geplant über Capacitor: `npm i @capacitor/core @capacitor/ios`, `npx cap init`, `npm run build`, `npx cap add ios`,
`npx cap open ios`, in Xcode Signierung einrichten und auf Gerät testen. Native Funktionen (Haptik, Dateiexport,
Lebenszyklus) kommen hinter eine Plattform-Abstraktion. Erst nach erfolgreichem Build und Gerätetest gilt die App als fertig.
