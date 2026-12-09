# Guida all'Uso

Questa guida illustra l'utilizzo quotidiano, le scorciatoie da tastiera, le preferenze grafiche e la risoluzione dei problemi per **TileWindows** su **GNOME Shell 50 / 51**.

---

## 1. Funzionamento del Tiling Master/Stack

TileWindows gestisce automaticamente fino a **3 finestre affiancate per spazio di lavoro**, senza alberi di divisione complessi da configurare:

- **1 finestra:** Occupa tutta l'area utile dello schermo (rispettando il gap configurato).
- **2 finestre:** Colonna sinistra **Principale** (**2/3** della larghezza) + colonna destra **Stack** (**1/3**). Attiva **Divisione 50/50** nelle Preferenze per dividere lo schermo a metà (**50% / 50%**); la modifica si applica subito a tutti gli spazi di lavoro.
- **3 finestre:** Colonna sinistra **Principale** (**2/3** come predefinito, oppure **50%** con **Divisione 50/50** attiva) + colonna destra **Stack** divisa verticalmente in due (sopra/sotto). Se un'app nello stack ha un'altezza minima elevata, la divisione si adatta automaticamente per evitare tagli.
- **4ª finestra (Overflow):** Viene spostata automaticamente su uno spazio di lavoro vuoto oppure ne apre uno nuovo.
- **Scambio Drag & Drop:** Trascina con il mouse una finestra affiancata sopra un'altra sullo stesso desktop per scambiarle di posto.
- **Finestre massimizzate e dialoghi:** Le app aperte massimizzate (es. browser) vengono automaticamente demassimizzate e inserite nel layout; dialoghi modali e finestre di utilità restano flottanti.
- **Persistenza dopo blocco/sospensione:** L'ordine delle finestre viene salvato in `saved-state` e ripristinato automaticamente allo sblocco o al risveglio dallo standby.

---

## 2. Scorciatoie da Tastiera

Puoi personalizzare le scorciatoie in **Estensioni GNOME → TileWindows → Preferenze → Scorciatoie** (oppure con `gnome-extensions prefs tilewindows@enricob`):

| Scorciatoia | Azione |
| :--- | :--- |
| `Super + Invio` / `Super + Invio (tastierino)` | Scambia la finestra attiva con la principale |
| `Super + Frecce` | Scambia le finestre mantenendo il tiling attivo |
| `Super + Alt + Sinistra / Destra / Su / Giù` | Sposta il focus nella direzione scelta |
| `Super + Shift + F` | Attiva/disattiva finestra flottante sulla finestra attiva |
| `Super + Shift + T` | Sospendi / riprendi il tiling automatico |
| `Ctrl + Alt + Maiusc + Frecce` | Sposta la finestra attiva tra spazi di lavoro |

> **Suggerimento:** Nelle Preferenze, clicca su una scorciatoia per registrare una nuova combinazione. Premi **Esc** per annullare oppure **Backspace** per disattivarla.

---

## 3. Preferenze Grafiche

Apri le preferenze dall'app **Estensioni** oppure lanciando `gnome-extensions prefs tilewindows@enricob`.

### Scheda Generale — Tiling
| Opzione | Predefinito | Descrizione |
| :--- | :---: | :--- |
| **Tiling attivo** | `Attivo` | Attiva o sospende globalmente il tiling automatico |
| **Divisione 50/50** | `Disattivo` | Divide lo schermo al 50% invece del layout predefinito 2/3 e 1/3 |
| **Spazio tra le finestre (px)** | `8 px` | Spaziatura intorno e tra le finestre (`0–64 px`) |
| **Durata animazione (ms)** | `150 ms` | Durata delle transizioni (`0–1000 ms`, `0` = disattivata) |

### Scheda Generale — Bordo finestra attiva
| Opzione | Predefinito | Descrizione |
| :--- | :---: | :--- |
| **Spessore bordo (px)** | `3 px` | Spessore del bordo luminoso sulla finestra attiva (`0–16 px`, `0` = disattivato) |
| **Raggio angoli (px)** | `15 px` | Raggio interno degli angoli per seguire la finestra (`0–32 px`, `15 px` = predefinito GNOME/Libadwaita) |
| **Usa il colore di accento di sistema** | `Attivo` | Usa automaticamente il colore di accento configurato in GNOME |
| **Colore bordo personalizzato** | `#3584e4` | Selettore colore manuale (attivo se disabiliti il colore di accento di sistema) |

### Scheda Generale — Gesti
| Opzione | Predefinito | Descrizione |
| :--- | :---: | :--- |
| **Inverti swipe su trackpad per cambio desktop** | `Disattivo` | Inverte la direzione dello swipe orizzontale tra desktop sul trackpad |
| **Scorrimento circolare dei desktop** | `Disattivo` | Cicla tra il primo e l'ultimo desktop (sia da tastiera sia da trackpad) |
| **Lascia desktop vuoto alla chiusura** | `Attivo` | Passa al desktop pieno più vicino quando chiudi l'ultima finestra |

---

## 4. Risoluzione dei Problemi

| Problema | Soluzione |
| :--- | :--- |
| **L'estensione non appare subito dopo l'installazione su Wayland** | Su Wayland GNOME Shell carica le nuove estensioni solo dopo un **logout e nuovo login**. |
| **Errore di versione non compatibile** | Controlla la tua versione con `gnome-shell --version`. TileWindows dichiara ufficialmente il supporto per GNOME Shell **50** e **51** in `metadata.json`. |
| **Controllare i log in tempo reale** | Esegui `journalctl -f -o cat /usr/bin/gnome-shell` nel terminale per visualizzare eventuali messaggi dell'estensione. |
| **Ripristinare tutte le impostazioni ai valori predefiniti** | Esegui `dconf reset -f /org/gnome/shell/extensions/tilewindows/` nel terminale. |
