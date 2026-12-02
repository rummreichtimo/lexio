# Lexio – Englischer Wortschatz B1–C2

Eine installierbare Web-App (PWA) für deutschsprachige Lernende, die bereits gut Englisch sprechen und ihren Wortschatz gezielt erweitern wollen. Kostenlos, ohne Werbung, ohne Konto, ohne Limits – alles läuft lokal im Browser.

## Starten

Voraussetzung: [Node.js](https://nodejs.org) (nur für den mitgelieferten Mini-Server, keine Abhängigkeiten).

```powershell
node server.mjs
```

Dann <http://localhost:5173> öffnen. Jeder andere statische Webserver funktioniert ebenso. Direkt als Datei (`file://`) lässt sich die App nicht öffnen, weil Browser dort keine ES-Module laden.

## Auf dem iPhone installieren

Für „Zum Home-Bildschirm“ inklusive Offline-Betrieb braucht die App eine **HTTPS-Adresse**. Kostenlos geht das z. B. mit GitHub Pages, Netlify oder Cloudflare Pages: einfach den gesamten Ordner hochladen (ohne Build-Schritt).

1. Seite in **Safari** öffnen.
2. **Teilen** → **Zum Home-Bildschirm**.
3. Lexio startet danach wie eine App. Installiert schützt iOS den gespeicherten Fortschritt vor der automatischen Löschung, die Safari bei Websites nach 7 Tagen ohne Nutzung vornimmt.

Im selben WLAN kannst du die lokale Version auch über die vom Server angezeigte IP-Adresse testen (ohne Offline-Modus).

## Funktionen

- **Lernpfad** mit 4 Abschnitten (B1, B2, C1, C2), 48 thematischen Einheiten, Lektionen, Wiederholungsstationen, Zwischenprüfungen (75 %) und Abschlussprüfungen (80 %). Stationen werden nacheinander freigeschaltet, gesperrte Abschnitte lassen sich per Sprungtest erreichen.
- **Einstufungstest** (adaptiv, ca. 15–30 Fragen) bestimmt den Startabschnitt. Wörter darunter gelten als bekannt und kommen nur selten in Wiederholungen. Falsch beantwortete landen im Fehlertraining.
- **14 Übungstypen:** Neues Wort, EN→DE und DE→EN (Auswahl und Eintippen), Definition zuordnen, Lückentext (Auswahl und Eintippen), Paare verbinden, Definitionen zuordnen, Synonyme, Gegenteile, Hörverständnis (Auswahl und Diktat), Aussprache per Spracherkennung.
- **Antwortprüfung** akzeptiert Alternativen, Artikel und „sich“ optional, ae/oe/ue statt Umlauten, britische und amerikanische Schreibweise und kleine Tippfehler (Toleranz einstellbar). Echte Verwechslungen wie *affect/effect* zählen nicht als Tippfehler.
- **Spaced Repetition** (SM-2-Variante) mit getrennten Karten für **passiven** (verstehen) und **aktiven** (verwenden) Wortschatz. Schwierige Wörter kommen häufiger, sichere seltener. Fehler werden gespeichert und erst nach zwei richtigen Antworten als behoben gezählt.
- **Adaptiver Schwierigkeitsgrad**: Die laufende Trefferquote steuert, ob eher Auswahl-, Lückentext- oder Tippaufgaben kommen. Abgeschlossene Lektionen lassen sich im **Profi-Modus** (nur aktive Aufgaben) wiederholen.
- **Gamification**: XP, Level, Lernserie, Tagesziel, 3 tägliche Aufgaben, 30 Erfolge mit echtem Fortschritt, Kombo-Bonus, Konfetti und Sounds (abschaltbar).
- **Statistik** aus deinen echten Daten: Wortschatzgröße (passiv, aktiv, gemeistert), XP-Verlauf, Aktivitäts-Heatmap, Lernstand, Fortschritt pro Niveau, Wiederholungsvorschau, schwierigste Wörter.
- **Bibliothek** mit Suche (Deutsch/Englisch), Filtern und Detailansicht. **Eigene Vokabeln** lassen sich anlegen, bearbeiten und löschen.
- **Einstellungen**: Tagesziel, Übungsrichtung, Tippfehler-Toleranz, Akzent (UK/US), Sprechtempo, Hör- und Sprechübungen, Hell/Dunkel/System, Bewegung reduzieren, **Export/Import** als JSON, Zurücksetzen.

## Vokabeln

2.031 Einträge (B1 245 · B2 666 · C1 585 · C2 535). Jeder Eintrag enthält englisches Wort, deutsche Übersetzung, Alternativen, Niveau, Wortart, englische Definition, Beispielsatz, Aussprache (IPA, britisch; bei Redewendungen nur Sprachausgabe) sowie, wo sinnvoll, Synonyme und Gegenteile.

Die Einträge sind eigens für diese App verfasst und stammen nicht aus fremden Datensätzen. Frei lizenzierte Listen mit CEFR-Einstufung *und* geprüften deutschen Übersetzungen gibt es nicht in brauchbarer Qualität. Automatisch geprüft werden Duplikate, Feldanzahl, Lückentext-Ziel und Übersetzungsformat:

```powershell
node tools/validate-data.mjs
```

### Aussprache-Aufnahmen

Alle Wörter haben eine Aufnahme mit der britischen ElevenLabs-Stimme „George“ (Modell `eleven_flash_v2_5`), abgelegt in `audio/` (MP3, zusammen ca. 14 MB). Die App spielt diese Dateien ab und braucht dafür keinen Schlüssel und keine Verbindung zu ElevenLabs. Für Texte ohne Aufnahme (z. B. Beispielsätze) nutzt sie eine englische Gerätestimme, nie eine deutsche.

Neue oder geänderte Vokabeln nachvertonen (fragt den API-Schlüssel ab und erzeugt nur Fehlendes):

```powershell
node tools/generate-audio.mjs
```

Mit `--sentences` werden auch die Beispielsätze vertont, mit `--dry-run` nur die Zeichenzahl geschätzt.

### Eigene Datendateien

`data/*.txt`, eine Zeile pro Eintrag, Felder durch `|` getrennt:

```
english | wortart | ipa | deutsch | alternativen (;) | definition | beispiel mit [Zielform] | synonyme (,) | antonyme (,)
```

`!level B2` setzt das Niveau, `@schluessel | Titel | Beschreibung` beginnt eine Einheit. Neue Dateien in `js/core/vocab.js` (`DATA_FILES`) und `sw.js` (`SHELL`) eintragen und in `sw.js` die `VERSION` erhöhen.

## Technik

- Vanilla JavaScript (ES-Module), HTML, CSS – kein Framework, kein Build, keine externen Dienste.
- Fortschritt in `localStorage`, automatisch gespeichert (auch beim Schließen des Tabs).
- Service Worker: Netzwerk zuerst mit 2,5 s Timeout, sonst Cache – immer aktuell und trotzdem offline nutzbar.
- Sprachausgabe und Spracherkennung über die kostenlose Web Speech API des Geräts. Auf dem iPhone klingen die Stimmen natürlicher, wenn unter *Bedienungshilfen → Gesprochene Inhalte → Stimmen → Englisch* eine „Erweitert“-Stimme geladen ist.

```
index.html, manifest.webmanifest, sw.js, server.mjs
css/      base.css (Tokens, Hell/Dunkel, Controls) · layout.css (Shell, Seiten) · player.css (Lektionen)
js/core/  store · srs · answer · vocab · path · session · learning · gamify · speech · feedback · util
js/ui/    dom · icons · components · shell · player · launch · wordview · theme
js/exercises/  choice · typing · match · intro · speak
js/screens/    home · path · sections · review · library · stats · achievements · settings · profile · onboarding
data/     Vokabeldateien
tools/    validate-data.mjs · answer-test.mjs
```

## Grenzen

- Sprechübungen brauchen einen Browser mit Spracherkennung (Chrome, Edge, Safari). In der installierten iOS-App kann Apple den Mikrofonzugriff einschränken. Die Übung lässt sich jederzeit überspringen und in den Einstellungen abschalten.
- Vibration gibt es nur auf Geräten, die die Vibration-API unterstützen (nicht iOS).
- Daten liegen nur im jeweiligen Browser. Für Gerätewechsel: exportieren und auf dem neuen Gerät importieren.
