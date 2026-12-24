# Green Goblin · Pumpkin Radar

Caccia al tesoro in casa per due: il **Cacciatore** usa il telefono come radar, il **Goblin Master** guida la caccia dalla centrale di controllo.

- `index.html`, `css/`, `js/`, `assets/`: sito statico, nessuna dipendenza.
- `js/net.js`: collegamento realtime con adattatori intercambiabili (Claude room+db, BroadcastChannel locale, MQTT su broker pubblici gratuiti per il sito pubblico).
- Prova locale: `python3 -m http.server` e apri due schede dello stesso browser.

## Pubblicazione

Sito statico: basta servirlo da GitHub Pages (Settings → Pages → Deploy from a branch). I due giocatori aprono lo stesso link e usano lo stesso codice partita (`?c=CODICE` lo precompila).
