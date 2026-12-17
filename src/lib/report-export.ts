import type { AttendanceLogItem } from './types';

export interface MatrixEmployeeRow {
  employeeId: string;
  fullName: string;
  department: string;
  phone: string;
  employeeCode: string | null;
  jobTitle: string | null;
  bySessionId: Map<string, AttendanceLogItem>;
  attendedCount: number;
}

export function escapeCsvCell(raw: string): string {
  const safe = raw.replace(/"/g, '""');
  return `"${safe}"`;
}

export function downloadCsvFile(filename: string, rows: string[][]): void {
  const csvContent =
    '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

