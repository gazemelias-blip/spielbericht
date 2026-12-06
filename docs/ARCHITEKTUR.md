# Architektur

Stand: Phase 1. Wird mit jeder Phase fortgeschrieben.

## Überblick

```
Handy / Browser (installierbare App)
 ├─ Oberfläche (React) ──liest/schreibt──▶ IndexedDB auf dem Gerät   ← läuft komplett offline
 │                                          └─ Warteschlange ungesendeter Änderungen
 └─ Synchronisierung ── senden / abholen ──▶ Supabase Frankfurt (Postgres, RLS, Auth)
                    ◀── Live-Updates, wenn online
 Service Worker: App, Schriften, Icons im Cache → startet ohne Netz
 Vercel: liefert nur die statischen App-Dateien aus, keine Spielerdaten
```

- **Gerät zuerst:** Jede Eingabe landet sofort in IndexedDB, die Oberfläche wartet nie aufs Netz.
- **Fachlogik 1:1:** `src/domain` entspricht Funktion für Funktion dem Prototyp. Golden-Tests
  laden den Prototyp in jsdom und vergleichen Ergebnisse (PDF Byte für Byte, `norm`, `seasonData`).
- **Schriften lokal** (`@fontsource`), kein Google-Fonts-CDN: offline nutzbar, DSGVO.
- **Keine Mails:** Anmeldung über Einladungscodes pro Gerät (siehe unten).

## Datenmodell

```
teams          id, name (U13 …)
team_members   team_id, user_id, rolle ('trainer' | 'leitung'), geraetename
team_invites   team_id, code_hash, rolle, erstellt_von, gueltig_bis, eingeloest_von/_am
players        id, team_id · Inhalt: Vorname/Kürzel, Rückennummer, archiviert ─┐
matches        id, team_id · Inhalt: Stammdaten, Spielkader je Team A/B, Notiz  │ synchronisiert
match_periods  id, team_id, match_id, feld, abschnitt · Inhalt: Formation,      │ (data jsonb +
               Aufstellung, Gegner-Formation, Besonderheiten, Spieluhr          │  vers jsonb,
match_events   id, team_id, match_id, feld, abschnitt · Inhalt: Tor/Gegentor/   │  gelöscht,
               Wechsel mit Minute, Spielern, Entstehung                        ─┘  updated_at)
```

1. **Spiel in drei Tabellen** statt einem Dokument: Tore und Wechsel sind eigene Zeilen, gleichzeitige
   Eingaben zweier Trainer erzeugen einfach zwei Zeilen.
2. **Feldgenaues Zusammenführen:** Jede Angabe (z. B. „Position 3“, „Notiz Abschnitt 2“) trägt einen
   Zeitstempel (hybride Uhr). Neuer gewinnt, unabhängige Änderungen bleiben beide erhalten.
3. **Spieler per ID** (`PlayerRef`), Gastspieler als `g:<Name>` nur im Spiel. Die Fachlogik vergleicht
   Referenzen nur; Namen kommen über einen `Label`-Resolver (Test: IDs + Resolver ⇒ identisches PDF).
4. **Löschen als Grabstein:** Inhalt wird sofort geleert, Markierung bleibt 30 Tage für Offline-Geräte.
5. **`team_id` an jeder Zeile** für einfache, schnelle RLS-Regeln.
6. **Archivieren statt Entfernen** im Kader; endgültiges Löschen (DSGVO) separat.
7. **Saison** wird aus dem Datum abgeleitet (1.7.–30.6.), zusätzlicher Statistikfilter.

## Anmeldung ohne Mail (Vorschlag, Entscheidung vor Phase 3)

- Trainer erzeugt in der App einen Einladungscode (einmalig, 7 Tage gültig, mit Rolle), teilt ihn z. B. per WhatsApp.
- Kollege tippt den Code in der App ein → anonyme Supabase-Anmeldung + Einlösen → Mitglied mit Rolle.
- Jedes Gerät ist eine eigene Anmeldung; Trainer sehen und entfernen Geräte. Verlorenes Gerät → neuer Code.
- In der Datenbank liegt nur der Hash des Codes. Wer keinen gültigen Code hat, sieht nichts (RLS).

## Sicherheit

- Strikte Content-Security-Policy und weitere Header in `vercel.json` (auch in `vite preview` aktiv).
- CSV-Export schützt vor Formel-Injection (Abweichung vom Prototyp, bewusst).
- RLS: lesen = Mitglied des Teams, schreiben = Trainer, Rolle „leitung“ nur lesen.

## Phasen

| Phase | Inhalt | Stand |
|---|---|---|
| 0 | Repo, Vite + React + TS, Tests, CI, Vercel | erledigt |
| 1 | Fachlogik, PDF, CSV in TypeScript, Golden-Tests | erledigt |
| 2 | Oberfläche lokal + PWA (IndexedDB, installierbar, offline) | offen |
| 3 | Supabase: Schema, RLS, Anmeldung, Teams, Einladungen | offen |
| 4 | Synchronisierung, Live-Updates, Statusanzeige | offen |
| 5 | DSGVO (Export/Löschen), Härtung, Produktion nach OK | offen |
