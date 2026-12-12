# TileWindows per GNOME Shell

> **[Read in English](README.md)** | **Piattaforma:** Linux — GNOME Shell 50 / 51 (Wayland & X11) | **Licenza:** GPL-3.0-or-later

**Download Diretti (Ultima Release):**
- **[Scarica il Pacchetto Estensione (`.zip`)](https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/tilewindows@enricob.shell-extension.zip)**
- **[Scarica Manuale Completo — Italiano (PDF)](https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/Manuale_IT.pdf)**
- **[Download Complete Manual — English (PDF)](https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/Manual_EN.pdf)**
- **[Tutti i file della Release](https://github.com/Castore1977/gnome-tilewindows/releases/latest)**

---

Un'estensione di **tiling Master/Stack** leggera e prevedibile per **GNOME Shell 50 e 51**, completa di preferenze grafiche GTK4/Libadwaita, interfaccia in italiano, animazioni fluide, bordo di focus con colore d'accento di sistema e controlli per i gesti dei desktop virtuali.

## Funzionalità Principali

- **Layout Master/Stack (massimo 3 finestre per spazio di lavoro):**
  - **1 finestra:** piena area utile (con spaziatura configurabile).
  - **2 finestre:** 2/3 a sinistra (**Principale**) + 1/3 a destra (**Stack**), con opzione **Divisione 50/50** attivabile nelle Preferenze.
  - **3 finestre:** 2/3 a sinistra (**Principale**) + 1/3 a destra diviso in due (sopra/sotto) — oppure 50/50 se l'opzione è attiva — con adattamento automatico per le app con altezza minima elevata.
  - **Overflow alla 4ª finestra:** apre automaticamente la 4ª finestra in uno spazio di lavoro vuoto o ne crea uno nuovo (rispettando `workspaces-only-on-primary` di GNOME: la 4ª finestra su un monitor secondario pieno passa al monitor principale).
- **Supporto Multi-Monitor:** Tiling indipendente per ogni monitor, trascinamento fluido tra monitor (apertura a schermo intero su monitor vuoto), scorciatoia `Ctrl+Alt+Invio` per spostare la finestra attiva sull'altro monitor e focus direzionale tra monitor (`Super+Alt+Frecce`).
- **Scambio Drag & Drop:** Trascina una finestra affiancata sopra un'altra sullo stesso desktop per scambiarle di posto.
- **Bordo Finestra Attiva:** Spessore regolabile (`0–16 px`) e raggio angoli (`0–32 px`, predefinito `15 px` allineato alle finestre GNOME/Libadwaita), coordinato automaticamente al colore d'accento di GNOME oppure personalizzato.
- **Animazioni Fluide:** Durata transizione configurabile (`0–1000 ms`, `0` per disattivarle).
- **Gesti e Spazi di Lavoro:** Inversione opzionale dello swipe su trackpad e scorrimento circolare tra primo e ultimo desktop (tastiera e trackpad).
- **Persistenza Layout:** Conserva l'ordine delle finestre anche dopo blocco schermo e sospensione.
- **Controllo Completo da Tastiera:** Scorciatoie personalizzabili dalla finestra Preferenze (`Super+Invio` / `Super+Invio tastierino`, `Ctrl+Alt+Invio` / `Ctrl+Alt+Invio tastierino`, `Super+Frecce`, `Super+Alt+Frecce`, `Super+Shift+F`, `Super+Shift+T`).

---

## Documentazione

Leggi le guide direttamente qui su GitHub oppure scarica i **Manuali PDF completi** dai link in alto:

- **Italiano:** [Guida all'Installazione](docs/it/installazione.md) · [Guida all'Uso](docs/it/guida-uso.md)
- **English:** [Installation Guide](docs/en/installation.md) · [User Guide](docs/en/user-guide.md)

---

## Avvio Rapido (Linux / GNOME Shell 50–51)

### Opzione 1 — Installa lo `.zip` pronto (più veloce)
```bash
curl -LO https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/tilewindows@enricob.shell-extension.zip
gnome-extensions install --force tilewindows@enricob.shell-extension.zip
```
Poi **esci e rientra nella sessione** (necessario su Wayland) e abilitala:
```bash
gnome-extensions enable tilewindows@enricob
```

### Opzione 2 — Compila e installa dai sorgenti
```bash
git clone https://github.com/Castore1977/gnome-tilewindows.git
cd gnome-tilewindows
./install.sh
```
Poi esci e rientra nella sessione (Wayland) e attivala:
```bash
gnome-extensions enable tilewindows@enricob
```

### Disinstallazione
```bash
./uninstall.sh
```
