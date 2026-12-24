/**
 * DataLifecycleService — Backup Berkala, Kebijakan Retensi Data Pribadi & Monitoring Kuota Layanan
 */
var DataLifecycleService = (function () {
  var SHEETS_CELL_LIMIT = 10000000; // Batas resmi Google Sheets: 10 juta sel

  function getOrCreateFolderPath_(segments) {
    var current = DriveApp.getFolderById(AppConfig.getDriveRootFolderId());
    for (var i = 0; i < segments.length; i++) {
      var it = current.getFoldersByName(segments[i]);
      current = it.hasNext() ? it.next() : current.createFolder(segments[i]);
    }
    return current;
  }

  function runScheduledBackup(ctx) {
    var ssId = AppConfig.getSpreadsheetId();
    var now = DateUtil.now();
    var ymd = DateUtil.formatYmd(now);
    var parts = ymd.split('-');
    var backupFolder = getOrCreateFolderPath_(['Backups', parts[0], parts[1]]);

    var sourceFile = DriveApp.getFileById(ssId);
    var copyName = 'Backup_AttendanceDB_' + ymd + '_' + DateUtil.formatHm(now).replace(':', '');
    var copyFile = sourceFile.makeCopy(copyName, backupFolder);
    try {
      copyFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    } catch (_) {}

    // Retensi backup lama (hapus yang lebih tua dari BACKUP_RETENTION_DAYS)
    var retentionDays = SettingRepository.getValue('BACKUP_RETENTION_DAYS', 30);
    var cutoffMs = Date.now() - retentionDays * 86400000;
    var purgedCount = 0;
    if (typeof backupFolder.getFiles === 'function') {
      var files = backupFolder.getFiles();
      while (files.hasNext()) {
        var f = files.next();
        if (f.getDateCreated && f.getDateCreated().getTime() < cutoffMs) {
          f.setTrashed(true);
          purgedCount++;
        }
      }
    }

    AuditService.record(ctx || {}, {
      action: 'SYSTEM_BACKUP_COMPLETED',
      entityType: 'Spreadsheet',
      entityId: copyFile.getId(),
      after: { backupName: copyName, purgedOldBackups: purgedCount },
      status: 'SUCCESS'
    });

    return {
      backupFileId: copyFile.getId(),
      backupName: copyName,
      purgedOldBackups: purgedCount,
      timestamp: DateUtil.formatIso(now)
    };
  }

  function runDataRetentionArchive(ctx) {
    var attDays = SettingRepository.getValue('ATTENDANCE_RETENTION_DAYS', 365);
    var auditDays = SettingRepository.getValue('AUDIT_RETENTION_DAYS', 90);
    var todayYmd = DateUtil.formatYmd(DateUtil.now());
    var attCutoffYmd = DateUtil.addDaysYmd(todayYmd, -attDays);
    var auditCutoffIso = DateUtil.addDaysYmd(todayYmd, -auditDays) + 'T00:00:00';

    return LockUtil.withScriptLock(function () {
      BaseRepository.resetMemo();
      var ss = SpreadsheetApp.openById(AppConfig.getSpreadsheetId());
      var archiveFolder = getOrCreateFolderPath_(['Archives', todayYmd.substring(0, 4)]);

      function archiveSheet_(sheetName, dateColName, cutoffVal, isIso) {
        var sheet = ss.getSheetByName(sheetName);
        if (!sheet || sheet.getLastRow() <= 1) return 0;
        var lastRow = sheet.getLastRow();
        var lastCol = sheet.getLastColumn();
        var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
        var headers = values[0];
        var colIdx = headers.indexOf(dateColName);
        if (colIdx === -1) return 0;

        var keepRows = [headers];
        var archiveRows = [];
        for (var r = 1; r < values.length; r++) {
          var rawVal = values[r][colIdx];
          var valStr = rawVal instanceof Date
            ? (isIso ? DateUtil.formatIso(rawVal) : DateUtil.formatYmd(rawVal))
            : String(rawVal || '');
          if (valStr && valStr < cutoffVal) {
            archiveRows.push(values[r]);
          } else {
            keepRows.push(values[r]);
          }
        }
        if (!archiveRows.length) return 0;

        var archSs = SpreadsheetApp.create('Archive_' + sheetName + '_' + todayYmd);
        var archSheet = archSs.getSheets()[0];
        archSheet.setName(sheetName);
        archSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        archSheet.getRange(2, 1, archiveRows.length, headers.length).setValues(archiveRows);
        var archFile = DriveApp.getFileById(archSs.getId());
        try {
          archFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
          if (typeof archFile.moveTo === 'function') archFile.moveTo(archiveFolder);
        } catch (_) {}

        // Rewrite sheet aktif secara batch untuk menjaga performa dan urutan
        sheet.clearContents();
        sheet.getRange(1, 1, keepRows.length, headers.length).setValues(keepRows);
        return archiveRows.length;
      }

      var archivedAtt = archiveSheet_('Attendance', 'attendance_date', attCutoffYmd, false);
      var archivedAudit = archiveSheet_('AuditLogs', 'timestamp', auditCutoffIso, true);
      BaseRepository.resetMemo();

      AuditService.record(ctx || {}, {
        action: 'SYSTEM_RETENTION_ARCHIVED',
        entityType: 'Spreadsheet',
        after: { archivedAttendanceRows: archivedAtt, archivedAuditRows: archivedAudit, attCutoffYmd: attCutoffYmd },
        status: 'SUCCESS'
      });

      return {
        archivedAttendanceRows: archivedAtt,
        archivedAuditRows: archivedAudit,
        attCutoffYmd: attCutoffYmd
      };
    });
  }

  function getSystemHealth() {
    var ss = SpreadsheetApp.openById(AppConfig.getSpreadsheetId());
    var schemaKeys = Object.keys(SheetSchema.SHEETS);
    var totalCells = 0;
    var sheetStats = [];

    for (var i = 0; i < schemaKeys.length; i++) {
      var def = SheetSchema.SHEETS[schemaKeys[i]];
      var sh = ss.getSheetByName(def.name);
      var rows = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
      var cols = sh ? sh.getLastColumn() : def.columns.length;
      var cells = (rows + 1) * cols;
      totalCells += cells;
      sheetStats.push({ name: def.name, rows: rows, cols: cols, cells: cells });
    }

    var usagePct = Number(((totalCells / SHEETS_CELL_LIMIT) * 100).toFixed(2));
    var lastBackup = AuditLogRepository.findWhere(function (l) {
      return l.action === 'SYSTEM_BACKUP_COMPLETED';
    }).sort(function (a, b) {
      return String(b.timestamp).localeCompare(String(a.timestamp));
    })[0];

    return {
      totalCellsUsed: totalCells,
      sheetsCellLimit: SHEETS_CELL_LIMIT,
      quotaUsagePercent: usagePct,
      status: usagePct > 80 ? 'WARNING' : 'HEALTHY',
      lastBackupAt: lastBackup ? lastBackup.timestamp : null,
      sheetStats: sheetStats
    };
  }

  function restoreFromBackup(ctx, payload) {
    var backupFileId = String((payload && payload.backupFileId) || '').trim();
    if (!backupFileId) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'backupFileId wajib diisi.');
    }

    // Buat snapshot keamanan sebelum pemulihan
    var preRestoreBackup = runScheduledBackup(ctx);
    var backupSs = SpreadsheetApp.openById(backupFileId);
    var targetSs = SpreadsheetApp.openById(AppConfig.getSpreadsheetId());
    var schemaKeys = Object.keys(SheetSchema.SHEETS);

    // Validasi integritas seluruh 15 sheet di file backup sebelum menimpa data aktif
    for (var i = 0; i < schemaKeys.length; i++) {
      var def = SheetSchema.SHEETS[schemaKeys[i]];
      if (!backupSs.getSheetByName(def.name)) {
        throw ResponseUtil.createAppError('VALIDATION_ERROR', 'File backup tidak valid: sheet "' + def.name + '" tidak ditemukan.');
      }
    }

    return LockUtil.withScriptLock(function () {
      var restoredSheets = 0;
      for (var k = 0; k < schemaKeys.length; k++) {
        var sDef = SheetSchema.SHEETS[schemaKeys[k]];
        var srcSheet = backupSs.getSheetByName(sDef.name);
        var dstSheet = targetSs.getSheetByName(sDef.name) || targetSs.insertSheet(sDef.name);
        var lastRow = srcSheet.getLastRow();
        var lastCol = srcSheet.getLastColumn();
        dstSheet.clearContents();
        if (lastRow > 0 && lastCol > 0) {
          var matrix = srcSheet.getRange(1, 1, lastRow, lastCol).getValues();
          dstSheet.getRange(1, 1, matrix.length, matrix[0].length).setValues(matrix);
        }
        CacheUtil.remove('repo_all_' + sDef.name);
        restoredSheets++;
      }

      BaseRepository.resetMemo();
      AuditService.record(ctx || {}, {
        action: 'SYSTEM_RESTORE_COMPLETED',
        entityType: 'Spreadsheet',
        entityId: backupFileId,
        after: { restoredSheets: restoredSheets, preRestoreBackupId: preRestoreBackup.backupFileId },
        status: 'SUCCESS'
      });

      return {
        restoredSheets: restoredSheets,
        preRestoreBackupId: preRestoreBackup.backupFileId,
        timestamp: DateUtil.formatIso(DateUtil.now())
      };
    });
  }

  return {
    runScheduledBackup: runScheduledBackup,
    runDataRetentionArchive: runDataRetentionArchive,
    restoreFromBackup: restoreFromBackup,
    getSystemHealth: getSystemHealth
  };
})();
