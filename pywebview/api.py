import json
import os
import shutil
import subprocess
import threading
import uuid
from pathlib import Path

import webview
import requests as http_requests
import midi_handler


DIRECTORY_NAME = "BOSS TONE STUDIO for KATANA Gen 3"


class Api:
    def __init__(self):
        self._window = None
        self._event_queue = []
        self._lock = threading.Lock()
        self._midi = midi_handler.MidiHandler(self)

    def set_window(self, window):
        self._window = window

    # --- helpers ---

    def _push_event(self, prop, type_, *args):
        ev = f"{prop}\f{type_}"
        for a in args:
            ev += f"\f{a}"
        with self._lock:
            self._event_queue.append(ev)

    def _cache_dir(self):
        p = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache"))
        p /= DIRECTORY_NAME
        return p

    def _data_dir(self):
        p = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local/share"))
        p /= DIRECTORY_NAME
        return p

    def ensure_directories(self):
        self._cache_dir().mkdir(parents=True, exist_ok=True)
        self._data_dir().mkdir(parents=True, exist_ok=True)

    def _storage_file(self):
        return self._data_dir() / "storage.json"

    def _storage2_dir(self):
        d = self._data_dir() / "storage2"
        d.mkdir(parents=True, exist_ok=True)
        return d

    # ========== APP ==========

    def app_control(self, cmd):
        if cmd.startswith("set_window_size:"):
            payload = cmd[len("set_window_size:"):]
            try:
                size = json.loads(payload)
                w = size.get("width")
                h = size.get("height")
                if w and h:
                    self._window.resize(int(w), int(h))
            except Exception:
                pass

    def app_ready(self):
        pass

    def app_storage(self, data=None):
        f = self._storage_file()
        if data is None:
            if f.exists():
                return f.read_text(encoding="utf-8")
            return ""
        f.write_text(data, encoding="utf-8")

    def app_storage2(self, key, data=None):
        p = self._storage2_dir() / f"{key}.json"
        if data is None:
            if p.exists():
                return p.read_text(encoding="utf-8")
            return ""
        p.write_text(data, encoding="utf-8")

    def app_clipboard(self, data=None):
        if data is None:
            try:
                import pyperclip
                return pyperclip.paste()
            except Exception:
                return ""
        try:
            import pyperclip
            pyperclip.copy(data)
        except Exception:
            pass

    def app_importfile(self, filter_json=None):
        result = self._window.create_file_dialog(
            webview.OPEN_DIALOG,
            allow_multiple=False,
            file_types=(["*.*"] if not filter_json else [filter_json])
        )
        if result:
            return result[0]
        return ""

    def app_exportfile(self, file):
        pass

    def app_locate(self, url):
        subprocess.Popen(["xdg-open", url])

    def app_dragdrop(self, enable):
        pass

    def app_dropfiles(self):
        return "[]"

    def app_exit(self):
        self._midi.disconnect_all()
        self._window.destroy()

    def app_getevent(self):
        with self._lock:
            if self._event_queue:
                return self._event_queue.pop(0)
        return ""

    # ========== FS ==========

    def fs_separator(self):
        return os.sep

    def fs_path(self, where_str):
        if where_str == "temporary":
            p = self._cache_dir()
        elif where_str == "library":
            p = self._data_dir()
        else:
            return ""
        p = p.resolve()
        return str(p) + "/"

    def fs_mkdir(self, path):
        os.makedirs(path, exist_ok=True)

    def fs_contents(self, path):
        try:
            return os.listdir(path)
        except Exception:
            return []

    def fs_read_string(self, path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return f.read()
        except Exception as e:
            print(f"[ERROR] fs_read_string({path}): {e}")
            return ""

    def fs_write_string(self, path, content):
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(content)
        except Exception as e:
            print(f"[ERROR] fs_write_string({path}): {e}")

    def fs_write_string_async(self, path, content):
        t = threading.Thread(target=self.fs_write_string, args=(path, content), daemon=True)
        t.start()
        return ""

    def fs_copy(self, from_, to):
        try:
            shutil.copy2(from_, to)
        except Exception as e:
            print(f"[ERROR] fs_copy({from_}, {to}): {e}")

    def fs_unlink(self, path):
        try:
            os.remove(path)
        except Exception as e:
            print(f"[ERROR] fs_unlink({path}): {e}")

    def fs_volumes(self):
        return "[]"

    def fs_exec(self, file):
        subprocess.Popen(["xdg-open", file])

    def fs_openfilename(self, filter_json=None, path=None):
        result = self._window.create_file_dialog(
            webview.OPEN_DIALOG,
            allow_multiple=False,
            file_types=(["*.*"] if not filter_json else [filter_json]),
            directory=path or "",
        )
        if result:
            return result[0]
        return ""

    def fs_savefilename(self, name, ext):
        result = self._window.create_file_dialog(
            webview.SAVE_DIALOG,
            save_filename=name,
            file_types=[f"*.{ext}"] if ext else ["*.*"],
        )
        if result:
            return result
        return ""

    # ========== HTTP ==========

    def http_request(self, options_json):
        try:
            opts = json.loads(options_json) if isinstance(options_json, str) else options_json
        except Exception:
            opts = options_json
        url = opts.get("url", "")
        if not url:
            return ""
        try:
            resp = http_requests.get(url, timeout=30)
            return resp.text
        except Exception as e:
            return json.dumps({"error": str(e)})

    def http_download(self, url, to):
        try:
            resp = http_requests.get(url, stream=True, timeout=30)
            with open(to, "wb") as f:
                for chunk in resp.iter_content(chunk_size=8192):
                    f.write(chunk)
            return ""
        except Exception as e:
            return json.dumps({"error": str(e)})

    def http_upload(self, url, file):
        try:
            with open(file, "rb") as f:
                resp = http_requests.post(url, files={"file": f}, timeout=300)
            return resp.text
        except Exception as e:
            return json.dumps({"error": str(e)})

    # ========== MIDI ==========

    def midi_inendpoints(self):
        return json.dumps(self._midi.list_inputs())

    def midi_outendpoints(self):
        return json.dumps(self._midi.list_outputs())

    def midi_inconnect(self, endpoint_json):
        try:
            ep = json.loads(endpoint_json) if isinstance(endpoint_json, str) else endpoint_json
        except Exception:
            ep = endpoint_json
        self._midi.connect_input(ep)

    def midi_outconnect(self, endpoint_json):
        try:
            ep = json.loads(endpoint_json) if isinstance(endpoint_json, str) else endpoint_json
        except Exception:
            ep = endpoint_json
        self._midi.connect_output(ep)

    def midi_indisconnect(self, endpoint_json=None):
        self._midi.disconnect_input()

    def midi_outdisconnect(self, endpoint_json=None):
        self._midi.disconnect_output()

    def midi_send(self, msg):
        self._midi.send(msg)

    def midi_panel(self):
        pass
