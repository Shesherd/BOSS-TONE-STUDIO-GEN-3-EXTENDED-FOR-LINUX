# BOSS TONE STUDIO for KATANA Gen 3 — Linux port 🎸🐧

Full credits to the original creator **Brian Jia** for the initial port. This fork extends it with many fixes and features.

An unofficial Linux port of BOSS TONE STUDIO for KATANA Gen 3, using **pywebview** (GTK WebKit) to run the original Roland webapp natively.

## Quick install

1. Download the ZIP and extract it
2. Double-click `BOSS-TONE-STUDIO-EXTENDED.deb`
3. Click **Install**

## Installation

### Requirements

- Debian-based distro (Ubuntu, Mint, Pop!_OS, etc.)
- `dpkg`

### Install .deb

```bash
sudo dpkg -i BOSS-TONE-STUDIO-EXTENDED.deb
sudo apt install -f   # if missing dependencies
```

The app appears in the menu as **BOSS TONE STUDIO for KATANA Gen 3**.

## Features & fixes

- ✅ MIDI identity check fixed (hex string spaces)
- ✅ Import/export to hardware slots (sound persists, name updates)
- ✅ Import/export to virtual slots (no hardware MIDI needed)
- ✅ All Data Backup (skips virtual-only slots)
- ✅ Tone Exchange opens in external browser (no broken iframe)
- ✅ Themes system — 5 color schemes + UI enhancement toggles
- ✅ MIDI send batching — 3.3x faster preset load
- ✅ Custom icons for chain effects
- ✅ Proxy for api.roland.com blocked requests
- ✅ Tips system with all effect documentation
- ✅ Python backend crash-safe (try/except + threaded)

## Project structure

| File | Description |
|---|---|
| `server.py` | Flask HTTP server + MIDI API |
| `main.py` | pywebview desktop window |
| `midi_handler.py` | MIDI I/O via mido |
| `api.py` | JS bridge API |
| `html/` | Original Roland webapp |

## Running from source

```bash
# Install dependencies
pip install -r pywebview/requirements.txt

# Desktop GUI
python3 pywebview/main.py

# Or browser-only
python3 pywebview/server.py
```

## Building the .deb

```bash
# Requires Docker
docker build . -f Dockerfile.prepare -o . && docker build . -o out
```

Output goes to `out/`.

## Supported version

| Version | Status |
|---|---|
| BOSS TONE STUDIO for KATANA Gen 3 Ver 1.1.0 | ✅ All controls working |

## Notes

- The MIDI ALSA client names appear as **"rcmidiin client"** and **"rcmidiout client"** (not "BOSS TONE STUDIO in/out"). Once the MIDI ports show up, feel free to rename them however you like with `aconnect` or your preferred tool.

---

```
 /\_/\
( o.o )
 > ^ <
```
sheshe was here :p
