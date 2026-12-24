/**
 * Definisi Skema Kanonik 15 Sheet Google Sheets (UUID Primary Keys)
 */
var SheetSchema = (function () {
  var SHEETS = {
    USERS: {
      name: 'Users',
      cacheable: false,
      columns: [
        'id', 'employee_id', 'role_id', 'username', 'password_hash', 'password_salt',
        'status', 'failed_login_attempts', 'locked_until', 'must_change_password',
        'last_login_at', 'created_at', 'updated_at', 'deleted_at'
      ],
      validations: {
        status: ['ACTIVE', 'LOCKED', 'INACTIVE']
      }
    },
    EMPLOYEES: {
      name: 'Employees',
      cacheable: true,
      columns: [
        'id', 'employee_code', 'full_name', 'email', 'phone', 'department_id',
        'default_office_id', 'default_shift_id', 'job_title', 'employment_status',
        'join_date', 'created_at', 'updated_at', 'deleted_at'
      ],
      validations: {
        employment_status: ['ACTIVE', 'PROBATION', 'SUSPENDED', 'RESIGNED']
      }
    },
    ROLES: {
      name: 'Roles',
      cacheable: true,
      columns: ['id', 'code', 'name', 'description', 'is_system', 'is_active', 'created_at', 'updated_at'],
      validations: {
        code: ['ADMIN', 'EMPLOYEE']
      }
    },
    PERMISSIONS: {
      name: 'Permissions',
      cacheable: true,
      columns: ['id', 'code', 'module', 'action', 'description', 'created_at']
    },
    ROLE_PERMISSIONS: {
      name: 'RolePermissions',
      cacheable: true,
      columns: ['id', 'role_id', 'permission_id', 'created_at']
    },
    DEPARTMENTS: {
      name: 'Departments',
      cacheable: true,
      columns: ['id', 'code', 'name', 'head_employee_id', 'description', 'is_active', 'created_at', 'updated_at']
    },
    OFFICES: {
      name: 'Offices',
      cacheable: true,
      columns: ['id', 'code', 'name', 'address', 'latitude', 'longitude', 'radius_meters', 'timezone', 'is_active', 'created_at', 'updated_at']
    },
    SHIFTS: {
      name: 'Shifts',
      cacheable: true,
      columns: [
        'id', 'code', 'name', 'start_time', 'end_time', 'is_overnight',
        'grace_period_minutes', 'early_checkout_tolerance_minutes', 'break_duration_minutes',
        'is_active', 'created_at', 'updated_at'
      ]
    },
    SCHEDULES: {
      name: 'Schedules',
      cacheable: false,
      columns: ['id', 'employee_id', 'shift_id', 'office_id', 'work_date', 'schedule_type', 'is_day_off', 'notes', 'created_by', 'created_at', 'updated_at'],
      validations: {
        schedule_type: ['REGULAR', 'OVERTIME', 'HOLIDAY_WORK', 'WFH']
      }
    },
    ATTENDANCE: {
      name: 'Attendance',
      cacheable: false,
      columns: [
        'id', 'employee_id', 'schedule_id', 'office_id', 'shift_id', 'attendance_date',
        'checkin_time', 'checkin_lat', 'checkin_lng', 'checkin_accuracy_m', 'checkin_distance_m',
        'checkin_photo_file_id', 'checkout_time', 'checkout_lat', 'checkout_lng',
        'checkout_accuracy_m', 'checkout_distance_m', 'checkout_photo_file_id',
        'status', 'late_minutes', 'early_leave_minutes', 'work_duration_minutes',
        'is_outside_radius', 'anomaly_flags', 'device_info', 'notes', 'created_at', 'updated_at'
      ],
      validations: {
        status: ['PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'CORRECTED']
      }
    },
    LEAVE_REQUESTS: {
      name: 'LeaveRequests',
      cacheable: false,
      columns: [
        'id', 'employee_id', 'leave_type', 'start_date', 'end_date', 'total_days',
        'reason', 'attachment_file_id', 'status', 'reviewed_by', 'reviewed_at',
        'review_notes', 'created_at', 'updated_at'
      ],
      validations: {
        leave_type: ['ANNUAL_LEAVE', 'SICK', 'PERMIT', 'UNPAID'],
        status: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']
      }
    },
    HOLIDAYS: {
      name: 'Holidays',
      cacheable: true,
      columns: ['id', 'holiday_date', 'name', 'holiday_type', 'applies_to_all_offices', 'office_id', 'description', 'created_at', 'updated_at'],
      validations: {
        holiday_type: ['NATIONAL', 'COMPANY']
      }
    },
    ATTENDANCE_CORRECTIONS: {
      name: 'AttendanceCorrections',
      cacheable: false,
      columns: [
        'id', 'attendance_id', 'employee_id', 'target_date', 'correction_type',
        'requested_checkin_time', 'requested_checkout_time', 'requested_office_id',
        'reason', 'evidence_file_id', 'status', 'reviewed_by', 'reviewed_at',
        'review_notes', 'created_at', 'updated_at'
      ],
      validations: {
        correction_type: ['MISSED_CHECKIN', 'MISSED_CHECKOUT', 'TIME_ADJUSTMENT', 'LOCATION_ISSUE'],
        status: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']
      }
    },
    AUDIT_LOGS: {
      name: 'AuditLogs',
      cacheable: false,
      columns: [
        'id', 'timestamp', 'actor_user_id', 'actor_role', 'action', 'entity_type',
        'entity_id', 'before_json', 'after_json', 'status', 'client_meta', 'correlation_id'
      ],
      validations: {
        status: ['SUCCESS', 'FAILURE', 'DENIED']
      }
    },
    SETTINGS: {
      name: 'Settings',
      cacheable: true,
      columns: ['id', 'key', 'value', 'value_type', 'category', 'description', 'updated_by', 'updated_at'],
      validations: {
        value_type: ['STRING', 'NUMBER', 'BOOLEAN', 'JSON'],
        category: ['GENERAL', 'ATTENDANCE', 'SECURITY', 'STORAGE']
      }
    }
  };

  return { SHEETS: SHEETS };
})();
