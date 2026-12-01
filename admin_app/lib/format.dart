import 'package:flutter/material.dart';

import 'api.dart';

const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/// 12500.5 -> "12,500.50", 12500 -> "12,500"
String number(dynamic value, {bool decimals = false}) {
  final n = numOf(value);
  final negative = n < 0;
  final fixed = n.abs().toStringAsFixed(2);
  final parts = fixed.split('.');
  final whole = parts[0];
  final buf = StringBuffer();
  for (var i = 0; i < whole.length; i++) {
    if (i > 0 && (whole.length - i) % 3 == 0) buf.write(',');
    buf.write(whole[i]);
  }
  final cents = parts[1];
  final showCents = decimals || cents != '00';
  return '${negative ? '-' : ''}$buf${showCents ? '.$cents' : ''}';
}

String money(dynamic value, [String currency = 'PKR']) => '${currency.isEmpty ? 'PKR' : currency} ${number(value)}';

/// Compact numbers for dashboard tiles: 1250000 -> "1.25M"
String compact(dynamic value) {
  final n = numOf(value);
  if (n.abs() >= 1000000) return '${(n / 1000000).toStringAsFixed(n.abs() >= 10000000 ? 1 : 2)}M';
  if (n.abs() >= 100000) return '${(n / 1000).toStringAsFixed(0)}K';
  return number(n);
}

DateTime? parseDate(dynamic v) {
  final s = str(v);
  if (s.isEmpty) return null;
  return DateTime.tryParse(s)?.toLocal();
}

/// "2026-12-01" -> "1 Dec 2026"
String date(dynamic v) {
  final d = parseDate(v);
  if (d == null) return '';
  return '${d.day} ${_months[d.month - 1]} ${d.year}';
}

String dateTime(dynamic v) {
  final d = parseDate(v);
  if (d == null) return '';
  final h = d.hour % 12 == 0 ? 12 : d.hour % 12;
  final m = d.minute.toString().padLeft(2, '0');
  return '${date(v)}, $h:$m ${d.hour < 12 ? 'AM' : 'PM'}';
}

/// "3h ago", "2d ago", or the date
String ago(dynamic v) {
  final d = parseDate(v);
  if (d == null) return '';
  final diff = DateTime.now().difference(d);
  if (diff.inMinutes < 1) return 'just now';
  if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
  if (diff.inHours < 24) return '${diff.inHours}h ago';
  if (diff.inDays < 7) return '${diff.inDays}d ago';
  return date(v);
}

/// Date for the API: "2026-12-01"
String apiDate(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

String initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
  return (parts[0].substring(0, 1) + parts[1].substring(0, 1)).toUpperCase();
}

String titleCase(String s) => s.isEmpty ? s : s[0].toUpperCase() + s.substring(1).replaceAll('_', ' ');

// ---------------------------------------------------------------- statuses
enum Tone { neutral, good, warn, bad, info, brand }

const _statusLabels = {
  'draft': 'Draft',
  'sent': 'Sent',
  'accepted': 'Accepted',
  'rejected': 'Rejected',
  'cancelled': 'Cancelled',
  'overdue': 'Overdue',
  'partial': 'Part paid',
  'paid': 'Paid',
  'planning': 'Planning',
  'active': 'In progress',
  'review': 'In review',
  'done': 'Done',
  'hold': 'On hold',
  'todo': 'To do',
  'doing': 'Doing',
  'valid': 'Valid',
  'revoked': 'Revoked',
  'pending': 'Pending',
  'approved': 'Approved',
  'low': 'Low',
  'normal': 'Normal',
  'high': 'High',
};

String statusLabel(String s) => _statusLabels[s] ?? titleCase(s);

Tone statusTone(String s) {
  switch (s) {
    case 'paid':
    case 'accepted':
    case 'done':
    case 'valid':
    case 'approved':
      return Tone.good;
    case 'partial':
    case 'review':
    case 'pending':
    case 'hold':
    case 'high':
      return Tone.warn;
    case 'overdue':
    case 'rejected':
    case 'cancelled':
    case 'revoked':
      return Tone.bad;
    case 'sent':
    case 'active':
    case 'doing':
      return Tone.info;
    case 'planning':
    case 'todo':
      return Tone.brand;
    default:
      return Tone.neutral;
  }
}

Color toneColor(Tone t, Brightness b) {
  final dark = b == Brightness.dark;
  return switch (t) {
    Tone.good => dark ? const Color(0xFF6FD08C) : const Color(0xFF1E7A3C),
    Tone.warn => dark ? const Color(0xFFF0C15A) : const Color(0xFF8A6200),
    Tone.bad => dark ? const Color(0xFFFF8A6B) : const Color(0xFFB33A1C),
    Tone.info => dark ? const Color(0xFF8FC4FF) : const Color(0xFF1D5FA8),
    Tone.brand => dark ? const Color(0xFFF59A3A) : const Color(0xFFB4500C),
    Tone.neutral => dark ? const Color(0xFFA9A49C) : const Color(0xFF5C564D),
  };
}
