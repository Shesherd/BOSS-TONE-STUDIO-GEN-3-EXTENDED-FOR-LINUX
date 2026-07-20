/**
 * librarian.js
 * 
 * The function overriding definition to adjust to device parameter specifications
 */
Librarian.prototype.write = function(rows) {
	if (this.timerId) return;
	var tasks = [], row, lastRow;
	var blockSet = this.config.blockSet;
	while ((row = rows.shift()) !== undefined) {
		lastRow = row;
		for (var n = 0, num = blockSet.length; n < num; n++) {
			var blockName = blockSet[n];
			var b = Parameter.getblock(_bid(blockName, row));
			var str = (b.data.join()).replace(/,/g, '');
			var wait = 0;
			if (b.size < 0) {
				b.size = [ 4 ];
				var len = (str.length / 2) - 4;
				wait = len ? ProductSetting.waitVariable : ProductSetting.waitVariable0;
				for (var cnt = 0; len > 0; len -= cnt) {
					cnt = (len < SYSEX_MAXLEN) ? len : SYSEX_MAXLEN;
					b.size.push(cnt);
				}
			}
			var sizes = b.size.slice();
			var addr = b.addr;
			var size, i = 0;
			while ((size = b.size.shift()) !== undefined) {
				var data = str.substr(i * 2, size * 2);
				tasks.push({ addr:addr, data:data });
				addr += size; i += size;
			}
			if (wait) {
				tasks[tasks.length - 1].wait = wait;
			}
			var wa = Parameter.getblock(blockName);
			if (wa && wa.addr !== b.addr) {
				var waAddr = wa.addr;
				i = 0;
				while ((size = sizes.shift()) !== undefined) {
					var waData = str.substr(i * 2, size * 2);
					tasks.push({ addr:waAddr, data:waData });
					waAddr += size; i += size;
				}
				if (wait) {
					tasks[tasks.length - 1].wait = wait;
				}
			}
		}
		tasks.push({ addr:nibble(ADDRESS_CONST.COMMAND.PATCH_WRITE), data:'00' + hex2(row) });
		tasks.push({ addr:nibble(ADDRESS_CONST.COMMAND.CMDID_EXPORT), data:'40' + hex2(row) });
	}
	this.configCommand = this.config.writeCommand;
	this.configStop = this.config.writeStop;
	this.config.writeStart(MIDIController);
	this.writeStart(tasks, 'librarian_write',
			ProductSetting.waitStart, ProductSetting.waitStop);
};

Librarian.prototype.temporaryWrite = function(cell, row) {

	if (this.timerId) return;

	var tasks = [];
	var temporarySet = this.config.temporarySet;
	for (var prop in temporarySet) {
		if (this.config.ExclusionSet) {
			if (this.config.ExclusionSet.indexOf(prop) >= 0) {
				continue;
			}
		}
		var b = Parameter.getblock(temporarySet[prop]);
		var d = cell.paramSet[prop];
		var addr = b.addr;
		var str = (d.join()).replace(/,/g, '');
		if (b.size < 0) {
			b.size = [ 4 ];
			for (var len = (str.length / 2) - 4, cnt = 0; len > 0; len -= cnt) {
				cnt = (len < SYSEX_MAXLEN) ? len : SYSEX_MAXLEN;
				b.size.push(cnt);
			}
		}
		var size, i = 0;
		while ((size = b.size.shift()) !== undefined) {
			var data = str.substr(i * 2, size * 2);
			tasks.push({ addr:addr, data:data });
			addr += size; i += size;
		}
	}
	this.configCommand = null;
	this.configStop = this.config.writeTemporaryStop;
	this.config.writeTemporaryStart(MIDIController, row);
	this.writeStart(tasks, 'librarian_temporaryWrite', 0, 0);
};
