(function() {
    var VIRTUAL_INDICES = [3, 4, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];
    var STORAGE_KEY = 'VIRTUAL_PRESETS';

    function _virtualArrayIndex(index) {
        return VIRTUAL_INDICES.indexOf(index);
    }

    var presets = [];

    function _createDefaultPreset() {
        var mode = librarianCommonInfo.settingMode;
        var librarian = librarianCommonInfo.librarians[mode];
        if (!librarian) {
            return { name: 'INIT TONE SETTING', paramSet: {} };
        }
        var cell = librarian.factory();
        var ps = {};
        for (var key in cell.paramSet) {
            ps[key] = cell.paramSet[key].concat();
        }
        // Zero out all effect bypass switches so virtual presets start clean
        if (ps['PATCH%SW']) {
            for (var i = 0; i < ps['PATCH%SW'].length; i++) {
                ps['PATCH%SW'][i] = '00';
            }
        }
        return { name: 'INIT TONE SETTING', paramSet: ps };
    }

    function _initDefaults() {
        presets = [];
        for (var i = 0; i < VIRTUAL_INDICES.length; i++) {
            presets.push(_createDefaultPreset());
        }
    }

    window.virtualPatchManager = {
        VIRTUAL_INDICES: VIRTUAL_INDICES,

        init: function() {
            var raw = $native.app.storage2(STORAGE_KEY);
            if (raw) {
                try {
                    var data = JSON.parse(raw);
                    if (data && data.presets) {
                        // Migrate existing presets: pad or trim to new length
                        while (data.presets.length < VIRTUAL_INDICES.length) {
                            data.presets.push(_createDefaultPreset());
                        }
                        presets = data.presets.slice(0, VIRTUAL_INDICES.length);
                        return;
                    }
                } catch(e) {}
            }
            _initDefaults();
        },

        saveAll: function() {
            $native.app.storage2(STORAGE_KEY, JSON.stringify({ presets: presets }));
        },

        isVirtualIndex: function(index) {
            return _virtualArrayIndex(index) >= 0;
        },

        getPatchName: function(index) {
            var vi = _virtualArrayIndex(index);
            if (vi < 0) return null;
            var preset = presets[vi];
            if (preset && preset.name) {
                return preset.name;
            }
            if (preset && preset.paramSet && preset.paramSet['PATCH%COM']) {
                var data = preset.paramSet['PATCH%COM'];
                var name = '';
                for (var i = 0; i < 16; i++) {
                    name += String.fromCharCode(parseInt(data[i], 16));
                }
                return name.trim();
            }
            return 'INIT TONE SETTING';
        },

        setPatchName: function(index, name) {
            var vi = _virtualArrayIndex(index);
            if (vi < 0) return;
            var preset = presets[vi];
            if (!preset || !preset.paramSet || !preset.paramSet['PATCH%COM']) return;
            var data = preset.paramSet['PATCH%COM'];
            for (var i = 0; i < 16; i++) {
                var code = (i < name.length) ? name.charCodeAt(i) : 32;
                if (code < 32 || code > 127) code = 32;
                data[i] = code.toString(16);
            }
            preset.name = name;
        },

        getPreset: function(index) {
            var vi = _virtualArrayIndex(index);
            if (vi < 0) return null;
            return presets[vi];
        },

        captureCurrentParamSet: function() {
            var ps = {};
            var mode = librarianCommonInfo.settingMode;
            var librarian = librarianCommonInfo.librarians[mode];
            if (!librarian) return ps;
            var blockSet = librarian.config.blockSet;
            for (var n = 0; n < blockSet.length; n++) {
                var bid = blockSet[n];
                var src = Parameter.paramSet[bid];
                if (!src) {
                    var pkey = _bid(bid, 0);
                    src = Parameter.paramSet[pkey];
                }
                if (src) {
                    ps[bid] = src.slice();
                }
            }
            return ps;
        },

        saveToVirtual: function(index, newName, paramSet) {
            var vi = _virtualArrayIndex(index);
            if (vi < 0) return;
            var ps = paramSet || this.captureCurrentParamSet();
            presets[vi] = { name: newName, paramSet: ps };
            this._writeNameToCom(vi, newName);
            this.saveAll();
        },

        saveCleanToVirtual: function(index, newName, cleanParamSet) {
            var vi = _virtualArrayIndex(index);
            if (vi < 0) return;
            presets[vi] = { name: newName, paramSet: cleanParamSet };
            this._writeNameToCom(vi, newName);
            this.saveAll();
        },

        _writeNameToCom: function(vi, name) {
            if (presets[vi] && presets[vi].paramSet && presets[vi].paramSet['PATCH%COM']) {
                var data = presets[vi].paramSet['PATCH%COM'];
                for (var i = 0; i < 16; i++) {
                    var code = (i < name.length) ? name.charCodeAt(i) : 32;
                    if (code < 32 || code > 127) code = 32;
                    data[i] = code.toString(16);
                }
            }
        },

        _applyPresetToParamSet: function(preset) {
            for (var key in preset.paramSet) {
                var data = preset.paramSet[key];
                if (Parameter.paramSet[key] !== undefined) {
                    Parameter.setdata(key, data);
                } else {
                    var pkey = _bid(key, 0);
                    if (Parameter.paramSet[pkey] !== undefined) {
                        Parameter.setdata(pkey, data);
                    }
                }
            }
        },

        loadIntoHardware: function(index, completeCallback, errorCallback) {
            var vi = _virtualArrayIndex(index);
            if (vi < 0) return;
            var preset = presets[vi];
            if (!preset || !preset.paramSet) {
                if (errorCallback) errorCallback();
                return;
            }

            var mode = librarianCommonInfo.settingMode;
            var librarian = librarianCommonInfo.librarians[mode];
            if (!librarian) {
                if (errorCallback) errorCallback();
                return;
            }

            librarian.cancel();

            var cell = librarian.factory();
            for (var key in preset.paramSet) {
                if (cell.paramSet[key] !== undefined) {
                    var src = preset.paramSet[key];
                    var dst = cell.paramSet[key];
                    dst.splice(0, dst.length);
                    for (var i = 0; i < src.length; i++) {
                        dst[i] = src[i];
                    }
                }
            }

            // Update UI parameter set immediately
            this._applyPresetToParamSet(preset);

            var self = this;
            var observer = {
                notify: function(msg, arg) {
                    if (msg === 'librarian_cancel') {
                        librarian.removeObserver(this);
                    }
                    if (msg === 'librarian_temporaryWrite') {
                        if (arg === 'timeout') {
                            librarian.removeObserver(this);
                            if (errorCallback) errorCallback();
                        } else if (arg === 'end') {
                            librarian.removeObserver(this);
                            if (completeCallback) completeCallback();
                        }
                    }
                }
            };
            librarian.addObserver(observer);
            librarian.temporaryWrite(cell, 0);
        }
    };
})();
