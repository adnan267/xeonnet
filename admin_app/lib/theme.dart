import 'package:flutter/material.dart';

/// Xeon Net brand colours (same as the website).
class Brand {
  static const orange = Color(0xFFF08A24);
  static const orangeDeep = Color(0xFFD6400F);
  static const ink = Color(0xFF160A02);
  static const darkBg = Color(0xFF0B0B0C);
  static const darkSurface = Color(0xFF141416);
  static const darkSurface2 = Color(0xFF1B1B1E);
  static const darkLine = Color(0xFF27272B);
  static const lightBg = Color(0xFFFAF8F5);
  static const lightSurface = Color(0xFFFFFFFF);
  static const lightSurface2 = Color(0xFFF3EFE9);
  static const lightLine = Color(0xFFE6E0D7);

  static const gradient = LinearGradient(
    colors: [Color(0xFFF0A21F), Color(0xFFE5701A), Color(0xFFD6400F)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
}

ThemeData buildTheme(Brightness b) {
  final dark = b == Brightness.dark;
  final scheme = ColorScheme.fromSeed(seedColor: Brand.orange, brightness: b).copyWith(
    primary: Brand.orange,
    onPrimary: Brand.ink,
    secondary: dark ? const Color(0xFFF59A3A) : const Color(0xFFB4500C),
    surface: dark ? Brand.darkSurface : Brand.lightSurface,
    onSurface: dark ? const Color(0xFFF5F3EF) : const Color(0xFF17150F),
    onSurfaceVariant: dark ? const Color(0xFFA9A49C) : const Color(0xFF5C564D),
    outline: dark ? Brand.darkLine : Brand.lightLine,
    outlineVariant: dark ? Brand.darkLine : Brand.lightLine,
    surfaceContainerHighest: dark ? Brand.darkSurface2 : Brand.lightSurface2,
  );
  final base = ThemeData(useMaterial3: true, colorScheme: scheme, brightness: b);
  return base.copyWith(
    scaffoldBackgroundColor: dark ? Brand.darkBg : Brand.lightBg,
    appBarTheme: AppBarTheme(
      backgroundColor: dark ? Brand.darkBg : Brand.lightBg,
      foregroundColor: scheme.onSurface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: scheme.onSurface, letterSpacing: -0.3),
    ),
    dividerColor: scheme.outline,
    splashFactory: InkSparkle.splashFactory,
  );
}

/// Rounded card used across the app.
BoxDecoration cardDecoration(BuildContext context) {
  final s = Theme.of(context).colorScheme;
  return BoxDecoration(
    color: s.surface,
    borderRadius: BorderRadius.circular(18),
    border: Border.all(color: s.outline),
  );
}

InputDecoration field(BuildContext context, String? label, {String? hint, IconData? icon, String? error, Widget? suffix}) {
  final s = Theme.of(context).colorScheme;
  final border = OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: s.outline));
  return InputDecoration(
    labelText: label,
    hintText: hint,
    errorText: error,
    prefixIcon: icon == null ? null : Icon(icon, size: 20),
    suffixIcon: suffix,
    filled: true,
    fillColor: s.surface,
    border: border,
    enabledBorder: border,
    focusedBorder: border.copyWith(borderSide: const BorderSide(color: Brand.orange, width: 1.6)),
    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
  );
}
