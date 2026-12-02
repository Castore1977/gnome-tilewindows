# Guida all'Installazione (Linux — GNOME Shell 50 / 51)

Questa guida spiega come installare, attivare, aggiornare e disinstallare **TileWindows** (`tilewindows@enricob`) su **GNOME Shell 50 e 51**.

> **Nota sul sistema operativo:** TileWindows è un'estensione nativa per **GNOME Shell** e funziona esclusivamente su **Linux** (Wayland e X11).

---

## 1. Prerequisiti

- **GNOME Shell 50 o 51** (verifica con `gnome-shell --version`)
- **Per installare lo `.zip` pronto:** comando `gnome-extensions` (incluso in GNOME Shell)
- **Per compilare dai sorgenti:** `gnome-extensions`, `glib-compile-schemas` (`glib2`), `msgfmt` (`gettext`) e `node` (usato da `scripts/build.sh` per il controllo sintassi)

---

## 2. Metodi di Installazione

### Metodo A — Installazione dallo `.zip` pronto su GitHub Releases (Consigliato)

1. Scarica `tilewindows@enricob.shell-extension.zip` dall'**[ultima Release](https://github.com/Castore1977/gnome-tilewindows/releases/latest)** (oppure direttamente da terminale):

   ```bash
   curl -LO https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/tilewindows@enricob.shell-extension.zip
   ```

2. Installa il pacchetto:

   ```bash
   gnome-extensions install --force tilewindows@enricob.shell-extension.zip
   ```

3. **Riavvia GNOME Shell:**
   - **Wayland (predefinito):** Esci dalla sessione (logout) e rientra.
   - **X11:** Premi `Alt+F2`, scrivi `r` e premi `Invio`.

4. Abilita l'estensione:

   ```bash
   gnome-extensions enable tilewindows@enricob
   ```

   *(In alternativa apri l'app **Estensioni** o **Extension Manager** e attiva l'interruttore di **TileWindows**.)*

---

### Metodo B — Compilazione e Installazione dai Sorgenti

```bash
git clone https://github.com/Castore1977/gnome-tilewindows.git
cd gnome-tilewindows
./install.sh
```

Poi esci e rientra nella sessione (Wayland) ed esegui:

```bash
gnome-extensions enable tilewindows@enricob
```

---

## 3. Verifica dell'Installazione

```bash
gnome-extensions info tilewindows@enricob
```

Lo stato dovrebbe risultare `ACTIVE` (o `ENABLED`). Per aprire subito le preferenze grafiche dal terminale:

```bash
gnome-extensions prefs tilewindows@enricob
```

---

## 4. Aggiornamento

Per aggiornare a una nuova versione:

```bash
# Se hai installato dai sorgenti:
cd gnome-tilewindows
git pull
./install.sh
```

Oppure ripeti il Metodo A scaricando il nuovo `.zip` con `--force`, quindi esci e rientra nella sessione (Wayland).

---

## 5. Disinstallazione

```bash
# Usando lo script del repository:
./uninstall.sh

# Oppure direttamente con gnome-extensions:
gnome-extensions disable tilewindows@enricob
gnome-extensions uninstall tilewindows@enricob
```
