import json
import threading
import time

try:
    import mido
    HAS_MIDO = True
except ImportError:
    HAS_MIDO = False


class MidiHandler:
    def __init__(self, api):
        self._api = api
        self._input_port = None
        self._output_port = None
        self._input_thread = None
        self._running = False

    def _make_endpoint(self, name):
        return {"MIDIEntityNameKey": name}

    def list_inputs(self):
        if not HAS_MIDO:
            return []
        return [self._make_endpoint(n) for n in mido.get_input_names()]

    def list_outputs(self):
        if not HAS_MIDO:
            return []
        return [self._make_endpoint(n) for n in mido.get_output_names()]

    def connect_input(self, endpoint):
        self.disconnect_input()
        if not HAS_MIDO:
            return
        name = endpoint.get("MIDIEntityNameKey", "")
        try:
            self._input_port = mido.open_input(name)
            self._running = True
            self._input_thread = threading.Thread(target=self._input_loop, daemon=True)
            self._input_thread.start()
        except Exception:
            self._api.push_event("midi", "connectfailed", json.dumps(endpoint))

    def connect_output(self, endpoint):
        self.disconnect_output()
        if not HAS_MIDO:
            return
        name = endpoint.get("MIDIEntityNameKey", "")
        try:
            self._output_port = mido.open_output(name)
        except Exception:
            self._api.push_event("midi", "connectfailed", json.dumps(endpoint))

    def disconnect_input(self):
        self._running = False
        if self._input_port:
            try:
                self._input_port.close()
            except Exception:
                pass
            self._input_port = None
        self._input_thread = None

    def disconnect_output(self):
        if self._output_port:
            try:
                self._output_port.close()
            except Exception:
                pass
            self._output_port = None

    def disconnect_all(self):
        self.disconnect_input()
        self.disconnect_output()

    def send(self, msg_hex):
        if not HAS_MIDO or not self._output_port:
            return
        try:
            raw = bytes.fromhex(msg_hex)
            midi_msg = mido.Message.from_bytes(raw)
            self._output_port.send(midi_msg)
        except Exception:
            pass

    def send_batch(self, json_str):
        if not HAS_MIDO or not self._output_port or not json_str:
            return
        try:
            messages = json.loads(json_str)
            for msg_hex in messages:
                try:
                    raw = bytes.fromhex(msg_hex)
                    midi_msg = mido.Message.from_bytes(raw)
                    self._output_port.send(midi_msg)
                except Exception:
                    pass
        except Exception:
            pass

    def _input_loop(self):
        while self._running and self._input_port:
            try:
                msg = self._input_port.poll()
                if msg is not None:
                    hex_str = msg.hex().upper().replace(' ', '')
                    stamp = int(time.time() * 1000)
                    self._api.push_event("midi", "message", hex_str, str(stamp))
                else:
                    time.sleep(0.001)
            except Exception:
                break
