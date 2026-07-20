import threading
import os
import sys

from server import create_app, find_free_port

HAS_PYWEBVIEW = False
try:
    import webview
    HAS_PYWEBVIEW = True
except ImportError:
    pass

if __name__ == '__main__':
    port = find_free_port()
    app_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(app_dir)
    app = create_app(port=port)

    def start_server():
        app.run(host='127.0.0.1', port=port, debug=False, use_reloader=False, threaded=True)

    threading.Thread(target=start_server, daemon=True).start()

    url = f'http://127.0.0.1:{port}/index.html'

    if HAS_PYWEBVIEW:
        try:
            window = webview.create_window(
                title="BOSS TONE STUDIO for KATANA Gen 3",
                url=url,
                width=800,
                height=600,
                resizable=True,
            )
            webview.start(debug=False, gui='gtk')
            sys.exit(0)
        except Exception as e:
            log = os.path.expanduser('~/.local/share/boss-tone-studio-extended/pywebview_error.log')
            with open(log, 'a') as f:
                f.write(f'pywebview error: {e}\n')
            import traceback
            with open(log, 'a') as f:
                traceback.print_exc(file=f)

    import subprocess
    subprocess.Popen(["xdg-open", url], stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
    while True:
        try:
            import time
            time.sleep(3600)
        except KeyboardInterrupt:
            break
