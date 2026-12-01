import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'api.dart';

enum SessionStatus { loading, signedOut, signedIn }

/// Login state for the whole app. The token is kept in the phone's secure storage (Keystore / Keychain).
class Session extends ChangeNotifier {
  Session._();
  static final Session instance = Session._();

  static const _storage = FlutterSecureStorage();
  static const _kToken = 'xn_token';
  static const _kUser = 'xn_user';
  static const _kBase = 'xn_base';

  SessionStatus status = SessionStatus.loading;
  Json user = {};

  String get name {
    final n = str(user['name']);
    return n.isEmpty ? str(user['email']) : n;
  }

  String get role => str(user['role']);
  bool get isAdmin => role == 'admin';

  /// Module permissions from the server, e.g. can('documents', write: true).
  bool can(String module, {bool write = false}) {
    final m = obj(obj(user['modules'])[module]);
    return boolOf(m[write ? 'write' : 'read']);
  }

  Future<void> restore() async {
    Api.onExpired = () => _clear();
    try {
      final base = await _storage.read(key: _kBase);
      if (base != null && base.isNotEmpty) Api.base = base;
      final tok = await _storage.read(key: _kToken);
      final saved = await _storage.read(key: _kUser);
      if (tok != null && saved != null) {
        Api.token = tok;
        user = obj(jsonDecode(saved));
        status = SessionStatus.signedIn;
        notifyListeners();
        refreshUser();
        return;
      }
    } catch (_) {
      // storage unreadable (e.g. after a backup restore) — start signed out
    }
    status = SessionStatus.signedOut;
    notifyListeners();
  }

  Future<void> login(String email, String password) async {
    final data = obj(await Api.post('auth/app/login', {
      'email': email.trim(),
      'password': password,
      'device_name': 'Xeon Net Admin (${defaultTargetPlatform.name})',
      'platform': defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android',
    }));
    final u = obj(data['user']);
    final tok = str(data['token']);
    if (tok.isEmpty) throw ApiException('Login failed. Please try again.');
    if (boolOf(u['is_client']) || boolOf(u['is_remote']) || boolOf(u['is_student'])) {
      Api.token = tok;
      try {
        await Api.post('auth/app/logout');
      } catch (_) {}
      Api.token = null;
      throw ApiException('This app is for Xeon Net staff. Clients, students and remote workers can use the website.');
    }
    Api.token = tok;
    user = u;
    await _storage.write(key: _kToken, value: tok);
    await _storage.write(key: _kUser, value: jsonEncode(u));
    status = SessionStatus.signedIn;
    notifyListeners();
  }

  Future<void> refreshUser() async {
    try {
      user = obj(await Api.get('auth/me'));
      await _storage.write(key: _kUser, value: jsonEncode(user));
      notifyListeners();
    } catch (_) {
      // offline: keep the saved copy
    }
  }

  Future<void> setBase(String url) async {
    var u = url.trim();
    if (u.isEmpty) u = Api.defaultBase;
    if (!u.startsWith('http')) u = 'https://$u';
    u = u.replaceAll(RegExp(r'/+$'), '');
    Api.base = u;
    await _storage.write(key: _kBase, value: u);
    notifyListeners();
  }

  Future<void> logout() async {
    try {
      await Api.post('auth/app/logout');
    } catch (_) {}
    await _clear();
  }

  Future<void> _clear() async {
    Api.token = null;
    user = {};
    try {
      await _storage.delete(key: _kToken);
      await _storage.delete(key: _kUser);
    } catch (_) {}
    status = SessionStatus.signedOut;
    notifyListeners();
  }
}
