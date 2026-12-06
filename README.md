# Spielbericht

Digitaler Spielberichtsbogen für das Trainerteam im NLZ des SSV Ulm 1846 – installierbare,
offlinefähige Web-App. Vorlage ist der Prototyp in [`reference/prototyp.html`](reference/prototyp.html).

Architektur, Datenmodell und Phasen: [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md).

## Entwickeln

```bash
npm install
npm run dev          # http://localhost:5173
npm run check        # Lint, Typprüfung, Unit- und Golden-Tests
npm run test:e2e     # Playwright auf Handy (390 × 844) und Desktop
```

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/domain` | Fachlogik 1:1 aus dem Prototyp: Aufstellung, Einsatzzeiten, Spielstände, Saisonstatistik, CSV |
| `src/domain/pdf` | PDF-Generator ohne Bibliothek – Layout des Papierbogens |
| `src/components`, `src/styles` | Oberfläche im Stil des Prototyps |
| `tests/golden` | Vergleich mit dem Original-Prototyp (PDF Byte für Byte identisch) |
| `tests/unit` | Unit-Tests mit von Hand nachgerechneten Werten |
| `e2e` | Playwright-Tests |
