//
//	browser_bridge.js
//
//	Browser-specific overrides for HTTP/Flask mode
//	Handles file import/export, BTX iframe, and missing native functionality
//

(function() {

if (typeof window.$$xhrport === 'undefined') return;

/* native.js loads AFTER setport.js in index.html, so $native may not exist yet */
function whenReady(fn) {
	if (typeof $native !== 'undefined' && $native && $native.fs) {
		fn();
	} else {
		setTimeout(function() { whenReady(fn); }, 10);
	}
}

/* ========================================================================
 *  1. FILE IMPORT & EXPORT (Browser file picker + download)
 * ======================================================================== */

whenReady(function() {
	var _origFs = $native.fs;
	if (!_origFs) return;
	var _origOpenfilename = _origFs.openfilename;
	var _origCopy = _origFs.copy;

	var importInput = null;
	var _importedData = null;
	var _exportFileName = null;
	var fsReady = false;
	var _selectedFiles = {};
	var _savedOpenfilename = null;

	Object.defineProperty(_origFs.event, 'openfilename', {
		get: function() { return _savedOpenfilename; },
		set: function(fn) {
			_savedOpenfilename = function(file) {
				fn(file);
				if (typeof file === 'string' && _selectedFiles[file]) {
					var imgs = document.querySelectorAll('.icon-item-img img');
					var dataUrl = _selectedFiles[file];
					var fileEncoded = encodeURI(file);
					for (var i = 0; i < imgs.length; i++) {
						var src = imgs[i].src;
						if (src.indexOf(fileEncoded) !== -1 || decodeURIComponent(src).indexOf(file) !== -1) {
							imgs[i].src = dataUrl;
						}
					}
				}
			};
		},
		configurable: true
	});

	function init() {
		if (fsReady) return;
		fsReady = true;

		importInput = document.createElement('input');
		importInput.type = 'file';
		importInput.accept = '.tsl,.liveset,.json,.tsl.gz,.jpg,.jpeg,.png,.gif,.bmp';
		importInput.style.display = 'none';
		document.body.appendChild(importInput);

		importInput.addEventListener('change', function(e) {
			var file = e.target.files[0];
			if (!file) {
				if (typeof _origFs.event.openfilename === 'function') {
					_origFs.event.openfilename('');
				}
				return;
			}

			var isImage = file.type && file.type.startsWith('image/');
			if (isImage) {
				var reader = new FileReader();
				reader.onload = function(ev) {
					var dataUrl = ev.target.result;
					_selectedFiles[file.name] = dataUrl;
					setTimeout(function() {
						delete _selectedFiles[file.name];
					}, 600000);
					if (typeof _origFs.event.openfilename === 'function') {
						_origFs.event.openfilename(file.name);
					}
				};
				reader.readAsDataURL(file);
			} else {
				var reader = new FileReader();
				reader.onload = function(ev) {
					_importedData = { name: file.name, content: ev.target.result };
					if (typeof _origFs.event.openfilename === 'function') {
						_origFs.event.openfilename(file.name);
					}
				};
				reader.onerror = function() {
					if (typeof _origFs.event.openfilename === 'function') {
						_origFs.event.openfilename('');
					}
				};
				reader.readAsText(file);
			}
			importInput.value = '';
		});
	}

	if (document.body) {
		init();
	} else {
		document.addEventListener('DOMContentLoaded', init);
	}

	/* --- Import overrides --- */

	_origFs.openfilename = function(filter) {
		if (!fsReady) init();
		if (importInput) importInput.click();
	};

	_origFs.copy = function(from, to) {
		if (_selectedFiles[from]) {
			var dataUrl = _selectedFiles[from];
			var base64Data = dataUrl.split(',')[1];
			if (base64Data) {
				try {
					var binary = atob(base64Data);
					var hex = '';
					for (var i = 0; i < binary.length; i++) {
						var byte = binary.charCodeAt(i).toString(16);
						if (byte.length === 1) byte = '0' + byte;
						hex += byte;
					}
					var xhr = new XMLHttpRequest();
					xhr.open('GET', window.location.origin + '/$$fs_writeData?' + encodeURIComponent(to) + ',' + encodeURIComponent(hex), false);
					xhr.send(null);
				} catch(e) {
					console.error('[browser_bridge] fs.copy error:', e);
				}
			}
			return;
		}
		if (_origCopy) _origCopy.call(_origFs, from, to);
	};

	var _origStorage2 = $native.app.storage2;
	$native.app.storage2 = function(key, data) {
		if (key === 'iconData' && window.$$data_dir) {
			if (data !== undefined) {
				try {
					var parsed = JSON.parse(data);
					var dd = window.$$data_dir.replace(/\\/g, '/');
					if (!dd.endsWith('/')) dd += '/';
					var origin = window.location.origin;
					var changed = false;
					for (var g = 0; g < parsed.length; g++) {
						var group = parsed[g];
						if (group.typeLists) {
							for (var t = 0; t < group.typeLists.length; t++) {
								var item = group.typeLists[t];
								if (item.img && item.img.indexOf(dd) === 0) {
									item.img = origin + '/data_dir/' + item.img.substring(dd.length);
									changed = true;
								}
							}
						}
					}
					if (changed) {
						data = JSON.stringify(parsed);
						if (window.listTypeEffect) {
							window.listTypeEffect = parsed;
						}
					}
				} catch(e) {
					console.error('[browser_bridge] storage2 iconData set error:', e);
				}
			} else {
				var result = _origStorage2.call($native.app, key);
				if (result) {
					try {
						var parsed = JSON.parse(result);
						var dd = window.$$data_dir.replace(/\\/g, '/');
						if (!dd.endsWith('/')) dd += '/';
						var origin = window.location.origin;
						var changed = false;
						for (var g = 0; g < parsed.length; g++) {
							var group = parsed[g];
							if (group.typeLists) {
								for (var t = 0; t < group.typeLists.length; t++) {
									var item = group.typeLists[t];
									if (item.img && item.img.indexOf(dd) === 0) {
										item.img = origin + '/data_dir/' + item.img.substring(dd.length);
										changed = true;
									}
								}
							}
						}
						if (changed) return JSON.stringify(parsed);
					} catch(e) {
						console.error('[browser_bridge] storage2 iconData get error:', e);
					}
				}
				return result;
			}
		}
		return _origStorage2.call($native.app, key, data);
	};

	var _origReadString = _origFs.readString;

	/* Fix icon img src after confirm sets it to filesystem path */
	function setupIconObserver() {
		if (!document.body) return setTimeout(setupIconObserver, 100);
		_iconSrcObserver.observe(document.body, {
			subtree: true,
			attributes: true,
			attributeFilter: ['src']
		});
	}
	var _iconSrcObserver = new MutationObserver(function(muts) {
		for (var m = 0; m < muts.length; m++) {
			if (muts[m].type === 'attributes' && muts[m].attributeName === 'src') {
				var img = muts[m].target;
				var src = img.src;
				if (src && window.$$data_dir && window.listTypeEffect && $(img).closest('.icon-type-item').length) {
					var dd = window.$$data_dir.replace(/\\/g, '/');
					if (!dd.endsWith('/')) dd += '/';
					var origin = window.location.origin + '/';
					if (src.indexOf(origin) === 0 && src.indexOf('/data_dir/') === -1) {
						var relPath = '/' + decodeURIComponent(src.substring(origin.length).split('?')[0]);
						if (relPath.indexOf(dd) === 0) {
							img.src = origin + 'data_dir/' + relPath.substring(dd.length);
						} else {
							var iconItem = $(img).closest('.icon-type-item');
							var effectId = iconItem.parents('.icon-type-group').attr('typeId');
							var typeName = iconItem.find('.icon-item-name').text();
							if (effectId && typeName) {
								for (var g = 0; g < window.listTypeEffect.length; g++) {
									var group = window.listTypeEffect[g];
									if (group.id == effectId && group.typeLists) {
										for (var t = 0; t < group.typeLists.length; t++) {
											if (group.typeLists[t].typeName == typeName && group.typeLists[t].img) {
												img.src = group.typeLists[t].img;
											}
										}
									}
								}
							}
						}
					}
				}
			}
		}
	});
	setupIconObserver();
	_origFs.readString = function(path) {
		if (_importedData && path === _importedData.name) {
			var content = _importedData.content;
			_importedData = null;
			return content;
		}
		return _origReadString.call(_origFs, path);
	};

	_origFs.separator = function() { return '/'; };
	_origFs.path = function(type) {
		var xhr = new XMLHttpRequest();
		var url = window.location.origin + '/$$fs_path';
		if (type) url += '?' + encodeURIComponent(type);
		xhr.open('GET', url, false);
		xhr.send(null);
		return xhr.responseText;
	};

	/* --- Export overrides --- */

	_origFs.savefilename = function(name, ext) {
		_exportFileName = (name + '.' + ext).replace(/[\\\/:*?"<>|]/g, '_');
		if (typeof _origFs.event.savefilename === 'function') {
			_origFs.event.savefilename(_exportFileName);
		}
	};

	var _origWriteString = _origFs.writeString;
	_origFs.writeString = function(path, content) {
		if (_exportFileName && (path === _exportFileName || path === '/tmp/' + _exportFileName)) {
			var blob = new Blob([content], {type: 'application/octet-stream'});
			var url = URL.createObjectURL(blob);
			var a = document.createElement('a');
			a.href = url;
			a.download = _exportFileName;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			setTimeout(function() { URL.revokeObjectURL(url); }, 10000);
			_exportFileName = null;
			return;
		}
		_origWriteString.call(_origFs, path, content);
	};
});

/* ========================================================================
 *  2. MIDI BATCHING — group multiple SysEx into one XHR
 *      midi_controller.js now dequeues 5 msg/tick → t0 every ~50ms
 *      We batch 20 → flushes every ~200ms via threshold
 *      Reduces total time: 1800ms → 550ms, UI freeze 600ms → 30ms
 * ======================================================================== */

whenReady(function() {
    if (!$native.midi || typeof $native.midi.send !== 'function') return;

    var _midiBatch = [];
    var _midiBatchTimer = null;
    var BATCH_THRESHOLD = 20;
    var BATCH_TIMEOUT = 200;

    function _flushMidiBatch() {
        if (_midiBatchTimer) {
            clearTimeout(_midiBatchTimer);
            _midiBatchTimer = null;
        }
        if (_midiBatch.length === 0) return;
        var batch = _midiBatch;
        _midiBatch = [];
        try {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', window.location.origin + '/$$midi_send_batch', false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.send(JSON.stringify(batch));
        } catch(e) {
            console.error('[browser_bridge] midi batch error:', e);
        }
    }

    $native.midi.send = function(msg) {
        _midiBatch.push(msg);
        if (_midiBatch.length >= BATCH_THRESHOLD) {
            _flushMidiBatch();
        } else if (!_midiBatchTimer) {
            _midiBatchTimer = setTimeout(_flushMidiBatch, BATCH_TIMEOUT);
        }
    };
});

/* ========================================================================
 *  3. BTX / TONE EXCHANGE (iframe embedding)
 *      RELOAD button → "LOAD IN URL" → opens Tone Exchange in new tab
 * ======================================================================== */

whenReady(function() {
	var _origBtx = $native.btx;
	if (!_origBtx) return;

	var btxIframe = null;
	var btxIframeUrl = null;
	var btxInitDone = false;

	/* Replace RELOAD button with message + link to external browser */
	function fixReloadBtn() {
		var btn = document.getElementById('tone-exchange-reload-btn');
		if (btn) {
			var newBtn = btn.cloneNode(true);
			if (btn.parentNode) btn.parentNode.replaceChild(newBtn, btn);
			var p = newBtn.querySelector('p');
			if (p) {
				p.textContent = 'TONE EXCHANGE does not work inside this app. Please open it in a browser and export/import presets from the Librarian!';
				p.style.fontSize = '14px';
				p.setAttribute('msg', '');
			}
			newBtn.addEventListener('click', function(e) {
				e.preventDefault();
				var u = 'https://bosstonexchange.com/';
				if (typeof $native !== 'undefined' && $native.app && $native.app.locate) {
					$native.app.locate(u);
				} else {
					window.open(u, '_blank');
				}
			});
		}
	}

	function initBtx() {
		if (btxInitDone) return;

		var container = document.getElementById('tone-exchange-bts-page');
		if (!container) {
			/* layout.div not loaded yet — retry */
			setTimeout(initBtx, 100);
			return;
		}
		btxInitDone = true;

		fixReloadBtn();

		btxIframe = document.createElement('iframe');
		btxIframe.id = 'tone-exchange-iframe';
		btxIframe.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;border:none;';
		var reloadBtn = document.getElementById('tone-exchange-reload-btn');
		var stateLabel = document.getElementById('tone-exchange-state-label');
		container.innerHTML = '';
		container.style.position = 'relative';
		if (reloadBtn) container.appendChild(reloadBtn);
		if (stateLabel) container.appendChild(stateLabel);
		container.appendChild(btxIframe);

		btxIframe.addEventListener('load', function() {
			if (typeof _origBtx.event.onBtxWebViewNotify === 'function') {
				_origBtx.event.onBtxWebViewNotify(0); /* PageLoaded */
			}
		});
		btxIframe.addEventListener('error', function() {
			if (typeof _origBtx.event.onBtxWebViewNotify === 'function') {
				_origBtx.event.onBtxWebViewNotify(0x102);
			}
		});

		/* If openPage was already called, set the URL now */
		if (btxIframeUrl && btxIframe) {
			btxIframe.src = btxIframeUrl;
		}

		/* Always show the LOAD-IN-URL button (override auto-hide) */
		if (reloadBtn) reloadBtn.style.display = '';
	}

	window.addEventListener('message', function(event) {
		if (btxIframe && event.source === btxIframe.contentWindow) {
			try {
				var msg = JSON.parse(event.data);
				if (msg.cmd && typeof _origBtx.event.onSendMsgToBTS === 'function') {
					_origBtx.event.onSendMsgToBTS(event.data);
				}
			} catch(e) {}
		}
	});

	_origBtx.openPage = function(url) {
		if (!btxInitDone) initBtx();
		btxIframeUrl = url;
		if (btxIframe) {
			btxIframe.src = url;
		}
	};

	_origBtx.show = function() {
		if (!btxInitDone) initBtx();
	};

	_origBtx.hide = function() {};

	_origBtx.sendMsgToBTX = function(msg) {
		if (btxIframe && btxIframe.contentWindow) {
			try {
				btxIframe.contentWindow.postMessage(msg, '*');
			} catch(e) {}
		}
	};

	_origBtx.getCurrentUrl = function() {
		return btxIframe ? btxIframe.src : '';
	};

	_origBtx.viewPositionConfig = function(rectStr) {};

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', initBtx);
	} else {
		initBtx();
	}
});

})();
