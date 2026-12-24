/**
 * DriveStorageService — Penyimpanan Privat Foto Selfie & Lampiran di Google Drive
 * - Validasi MIME & binary magic bytes
 * - Struktur folder terorganisir /Selfies/YYYY/MM/DD/
 * - Tanpa izin akses publik; akses pratinjau wajib terotorisasi melalui backend
 */
var DriveStorageService = (function () {
  function getOrCreateSubfolder_(parentFolder, name) {
    var it = parentFolder.getFoldersByName(name);
    if (it.hasNext()) return it.next();
    return parentFolder.createFolder(name);
  }

  function decodeAndValidateDataUri_(dataUri, allowedMimes, maxBytes) {
    if (!dataUri || typeof dataUri !== 'string') {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Data gambar/berkas wajib dikirim.');
    }
    var match = dataUri.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
    if (!match) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Format base64 berkas tidak valid.');
    }
    var mimeType = match[1].toLowerCase();
    if (allowedMimes.indexOf(mimeType) === -1) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Tipe berkas "' + mimeType + '" tidak diizinkan.');
    }
    var bytes = Utilities.base64Decode(match[2]);
    if (bytes.length > maxBytes) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Ukuran berkas melebihi batas maksimal yang diizinkan.');
    }

    // Validasi Magic Bytes
    var b0 = bytes[0] & 0xff;
    var b1 = bytes[1] & 0xff;
    var b2 = bytes[2] & 0xff;
    var b3 = bytes[3] & 0xff;
    var validMagic = false;
    var ext = 'bin';

    if (mimeType === 'image/jpeg' && b0 === 0xff && b1 === 0xd8 && b2 === 0xff) {
      validMagic = true;
      ext = 'jpg';
    } else if (mimeType === 'image/png' && b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47) {
      validMagic = true;
      ext = 'png';
    } else if (mimeType === 'application/pdf' && b0 === 0x25 && b1 === 0x50 && b2 === 0x44 && b3 === 0x46) {
      validMagic = true;
      ext = 'pdf';
    }

    if (!validMagic) {
      throw ResponseUtil.createAppError('VALIDATION_ERROR', 'Isi biner berkas tidak cocok dengan tipe MIME yang diklaim.');
    }

    return { mimeType: mimeType, bytes: bytes, ext: ext };
  }

  function savePrivateFile_(folderSegments, fileName, decoded) {
    var root = DriveApp.getFolderById(AppConfig.getDriveRootFolderId());
    var current = root;
    for (var i = 0; i < folderSegments.length; i++) {
      current = getOrCreateSubfolder_(current, folderSegments[i]);
    }
    var blob = Utilities.newBlob(decoded.bytes, decoded.mimeType, fileName);
    var file = current.createFile(blob);
    // Pastikan tidak dibagikan ke publik
    try {
      file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    } catch (_) {}
    return {
      fileId: file.getId(),
      mimeType: decoded.mimeType
    };
  }

  function saveSelfie(employeeCode, attendanceType, attendanceId, dataUri, ymd) {
    var decoded = decodeAndValidateDataUri_(dataUri, ['image/jpeg', 'image/png'], AppConfig.DEFAULTS.MAX_SELFIE_BYTES);
    var parts = String(ymd).split('-');
    var safeCode = String(employeeCode || 'EMP').replace(/[^A-Za-z0-9_-]/g, '');
    var fileName = safeCode + '_' + attendanceType + '_' + attendanceId + '.' + decoded.ext;
    return savePrivateFile_(['Selfies', parts[0], parts[1], parts[2]], fileName, decoded);
  }

  function saveAttachment(categoryFolder, employeeCode, entityId, dataUri, ymd) {
    var decoded = decodeAndValidateDataUri_(dataUri, ['image/jpeg', 'image/png', 'application/pdf'], AppConfig.DEFAULTS.MAX_ATTACHMENT_BYTES);
    var parts = String(ymd).split('-');
    var safeCode = String(employeeCode || 'EMP').replace(/[^A-Za-z0-9_-]/g, '');
    var fileName = safeCode + '_' + entityId + '.' + decoded.ext;
    return savePrivateFile_([categoryFolder, parts[0], parts[1]], fileName, decoded);
  }

  function deleteFileQuietly(fileId) {
    if (!fileId) return;
    try {
      DriveApp.getFileById(fileId).setTrashed(true);
    } catch (_) {}
  }

  function getAuthorizedPreview(ctx, payload) {
    var fileId = String((payload && payload.fileId) || '').trim();
    if (!fileId) throw ResponseUtil.createAppError('VALIDATION_ERROR', 'fileId wajib diisi.');

    // Jika EMPLOYEE, verifikasi fileId memang milik karyawan tersebut pada tabel Attendance/Leave/Correction
    if (ctx.session.roleCode !== 'ADMIN') {
      var empId = ctx.session.employeeId;
      var ownsAtt = AttendanceRepository.findOne(function (a) {
        return a.employee_id === empId && (a.checkin_photo_file_id === fileId || a.checkout_photo_file_id === fileId);
      });
      var ownsLeave = !ownsAtt && LeaveRequestRepository.findOne(function (l) {
        return l.employee_id === empId && l.attachment_file_id === fileId;
      });
      var ownsCorr = !ownsAtt && !ownsLeave && AttendanceCorrectionRepository.findOne(function (c) {
        return c.employee_id === empId && c.evidence_file_id === fileId;
      });
      if (!ownsAtt && !ownsLeave && !ownsCorr) {
        AuditService.record(ctx, { action: 'IDOR_FILE_ACCESS_DENIED', entityType: 'DriveFile', entityId: fileId, status: 'DENIED' });
        throw ResponseUtil.createAppError('FORBIDDEN', 'Anda tidak berhak melihat berkas ini.');
      }
    }

    var file = DriveApp.getFileById(fileId);
    var blob = file.getBlob();
    var mime = blob.getContentType();
    var b64 = Utilities.base64Encode(blob.getBytes());
    return {
      mimeType: mime,
      dataUri: 'data:' + mime + ';base64,' + b64
    };
  }

  return {
    saveSelfie: saveSelfie,
    saveAttachment: saveAttachment,
    deleteFileQuietly: deleteFileQuietly,
    getAuthorizedPreview: getAuthorizedPreview
  };
})();
