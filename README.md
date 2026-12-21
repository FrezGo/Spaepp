# Späpp

Geteilte Einkaufslisten für Familie und Freunde, die später automatisch den günstigsten Supermarkt im Umkreis von 10 km für die ganze Liste findet.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `app/` | Handy-App (Expo / React Native). Läuft auf Android, iPhone und als Web-Version im Browser. |
| `server/` | Backend (Node.js, SQLite). Konten, Listen, Einladungen, Live-Sync per WebSocket. Liefert auch die Web-Version der App aus. |
| `deploy/compose.yaml` | Stack für Dockge auf dem Heimserver. |

## Server in Dockge einrichten

1. **Image freigeben:** Bei jedem Push auf `main` baut GitHub Actions das Image `ghcr.io/frezgo/spaepp-server:latest`. Weil das Repo privat ist, ist auch das Image privat. Entweder unter GitHub → Profil → Packages → `spaepp-server` → Package settings die Sichtbarkeit auf *Public* stellen (das Image enthält keine Daten oder Passwörter), oder auf dem Server einmal `docker login ghcr.io` mit einem GitHub-Token (Scope `read:packages`) ausführen.
2. **Stack anlegen:** In Dockge „+ Compose“, Name `spaepp`, Inhalt von [`deploy/compose.yaml`](deploy/compose.yaml) einfügen.
3. **Registrierungscode ändern:** `REGISTRATION_CODE` auf einen langen, zufälligen Code setzen (z. B. 4–5 zufällige Wörter). Nur wer ihn kennt, kann ein Konto anlegen. Diesen Code gibst du Familie und Freunden. Der Standardwert `bitte-aendern` steht öffentlich auf GitHub, also unbedingt ändern.
4. **Starten:** „Deploy“ klicken. Test im Heimnetz: `http://<server-ip>:8080/api/health` sollte `{"ok":true}` zeigen.

## Cloudflare Tunnel

Im Cloudflare-Dashboard (Zero Trust → Networks → Tunnels → dein Tunnel → Public Hostname) einen Hostnamen anlegen, z. B. `spaepp.deine-domain.de`, Service-Typ `HTTP`, URL `<server-ip>:8080`.

Läuft cloudflared selbst als Container, kannst du den Server auch in dessen Netzwerk hängen und im Tunnel `http://spaepp:8080` eintragen. Dabei unter `networks:` beim Dienst `spaepp` immer auch `default` angeben, sonst findet der Server den `importer` nicht mehr (Vorlage steht auskommentiert in [`deploy/compose.yaml`](deploy/compose.yaml)). (Der Preisvergleich liest die Preise notfalls auch direkt aus `data/prices.db`.)

Späpp nutzt nur normales HTTPS und WebSockets, beides leitet cloudflared ohne weitere Einstellungen durch. **Cloudflare Access** (Login-Seite vor der App) bitte für diesen Hostnamen *nicht* aktivieren, sonst kann die Handy-App den Server nicht erreichen. Die App hat ihre eigene Anmeldung.

## Android-App installieren

Bei jeder Änderung an `app/` auf `main` baut GitHub Actions automatisch eine neue APK und legt sie unter **Releases** im Repo ab (`Späpp Android <Nummer>`).

1. Auf GitHub im Repo rechts auf **Releases** gehen und die neueste `spaepp-<Nummer>.apk` herunterladen.
2. Die Datei aufs Handy schicken (z. B. per Messenger oder Cloud) und antippen.
3. Android fragt einmalig, ob Installationen aus dieser Quelle erlaubt sind: zulassen.
4. Neue Versionen werden genauso installiert und ersetzen die alte, die Anmeldung bleibt erhalten.

Die App ist mit einem festen Entwicklungsschlüssel signiert. Das reicht für Familie und Freunde, für den Play Store bräuchte es einen eigenen Schlüssel.

## Benutzen

- **Am Computer:** `https://spaepp.deine-domain.de` im Browser öffnen.
- **Am Handy:** Beim ersten Start die Server-Adresse `spaepp.deine-domain.de` eintragen, registrieren (mit Registrierungscode), fertig.
- **Liste teilen:** Liste öffnen → Einstellungen → „Jemanden einladen“. Der Code ist 7 Tage gültig und wird in der App unter „Beitreten“ eingegeben.
- Jede Liste hat genau einen Standort (GPS oder Adresssuche). Er bestimmt, welche Märkte verglichen werden.
- **Paulaner-Spezi-Tracker:** Die grüne Karte auf der Startseite zeigt den besten Preis für einen Kasten (20 × 0,5 l, ohne Pfand) im Umkreis einer Liste mit Standort. Antippen zeigt Preisverlauf, Preise je Markt und „Preis aus dem Laden melden“. Der Importer sucht jede Nacht nach „Paulaner Spezi“; Kastenpreise gibt es online aber selten, gemeldete Preise füllen die Lücken.

## Sicherheit

- **Keine Portweiterleitung am Router.** Der Cloudflare-Tunnel reicht; mit Tunnel kann der `ports:`-Block im Stack ganz weg.
- TrueNAS-Oberfläche, Dockge und SSH nie ins Internet stellen (höchstens über Cloudflare Access mit Login).
- Regelmäßig TrueNAS-Updates einspielen und im Stack „Update“ drücken, damit die neuesten Images laufen.
- Zwei-Faktor-Anmeldung bei GitHub und Cloudflare einschalten: wer das GitHub-Konto hat, könnte eine falsche App-Version verteilen.
- Der Server bremst nach zu vielen falschen Passwörtern, Registrierungs- oder Einladungscodes (HTTP 429) und läuft im Container ohne root-Rechte. Anmeldungen laufen nach 180 Tagen ohne Benutzung ab.
- Die Android-App wird mit dem eigenen Schlüssel aus den Repository-Secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` signiert (ohne sie mit dem öffentlichen Debug-Schlüssel). Dank Schlüssel-Rotation (APK Signature Scheme v3, `.github/scripts/sign-apk.sh`) kommt die erste Version mit dem eigenen Schlüssel als ganz normales Update, niemand muss neu installieren oder sich neu anmelden. Jeder Build prüft im Emulator, dass er sich über die zuletzt veröffentlichte Version installieren lässt.

## Backup

Alle Daten liegen im Stack-Ordner unter `data/` (`spaepp.db`). Diesen Ordner regelmäßig sichern, z. B. per TrueNAS-Snapshot.

## Entwicklung

```bash
cd server && npm install && npm test     # Backend-Tests
REGISTRATION_CODE=test npm start          # Backend auf :8080

cd app && npm install
npx expo start                            # App in Expo Go oder im Browser
npx tsc --noEmit && npx expo lint         # Typprüfung und Lint
```
