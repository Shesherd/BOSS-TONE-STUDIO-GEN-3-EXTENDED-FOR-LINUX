import json
import os
import shutil
import socket
import subprocess
import urllib.parse
from pathlib import Path

import flask
from flask import Flask, request, Response

import midi_handler


DIRECTORY_NAME = "BOSS TONE STUDIO for KATANA Gen 3"
HERE = Path(__file__).parent
HTML_DIR = HERE / "html"


def find_free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('', 0))
        return s.getsockname()[1]


def encode(value):
    if value is None:
        return "v"
    if isinstance(value, bool):
        return "b1" if value else "b"
    if isinstance(value, int):
        return f"d{value}"
    if isinstance(value, float):
        return f"f{value}"
    s = str(value)
    return f"s{s}"


def parse_query_args():
    raw = request.query_string.decode('utf-8')
    if not raw:
        return []
    parts = raw.split(',')
    return [urllib.parse.unquote(p) for p in parts]


def create_app(port=1420):
    app = Flask(__name__, static_folder=str(HTML_DIR), static_url_path='')
    api = Api()

    @app.route('/')
    def root():
        return flask.redirect('/index.html')

    @app.route('/setport.js')
    def setport_js():
        data_dir = str(api._data_dir()).replace('\\', '/')
        return Response(f'''window.$$xhrport = {port};
window.$$data_dir = '{data_dir}';
(function() {{
    var _origAjax = $.ajax;
    var PROXY = '/$$http_proxy';
    var EXTERNAL = /^https?:\\/\\//;
    $.ajax = function(settings) {{
        if (typeof settings === 'string') {{
            settings = {{ url: settings }};
        }}
        if (settings.url && EXTERNAL.test(settings.url)) {{
            settings.url = PROXY + '?url=' + encodeURIComponent(settings.url);
        }}
        return _origAjax.call($, settings);
    }};
}})();

function clog(msg) {{
    var x = new XMLHttpRequest();
    x.open('GET', '/console?msg=' + encodeURIComponent(msg), true);
    x.send();
}}

// Hook MIDI send
var _origMidiSend = window.MIDIController ? window.MIDIController.send : null;
var _checkMidi = setInterval(function() {{
    if (window.MIDIController) {{
        if (!window.MIDIController.__hooked) {{
            window.MIDIController.__hooked = true;
            var orig = window.MIDIController.send;
            window.MIDIController.send = function(msg) {{
                clog('MIDI SEND: ' + msg);
                return orig.call(window.MIDIController, msg);
            }};
            // Hook addReceiver
            var origAdd = window.MIDIController.addReceiver;
            window.MIDIController.addReceiver = function(obj) {{
                clog('MIDI addReceiver registered');
                return origAdd.call(window.MIDIController, obj);
            }};
        }}
		clearInterval(_checkMidi);
	}}
}}, 100);

// Load browser-specific bridge (file I/O, BTX iframe, etc.)
document.write('<script src="/js/lib/browser_bridge.js"></script>');
''', mimetype='application/javascript')

    @app.route('/logerror')
    def log_error():
        msg = flask.request.args.get('msg', 'unknown')
        print(f'[JS ERROR] {msg}')
        return Response('ok', mimetype='text/plain')

    @app.route('/data_dir/<path:subpath>')
    def serve_data_dir(subpath):
        file_path = Path(api._data_dir()) / subpath
        if file_path.exists() and file_path.is_file():
            return flask.send_file(str(file_path))
        return "Not Found", 404

    @app.route('/console')
    def console_log():
        msg = flask.request.args.get('msg', '')
        print(f'[CONSOLE] {msg}')
        return Response('ok', mimetype='text/plain')

    TRANSPARENT_GIF = (
        b'GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9\x04'
        b'\x00\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;'
    )

    @app.route('/<path:path>', methods=['GET', 'POST'])
    def serve_static(path):
        if flask.request.method == 'POST':
            return Response('ok', mimetype='text/plain')
        file_path = HTML_DIR / path
        if file_path.exists() and file_path.is_file():
            ext = os.path.splitext(path)[1].lower()
            if ext == '.js':
                resp = flask.make_response(flask.send_from_directory(str(HTML_DIR), path))
                resp.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate'
                resp.headers['Pragma'] = 'no-cache'
                resp.headers['Expires'] = '0'
                return resp
            return flask.send_from_directory(str(HTML_DIR), path)
        ext = os.path.splitext(path)[1].lower()
        if ext in ('.jpg', '.jpeg', '.gif', '.png', '.bmp', '.ico', '.svg'):
            return Response(TRANSPARENT_GIF, mimetype='image/gif')
        return "Not Found", 404

    @app.route('/$$http_proxy')
    def http_proxy():
        url = flask.request.args.get('url', '')
        if not url:
            return Response('v', mimetype='text/plain')
        import requests
        try:
            resp = requests.get(url, timeout=30, headers={'User-Agent': 'Mozilla/5.0'})
            return Response(resp.text, mimetype='text/plain')
        except Exception as e:
            return Response(f"sERROR: {e}", mimetype='text/plain')

    @app.route('/$$<cmd>', methods=['GET', 'POST'])
    def handle_api(cmd):
        try:
            if flask.request.method == 'POST':
                args = [flask.request.args.get('key', '')]
                body = flask.request.get_data(as_text=True)
                if body:
                    args.append(body)
            else:
                args = parse_query_args()
            result = api.dispatch(cmd, args)
            return Response(encode(result), mimetype='text/plain')
        except Exception as e:
            return Response(f"sERROR: {e}", mimetype='text/plain')

    return app


