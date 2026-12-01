import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

typedef Json = Map<String, dynamic>;

/// Error the server sent back (wrong password, missing field, no permission...).
class ApiException implements Exception {
  ApiException(this.message, [this.status = 0, this.fields = const {}]);
  final String message;
  final int status;
  final Map<String, String> fields;
  @override
  String toString() => message;
}

/// Talks to the Xeon Net API: `<base>/api/...`.
/// The website (Next.js) forwards /api to the Django backend, so the base is the website address.
class Api {
  Api._();

  static const String defaultBase = String.fromEnvironment('API_BASE', defaultValue: 'https://xeonnet.site');
  static String base = defaultBase;
  static String? token;

  /// Called when the server says the login is no longer valid (401).
  static VoidCallback? onExpired;

  static Future<dynamic> get(String path, [Map<String, String>? query]) => _send('GET', path, query: query);
  static Future<dynamic> post(String path, [Object? body]) => _send('POST', path, body: body ?? <String, dynamic>{});
  static Future<dynamic> patch(String path, Object body) => _send('PATCH', path, body: body);
  static Future<dynamic> delete(String path) => _send('DELETE', path);

  static Uri uri(String path, [Map<String, String>? query]) {
    final clean = path.startsWith('/') ? path.substring(1) : path;
    final u = Uri.parse('${base.replaceAll(RegExp(r'/+$'), '')}/api/$clean');
    final q = <String, String>{};
    query?.forEach((k, v) {
      if (v.isNotEmpty) q[k] = v;
    });
    return q.isEmpty ? u : u.replace(queryParameters: q);
  }

  static Future<dynamic> _send(String method, String path, {Map<String, String>? query, Object? body}) async {
    final req = http.Request(method, uri(path, query));
    req.headers['Accept'] = 'application/json';
    if (token != null) req.headers['Authorization'] = 'Bearer $token';
    if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.body = jsonEncode(body);
    }
    http.Response res;
    try {
      final streamed = await req.send().timeout(const Duration(seconds: 25));
      res = await http.Response.fromStream(streamed);
    } on TimeoutException {
      throw ApiException('The server is taking too long. Check your internet and try again.');
    } catch (_) {
      throw ApiException('You are offline. Check your internet connection.');
    }
    dynamic data;
    final text = utf8.decode(res.bodyBytes, allowMalformed: true);
    if (text.isNotEmpty) {
      try {
        data = jsonDecode(text);
      } catch (_) {
        data = null;
      }
    }
    if (res.statusCode >= 400) {
      if (res.statusCode == 401 && token != null) onExpired?.call();
      throw ApiException(_message(data, res.statusCode), res.statusCode, _fields(data));
    }
    return data;
  }

  static Map<String, String> _fields(dynamic data) {
    final out = <String, String>{};
    if (data is Map) {
      data.forEach((k, v) {
        out[k.toString()] = v is List && v.isNotEmpty ? v.first.toString() : v.toString();
      });
    }
    return out;
  }

  static String _message(dynamic data, int status) {
    if (data is Map && data.isNotEmpty) {
      final detail = data['detail'];
      if (detail is String) return detail;
      if (detail is List && detail.isNotEmpty) return detail.first.toString();
      final first = data.entries.first;
      final v = first.value is List && (first.value as List).isNotEmpty ? (first.value as List).first : first.value;
      final field = first.key.toString();
      if (field == 'non_field_errors') return v.toString();
      return '${field.replaceAll('_', ' ')}: $v';
    }
    if (status == 403) return 'You do not have permission for this.';
    if (status == 404) return 'Not found.';
    return status >= 500 ? 'The server had a problem. Please try again.' : 'Request failed ($status).';
  }
}

// ---------------------------------------------------------------- safe JSON helpers
String str(dynamic v) => v == null ? '' : v.toString();

num numOf(dynamic v) {
  if (v is num) return v;
  return num.tryParse(str(v)) ?? 0;
}

int intOf(dynamic v) => numOf(v).toInt();

bool boolOf(dynamic v) => v == true || v == 1 || v == 'true';

Json obj(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

List<Json> listOf(dynamic v) =>
    v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Json>[];
