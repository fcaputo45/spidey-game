# Green Goblin · Pumpkin Radar

Caccia al tesoro in casa per due: il **Cacciatore** usa il telefono come radar, il **Goblin Master** guida la caccia dalla centrale di controllo.

- `index.html`, `css/`, `js/`, `assets/`: sito statico, nessuna dipendenza.
- `js/net.js`: collegamento realtime con adattatori intercambiabili (Claude room+db, BroadcastChannel locale, ntfy.sh sperimentale).
- Prova locale: `python3 -m http.server` e apri due schede dello stesso browser.