class Api:
    def __init__(self):
        self._event_queue = []
        self._midi = midi_handler.MidiHandler(self)

    def push_event(self, prop, type_, *args):
        self._event_queue.append(f"{prop}\f{type_}" + ''.join(f"\f{a}" for a in args))

    def _cache_dir(self):
        p = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache"))
        p /= DIRECTORY_NAME
        p.mkdir(parents=True, exist_ok=True)
        return p

    def _data_dir(self):
        p = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local/share"))
        p /= DIRECTORY_NAME
        p.mkdir(parents=True, exist_ok=True)
        return p

    def _storage_file(self):
        return self._data_dir() / "storage.json"

    def _storage2_dir(self):
        d = self._data_dir() / "storage2"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def dispatch(self, cmd, args):
        m = {
            'app_ready': self._noop,
            'app_storage': lambda: self._app_storage(*args),
            'app_storage2': lambda: self._app_storage2(*args),
            'app_clipboard': lambda: self._app_clipboard(*args),
            'app_importfile': lambda: self._app_importfile(*args),
            'app_exportfile': self._noop,
            'app_control': lambda: self._app_control(*args),
            'app_locate': lambda: self._app_locate(*args),
            'app_dragdrop': self._noop,
            'app_dropfiles': lambda: "[]",
            'app_exit': self._app_exit,
            'app_getevent': self._app_getevent,
            'app_startevent': self._noop,
            'fs_separator': lambda: os.sep,
            'fs_path': lambda: self._fs_path(*args),
            'fs_mkdir': lambda: self._fs_mkdir(*args),
            'fs_contents': lambda: self._fs_contents(*args),
            'fs_readString': lambda: self._fs_read_string(*args),
            'fs_writeString': lambda: self._fs_write_string(*args),
            'fs_copy': lambda: self._fs_copy(*args),
            'fs_unlink': lambda: self._fs_unlink(*args),
            'fs_volumes': lambda: "[]",
            'fs_exec': lambda: self._fs_exec(*args),
            'fs_openfilename': lambda: self._fs_openfilename(*args),
            'fs_savefilename': lambda: self._fs_savefilename(*args),
            'fs_readData': lambda: self._fs_read_data(*args),
            'fs_writeData': lambda: self._fs_write_data(*args),
            'fs_stat': lambda: self._fs_stat(*args),
            'fs_move': lambda: self._fs_move(*args),
            'midi_inendpoints': lambda: json.dumps(self._midi.list_inputs()),
            'midi_outendpoints': lambda: json.dumps(self._midi.list_outputs()),
            'midi_inconnect': lambda: self._midi_connect('in', args),
            'midi_outconnect': lambda: self._midi_connect('out', args),
            'midi_indisconnect': self._midi.disconnect_input,
            'midi_outdisconnect': self._midi.disconnect_output,
            'midi_send': lambda: self._midi.send(args[0]) if args else None,
            'midi_send_batch': lambda: self._midi.send_batch(args[1]) if len(args) > 1 else '',
            'midi_panel': self._noop,
            'btx_show': self._noop,
            'btx_hide': self._noop,
            'btx_openPage': self._noop,
            'btx_sendMsgToBTX': self._noop,
            'btx_viewPositionConfig': self._noop,
            'http_request': lambda: self._http_request(*args),
            'http_download': lambda: self._http_download(*args),
            'http_upload': lambda: self._http_upload(*args),
            'security_uuidgen': lambda: self._security_uuidgen(),
            'util_bytes': lambda: self._util_bytes(*args),
            'util_text': lambda: self._util_text(*args),
        }
        handler = m.get(cmd)
        if handler:
            return handler()
        raise ValueError(f"Unknown command: {cmd}")

    def _noop(self):
        pass

    # --- app ---

    def _app_storage(self, *args):
        f = self._storage_file()
        if not args or args[0] == 'undefined':
            return f.read_text(encoding='utf-8') if f.exists() else ""
        f.write_text(args[0], encoding='utf-8')

    def _app_storage2(self, *args):
        if not args:
            return ""
        key = args[0]
        p = self._storage2_dir() / f"{key}.json"
        if len(args) < 2 or args[1] == 'undefined':
            return p.read_text(encoding='utf-8') if p.exists() else ""
        p.write_text(args[1], encoding='utf-8')

    def _app_clipboard(self, *args):
        try:
            import pyperclip
            if not args:
                return pyperclip.paste()
            pyperclip.copy(args[0])
        except Exception:
            pass
        return ""

    def _app_importfile(self, *args):
        return ""

    def _app_control(self, *args):
        if args:
            pass  # window resize is not available from HTTP server thread

    def _app_locate(self, *args):
        if args:
            subprocess.Popen(["xdg-open", args[0]])

    def _app_exit(self):
        self._midi.disconnect_all()
        import webview
        for win in webview.windows:
            win.destroy()

    def _app_getevent(self):
        return self._event_queue.pop(0) if self._event_queue else None

    # --- fs ---

    def _fs_path(self, *args):
        if not args:
            return ""
        where = args[0]
        if where == "temporary":
            return str(self._cache_dir()) + "/"
        elif where == "library":
            return str(self._data_dir()) + "/"
        return ""

    def _fs_mkdir(self, *args):
        if args:
            try:
                os.makedirs(args[0], exist_ok=True)
            except Exception as e:
                print(f"[ERROR] _fs_mkdir({args[0]}): {e}")

    def _fs_contents(self, *args):
        if not args:
            return json.dumps([])
        try:
            return json.dumps(os.listdir(args[0]))
        except Exception:
            return json.dumps([])

    def _fs_read_string(self, *args):
        if not args:
            return ""
        try:
            with open(args[0], 'r', encoding='utf-8') as f:
                return f.read()
        except Exception as e:
            print(f"[ERROR] _fs_read_string({args[0]}): {e}")
            return ""

    def _fs_write_string(self, *args):
        if len(args) >= 2:
            try:
                os.makedirs(os.path.dirname(args[0]), exist_ok=True)
                with open(args[0], 'w', encoding='utf-8') as f:
                    f.write(args[1])
            except Exception as e:
                print(f"[ERROR] _fs_write_string({args[0]}): {e}")

    def _fs_copy(self, *args):
        if len(args) >= 2:
            try:
                shutil.copy2(args[0], args[1])
            except Exception as e:
                print(f"[ERROR] _fs_copy({args[0]}, {args[1]}): {e}")

    def _fs_unlink(self, *args):
        if args:
            try:
                os.remove(args[0])
            except Exception as e:
                print(f"[ERROR] _fs_unlink({args[0]}): {e}")

    def _fs_exec(self, *args):
        if args:
            subprocess.Popen(["xdg-open", args[0]])

    def _fs_openfilename(self, *args):
        return ""

    def _fs_savefilename(self, *args):
        return ""

    def _fs_read_data(self, *args):
        if not args:
            return ""
        try:
            with open(args[0], 'rb') as f:
                return f.read().hex().upper()
        except Exception as e:
            print(f"[ERROR] _fs_read_data({args[0]}): {e}")
            return ""

    def _fs_write_data(self, *args):
        if len(args) >= 2:
            try:
                os.makedirs(os.path.dirname(args[0]), exist_ok=True)
                with open(args[0], 'wb') as f:
                    f.write(bytes.fromhex(args[1]))
            except Exception as e:
                print(f"[ERROR] _fs_write_data({args[0]}): {e}")

    def _fs_stat(self, *args):
        if not args:
            return json.dumps({})
        try:
            st = os.stat(args[0])
            return json.dumps({
                "size": st.st_size,
                "mtime": int(st.st_mtime),
                "isDir": os.path.isdir(args[0]),
            })
        except Exception:
            return json.dumps({})

    def _fs_move(self, *args):
        if len(args) >= 2:
            try:
                shutil.move(args[0], args[1])
            except Exception as e:
                print(f"[ERROR] _fs_move({args[0]}, {args[1]}): {e}")

    # --- midi ---

    def _midi_connect(self, kind, args):
        if not args:
            return
        try:
            ep = json.loads(args[0])
        except Exception:
            ep = {"MIDIEntityNameKey": args[0]}
        if kind == 'in':
            self._midi.connect_input(ep)
        else:
            self._midi.connect_output(ep)

    # --- http ---

    def _http_request(self, *args):
        if not args:
            return json.dumps({"error": "no url"})
        url = args[0]
        import requests
        try:
            resp = requests.get(url, timeout=30)
            return resp.text
        except Exception as e:
            return json.dumps({"error": str(e)})

    def _http_download(self, *args):
        if len(args) < 2:
            return ""
        url, to = args[0], args[1]
        import requests
        try:
            resp = requests.get(url, stream=True, timeout=30)
            with open(to, 'wb') as f:
                for chunk in resp.iter_content(8192):
                    f.write(chunk)
        except Exception:
            pass
        return ""

    def _http_upload(self, *args):
        if len(args) < 2:
            return ""
        url, file = args[0], args[1]
        import requests
        try:
            with open(file, 'rb') as f:
                resp = requests.post(url, files={"file": f}, timeout=300)
            return resp.text
        except Exception:
            pass
        return ""

    # --- security ---

    def _security_uuidgen(self):
        import uuid
        return str(uuid.uuid4())

    # --- util ---

    def _util_bytes(self, *args):
        if not args:
            return ""
        return args[0].encode('utf-8').hex().upper()

    def _util_text(self, *args):
        if not args:
            return ""
        try:
            return bytes.fromhex(args[0]).decode('utf-8')
        except Exception:
            return ""


if __name__ == '__main__':
    import threading
    port = 1790
    app = create_app(port=port)
    print(f"Server starting on http://127.0.0.1:{port}/index.html")
    app.run(host='127.0.0.1', port=port, debug=False, use_reloader=False, threaded=True)
