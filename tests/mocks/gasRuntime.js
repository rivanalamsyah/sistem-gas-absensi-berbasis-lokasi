/**
 * Simulasi Runtime Google Apps Script (V8 Global Scope) untuk Pengujian Lokal Node.js
 * Memuat seluruh file .gs di src/ ke dalam satu vm context bersama seperti GAS.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function createGasContext(options = {}) {
  const scriptProps = Object.assign({
    SPREADSHEET_ID: 'mock-ss-id-001',
    DRIVE_ROOT_FOLDER_ID: 'mock-drive-root-001',
    HMAC_SECRET: 'test_hmac_secret_256bit_hex_0123456789abcdef0123456789abcdef',
    PASSWORD_PEPPER: 'test_pepper_key_0123456789abcdef',
    INITIAL_ADMIN_PASSWORD: 'AdminTestPassword123!',
    ENV_MODE: 'test'
  }, options.scriptProps || {});

  // In-memory CacheStore
  const cacheStore = new Map();
  // In-memory Spreadsheet Store (keyed by spreadsheetId -> Map<sheetName, sheet>)
  const spreadsheetsMap = new Map();
  const sheetsMap = new Map();
  spreadsheetsMap.set(scriptProps.SPREADSHEET_ID, sheetsMap);
  // In-memory Drive Store
  let driveCounter = 1;
  const driveFiles = new Map();
  let lockShouldFail = false;
  const driveRoot = createMockFolder('mock-drive-root-001', 'AttendanceSystemStorage');

  function createMockFolder(id, name) {
    const subFolders = new Map();
    const files = [];
    return {
      getId: () => id,
      getName: () => name,
      getFiles: () => {
        let idx = 0;
        const active = files.filter(f => !f.trashed);
        return {
          hasNext: () => idx < active.length,
          next: () => active[idx++]
        };
      },
      getFoldersByName: (target) => {
        const found = subFolders.get(target);
        let used = false;
        return {
          hasNext: () => Boolean(found) && !used,
          next: () => { used = true; return found; }
        };
      },
      createFolder: (subName) => {
        const f = createMockFolder('drv-fld-' + (driveCounter++), subName);
        subFolders.set(subName, f);
        return f;
      },
      createFile: (blob) => {
        const fid = 'drv-file-' + (driveCounter++);
        const fObj = {
          id: fid,
          name: blob.getName(),
          blob,
          trashed: false,
          access: 'PRIVATE',
          permission: 'NONE',
          createdAt: new Date(),
          getId: () => fid,
          getBlob: () => blob,
          getDateCreated: () => fObj.createdAt,
          setSharing: (acc, perm) => { fObj.access = acc; fObj.permission = perm; },
          setTrashed: (t) => { fObj.trashed = Boolean(t); },
          moveTo: (destFolder) => {
            if (destFolder && destFolder._attachFile) destFolder._attachFile(fObj);
          },
          makeCopy: (copyName, destFolder) => {
            const copyId = 'drv-copy-' + (driveCounter++);
            const copyObj = Object.assign({}, fObj, {
              id: copyId, name: copyName, getId: () => copyId,
              makeCopy: fObj.makeCopy, setSharing: (a, p) => { copyObj.access = a; copyObj.permission = p; },
              setTrashed: (t) => { copyObj.trashed = Boolean(t); }
            });
            driveFiles.set(copyId, copyObj);
            if (destFolder && destFolder._attachFile) destFolder._attachFile(copyObj);
            return copyObj;
          }
        };
        files.push(fObj);
        driveFiles.set(fid, fObj);
        return fObj;
      },
      _attachFile: (fObj) => { files.push(fObj); }
    };
  }

  // Register operational spreadsheet file in Drive mock for makeCopy backup
  const ssDriveFile = {
    id: scriptProps.SPREADSHEET_ID,
    getId: () => scriptProps.SPREADSHEET_ID,
    makeCopy: (copyName, destFolder) => {
      const copyId = 'drv-backup-' + (driveCounter++);
      // Snapshot current spreadsheet sheets for restore testing
      const snapSheets = new Map();
      for (const [sName, sh] of sheetsMap.entries()) {
        const cloned = createMockSheet(sName);
        const rCount = sh.getLastRow();
        const cCount = sh.getLastColumn();
        if (rCount > 0 && cCount > 0) {
          cloned.getRange(1, 1, rCount, cCount).setValues(sh.getRange(1, 1, rCount, cCount).getValues());
        }
        snapSheets.set(sName, cloned);
      }
      spreadsheetsMap.set(copyId, snapSheets);

      const cObj = {
        id: copyId, name: copyName, trashed: false, access: 'PRIVATE', permission: 'NONE',
        createdAt: new Date(),
        getId: () => copyId,
        getDateCreated: () => cObj.createdAt,
        setSharing: (a, p) => { cObj.access = a; cObj.permission = p; },
        setTrashed: (t) => { cObj.trashed = Boolean(t); }
      };
      driveFiles.set(copyId, cObj);
      if (destFolder && destFolder._attachFile) destFolder._attachFile(cObj);
      return cObj;
    }
  };
  driveFiles.set(scriptProps.SPREADSHEET_ID, ssDriveFile);

  function createMockSheet(name) {
    const rows = [];
    return {
      getName: () => name,
      getLastRow: () => rows.length,
      getLastColumn: () => (rows[0] ? rows[0].length : 0),
      getMaxRows: () => Math.max(200, rows.length),
      setFrozenRows: () => {},
      clearContents: () => { rows.length = 0; },
      deleteRow: (rowIdx1Based) => {
        rows.splice(rowIdx1Based - 1, 1);
      },
      getRange: (row, col, numRows = 1, numCols = 1) => ({
        setFontWeight: () => {},
        setBackground: () => {},
        setNumberFormat: () => {},
        setDataValidation: () => {},
        getValues: () => {
          const out = [];
          for (let r = 0; r < numRows; r++) {
            const target = rows[row - 1 + r] || [];
            const slice = [];
            for (let c = 0; c < numCols; c++) {
              const v = target[col - 1 + c];
              slice.push(v === undefined ? '' : v);
            }
            out.push(slice);
          }
          return out;
        },
        setValues: (matrix) => {
          for (let r = 0; r < matrix.length; r++) {
            const rIdx = row - 1 + r;
            while (rows.length <= rIdx) rows.push([]);
            for (let c = 0; c < matrix[r].length; c++) {
              rows[rIdx][col - 1 + c] = matrix[r][c];
            }
          }
        }
      })
    };
  }

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in scriptProps ? scriptProps[k] : null),
        setProperty: (k, v) => { scriptProps[k] = String(v); }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => {
          const entry = cacheStore.get(k);
          if (!entry) return null;
          if (Date.now() > entry.exp) { cacheStore.delete(k); return null; }
          return entry.val;
        },
        put: (k, v, ttlSec) => {
          cacheStore.set(k, { val: String(v), exp: Date.now() + (ttlSec || 600) * 1000 });
        },
        remove: (k) => cacheStore.delete(k)
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => !lockShouldFail,
        releaseLock: () => {}
      })
    },
    SpreadsheetApp: {
      openById: (id) => {
        const targetMap = spreadsheetsMap.get(id) || sheetsMap;
        return {
          getSheetByName: (name) => targetMap.get(name) || null,
          insertSheet: (name) => {
            const sh = createMockSheet(name);
            targetMap.set(name, sh);
            return sh;
          }
        };
      },
      create: (title) => {
        const archId = 'arch-ss-' + (driveCounter++);
        const archSheets = new Map();
        const first = createMockSheet('Sheet1');
        archSheets.set('Sheet1', first);
        const archFile = {
          id: archId, name: title, access: 'PRIVATE', permission: 'NONE',
          getId: () => archId,
          setSharing: (a, p) => { archFile.access = a; archFile.permission = p; },
          moveTo: (f) => { if (f && f._attachFile) f._attachFile(archFile); }
        };
        driveFiles.set(archId, archFile);
        return {
          getId: () => archId,
          getSheets: () => [{
            setName: (n) => { archSheets.set(n, first); },
            getRange: first.getRange
          }]
        };
      },
      newDataValidation: () => {
        const builder = {
          requireValueInList: () => builder,
          setAllowInvalid: () => builder,
          build: () => ({})
        };
        return builder;
      }
    },
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE' },
      Permission: { NONE: 'NONE' },
      getFolderById: (id) => {
        if (id === driveRoot.getId()) return driveRoot;
        throw new Error('Folder not found');
      },
      getFileById: (id) => {
        const f = driveFiles.get(id);
        if (!f) throw new Error('File not found: ' + id);
        return f;
      }
    },
    HtmlService: {
      XFrameOptionsMode: { DEFAULT: 'DEFAULT' },
      createTemplateFromFile: (tplName) => {
        const tpl = {
          evaluate: () => ({
            setTitle: () => ({ addMetaTag: () => ({ setXFrameOptionsMode: () => ({}) }) }),
            getAs: (mime) => ({
              getBytes: () => Array.from(Buffer.from('%PDF-1.4\n%Mock PDF for ' + tplName + ' (' + (tpl.period || '') + ')\n%%EOF')),
              getContentType: () => mime
            })
          })
        };
        return tpl;
      },
      createHtmlOutputFromFile: () => ({ getContent: () => '' })
    },
    ContentService: {
      MimeType: { JSON: 'JSON', TEXT: 'TEXT' },
      createTextOutput: (txt) => {
        let mime = 'TEXT';
        const out = {
          setMimeType: (m) => { mime = m; return out; },
          getContent: () => String(txt),
          getMimeType: () => mime
        };
        return out;
      }
    },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_alg, input) => Array.from(crypto.createHash('sha256').update(String(input), 'utf8').digest()),
      computeHmacSha256Signature: (msg, secret) => Array.from(crypto.createHmac('sha256', String(secret)).update(String(msg), 'utf8').digest()),
      base64Decode: (b64) => Array.from(Buffer.from(b64, 'base64')),
      base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
      newBlob: (bytes, mime, name) => ({
        getBytes: () => bytes,
        getContentType: () => mime,
        getName: () => name
      }),
      formatDate: (date, _tz, pattern) => {
        // Asia/Jakarta (+07:00) formatting
        const d = new Date(date.getTime() + 7 * 3600 * 1000);
        const yyyy = d.getUTCFullYear();
        const MM = String(d.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(d.getUTCDate()).padStart(2, '0');
        const HH = String(d.getUTCHours()).padStart(2, '0');
        const mm = String(d.getUTCMinutes()).padStart(2, '0');
        const ss = String(d.getUTCSeconds()).padStart(2, '0');
        if (pattern === 'yyyy-MM-dd') return `${yyyy}-${MM}-${dd}`;
        if (pattern === 'HH:mm') return `${HH}:${mm}`;
        return `${yyyy}-${MM}-${dd}T${HH}:${mm}:${ss}+07:00`;
      }
    },
    _debug: {
      driveFiles,
      sheetsMap,
      cacheStore,
      setLockShouldFail: (v) => { lockShouldFail = Boolean(v); }
    }
  };

  vm.createContext(sandbox);

  const srcRoot = path.resolve(__dirname, '..', '..', 'backend', 'src');
  const gsFiles = [
    'backend/config/AppConfig.gs',
    'backend/config/SheetSchema.gs',
    'backend/utils/UuidUtil.gs',
    'backend/utils/CryptoUtil.gs',
    'backend/utils/DateUtil.gs',
    'backend/utils/GeoUtil.gs',
    'backend/utils/LockUtil.gs',
    'backend/utils/CacheUtil.gs',
    'backend/utils/ResponseUtil.gs',
    'backend/repositories/BaseRepository.gs',
    'backend/repositories/UserRepository.gs',
    'backend/repositories/EmployeeRepository.gs',
    'backend/repositories/RbacRepositories.gs',
    'backend/repositories/DepartmentRepository.gs',
    'backend/repositories/OfficeRepository.gs',
    'backend/repositories/ShiftRepository.gs',
    'backend/repositories/ScheduleRepository.gs',
    'backend/repositories/AttendanceRepository.gs',
    'backend/repositories/OperationalRepositories.gs',
    'backend/config/DatabaseSetup.gs',
    'backend/services/AuditService.gs',
    'backend/middleware/RateLimitMiddleware.gs',
    'backend/middleware/AuthMiddleware.gs',
    'backend/middleware/RbacMiddleware.gs',
    'backend/middleware/ValidationMiddleware.gs',
    'backend/services/AuthService.gs',
    'backend/services/GeoService.gs',
    'backend/services/DriveStorageService.gs',
    'backend/services/AttendanceService.gs',
    'backend/services/LeaveService.gs',
    'backend/services/CorrectionService.gs',
    'backend/services/MasterServices.gs',
    'backend/services/ReportService.gs',
    'backend/services/DataLifecycleService.gs',
    'Code.gs'
  ];

  for (const rel of gsFiles) {
    const code = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }

  return sandbox;
}

module.exports = { createGasContext };
