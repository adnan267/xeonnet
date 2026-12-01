import 'package:flutter/material.dart';

import 'screens/home.dart';
import 'screens/login.dart';
import 'session.dart';
import 'theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  Session.instance.restore();
  runApp(const XeonAdminApp());
}

class XeonAdminApp extends StatelessWidget {
  const XeonAdminApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Xeon Net Admin',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      themeMode: ThemeMode.system,
      home: ListenableBuilder(
        listenable: Session.instance,
        builder: (context, _) {
          return switch (Session.instance.status) {
            SessionStatus.loading => const Splash(),
            SessionStatus.signedOut => const LoginScreen(),
            SessionStatus.signedIn => HomeShell(key: ValueKey(Session.instance.user['id'])),
          };
        },
      ),
    );
  }
}

class Splash extends StatelessWidget {
  const Splash({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Image.asset(Theme.of(context).brightness == Brightness.dark ? 'assets/logo-mark.png' : 'assets/logo-mark-light.png', width: 110),
          const SizedBox(height: 28),
          const SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 2.5)),
        ]),
      ),
    );
  }
}
