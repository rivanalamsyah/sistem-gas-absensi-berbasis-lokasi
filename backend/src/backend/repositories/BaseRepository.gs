/**
 * BaseRepository — Abstraksi Akses Data Google Sheets
 * - Batch read via getDataRange().getValues() (1x I/O per query)
 * - In-memory per-request cache + CacheService untuk tabel master
 * - Transaksi penulisan atomik via LockUtil.withScriptLock
 * - Header-based column mapping agar aman terhadap perubahan posisi kolom
 */
var BaseRepository = (function () {
  var _spreadsheet = null;
  var _requestMemo = {};

  function getSpreadsheet_() {
    if (!_spreadsheet) {
      _spreadsheet = SpreadsheetApp.openById(AppConfig.getSpreadsheetId());
    }
    return _spreadsheet;
  }

  function resetMemo() {
    _spreadsheet = null;
    _requestMemo = {};
  }

  function normalizeCellValue_(val, colName) {
    if (val === null || val === undefined) return '';
    if (val instanceof Date) {
      if (colName === 'start_time' || colName === 'end_time') {
        return DateUtil.formatHm(val);
      }
      if (colName.indexOf('_date') !== -1 || colName === 'join_date') {
        return DateUtil.formatYmd(val);
      }
      return DateUtil.formatIso(val);
    }
    return val;
  }

  function create(schemaDef) {
    var sheetName = schemaDef.name;
    var defaultCols = schemaDef.columns;
    var cacheable = Boolean(schemaDef.cacheable);
    var cacheKey = 'repo_all_' + sheetName;

    function getSheet_() {
      var ss = getSpreadsheet_();
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        throw ResponseUtil.createAppError('INTERNAL_ERROR', 'Sheet "' + sheetName + '" tidak ditemukan. Jalankan setupDatabaseAndSeed terlebih dahulu.');
      }
      return sheet;
    }

    function readRawRows_() {
      var sheet = getSheet_();
      var lastRow = sheet.getLastRow();
      var lastCol = sheet.getLastColumn();
      if (lastRow < 1 || lastCol < 1) {
        return { headers: defaultCols.slice(), objects: [], sheet: sheet };
      }
      var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
      var headers = values[0].map(function (h) { return String(h).trim(); });
      var objects = [];
      for (var r = 1; r < values.length; r++) {
        var rowArr = values[r];
        var isEmptyRow = true;
        var obj = { _rowNumber: r + 1 };
        for (var c = 0; c < headers.length; c++) {
          var key = headers[c];
          if (!key) continue;
          var cell = normalizeCellValue_(rowArr[c], key);
          if (cell !== '' && cell !== null && cell !== undefined) isEmptyRow = false;
          obj[key] = cell;
        }
        if (!isEmptyRow && obj.id) {
          objects.push(obj);
        }
      }
      return { headers: headers, objects: objects, sheet: sheet };
    }

    function findAll(includeDeleted) {
      var rows;
      if (_requestMemo[sheetName]) {
        rows = _requestMemo[sheetName];
      } else {
        if (cacheable) {
          var cached = CacheUtil.getJson(cacheKey);
          if (cached) {
            rows = cached;
          }
        }
        if (!rows) {
          var raw = readRawRows_();
          rows = raw.objects;
          if (cacheable) {
            CacheUtil.putJson(cacheKey, rows, AppConfig.DEFAULTS.CACHE_TTL_MASTER_SEC);
          }
        }
        _requestMemo[sheetName] = rows;
      }

      if (includeDeleted) return rows.slice();
      return rows.filter(function (item) {
        return !item.deleted_at;
      });
    }

    function findById(id, includeDeleted) {
      if (!id) return null;
      var list = findAll(includeDeleted);
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return list[i];
      }
      return null;
    }

    function findWhere(predicateFn, includeDeleted) {
      return findAll(includeDeleted).filter(predicateFn);
    }

    function findOne(predicateFn, includeDeleted) {
      var list = findAll(includeDeleted);
      for (var i = 0; i < list.length; i++) {
        if (predicateFn(list[i])) return list[i];
      }
      return null;
    }

    function invalidateCache() {
      delete _requestMemo[sheetName];
      if (cacheable) {
        CacheUtil.remove(cacheKey);
      }
    }

    function buildRowArray_(headers, record) {
      return headers.map(function (col) {
        var val = record[col];
        if (val === undefined || val === null) return '';
        return val;
      });
    }

    function insert(record, options) {
      var opts = options || {};
      var exec = function () {
        var raw = readRawRows_();
        var headers = raw.headers;
        var nowIso = DateUtil.formatIso(new Date());
        var copy = Object.assign({}, record);
        if (!copy.id) copy.id = UuidUtil.generate();
        if (headers.indexOf('created_at') !== -1 && !copy.created_at) copy.created_at = nowIso;
        if (headers.indexOf('updated_at') !== -1 && !copy.updated_at) copy.updated_at = nowIso;

        var rowArr = buildRowArray_(headers, copy);
        var targetRow = raw.sheet.getLastRow() + 1;
        raw.sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowArr]);
        copy._rowNumber = targetRow;
        invalidateCache();
        return copy;
      };
      return opts.inLock ? exec() : LockUtil.withScriptLock(exec);
    }

    function insertBatch(records, options) {
      if (!records || !records.length) return [];
      var opts = options || {};
      var exec = function () {
        var raw = readRawRows_();
        var headers = raw.headers;
        var nowIso = DateUtil.formatIso(new Date());
        var prepared = [];
        var rowsMatrix = [];

        for (var i = 0; i < records.length; i++) {
          var copy = Object.assign({}, records[i]);
          if (!copy.id) copy.id = UuidUtil.generate();
          if (headers.indexOf('created_at') !== -1 && !copy.created_at) copy.created_at = nowIso;
          if (headers.indexOf('updated_at') !== -1 && !copy.updated_at) copy.updated_at = nowIso;
          prepared.push(copy);
          rowsMatrix.push(buildRowArray_(headers, copy));
        }

        var startRow = raw.sheet.getLastRow() + 1;
        raw.sheet.getRange(startRow, 1, rowsMatrix.length, headers.length).setValues(rowsMatrix);
        invalidateCache();
        return prepared;
      };
      return opts.inLock ? exec() : LockUtil.withScriptLock(exec);
    }

    function updateById(id, patch, options) {
      var opts = options || {};
      var exec = function () {
        var raw = readRawRows_();
        var headers = raw.headers;
        var found = null;
        for (var i = 0; i < raw.objects.length; i++) {
          if (raw.objects[i].id === id) {
            found = raw.objects[i];
            break;
          }
        }
        if (!found) {
          throw ResponseUtil.createAppError('NOT_FOUND', 'Data ' + sheetName + ' dengan ID tersebut tidak ditemukan.');
        }
        var updated = Object.assign({}, found, patch);
        updated.id = found.id;
        if (headers.indexOf('updated_at') !== -1) {
          updated.updated_at = DateUtil.formatIso(new Date());
        }
        var rowArr = buildRowArray_(headers, updated);
        raw.sheet.getRange(found._rowNumber, 1, 1, headers.length).setValues([rowArr]);
        invalidateCache();
        return updated;
      };
      return opts.inLock ? exec() : LockUtil.withScriptLock(exec);
    }

    function deleteById(id, options) {
      var opts = options || {};
      var exec = function () {
        var raw = readRawRows_();
        for (var i = 0; i < raw.objects.length; i++) {
          if (raw.objects[i].id === id) {
            raw.sheet.deleteRow(raw.objects[i]._rowNumber);
            invalidateCache();
            return true;
          }
        }
        return false;
      };
      return opts.inLock ? exec() : LockUtil.withScriptLock(exec);
    }

    return {
      schema: schemaDef,
      findAll: findAll,
      findById: findById,
      findWhere: findWhere,
      findOne: findOne,
      insert: insert,
      insertBatch: insertBatch,
      updateById: updateById,
      deleteById: deleteById,
      invalidateCache: invalidateCache
    };
  }

  return {
    create: create,
    resetMemo: resetMemo
  };
})();
