import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import 'api.dart';
import 'format.dart';
import 'theme.dart';

/// Loads data, shows a spinner / error with retry, and supports pull-to-refresh.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder});
  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;

  @override
  State<Loader<T>> createState() => LoaderState<T>();
}

class LoaderState<T> extends State<Loader<T>> {
  late Future<T> _future;

  @override
  void initState() {
    super.initState();
    _future = widget.load();
  }

  Future<void> reload() async {
    final f = widget.load();
    setState(() => _future = f);
    try {
      await f;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<T>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Center(child: Padding(padding: EdgeInsets.all(40), child: CircularProgressIndicator()));
        }
        if (snap.hasError) {
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: [ErrorBox(message: snap.error.toString(), onRetry: reload)],
            ),
          );
        }
        return RefreshIndicator(onRefresh: reload, child: widget.builder(context, snap.data as T, reload));
      },
    );
  }
}

class ErrorBox extends StatelessWidget {
  const ErrorBox({super.key, required this.message, this.onRetry});
  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 80, 24, 24),
      child: Column(
        children: [
          Icon(Icons.cloud_off_rounded, size: 48, color: Theme.of(context).colorScheme.onSurfaceVariant),
          const SizedBox(height: 16),
          Text(message, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodyLarge),
          if (onRetry != null) ...[
            const SizedBox(height: 16),
            OutlinedButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh), label: const Text('Try again')),
          ],
        ],
      ),
    );
  }
}

class EmptyBox extends StatelessWidget {
  const EmptyBox({super.key, required this.icon, required this.title, this.text});
  final IconData icon;
  final String title;
  final String? text;

  @override
  Widget build(BuildContext context) {
    final s = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(32, 72, 32, 32),
      child: Column(
        children: [
          Container(
            width: 72,
            height: 72,
            decoration: BoxDecoration(color: Brand.orange.withAlpha(30), shape: BoxShape.circle),
            child: Icon(icon, size: 34, color: Brand.orange),
          ),
          const SizedBox(height: 16),
          Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700), textAlign: TextAlign.center),
          if (text != null) ...[
            const SizedBox(height: 6),
            Text(text!, textAlign: TextAlign.center, style: TextStyle(color: s.onSurfaceVariant)),
          ],
        ],
      ),
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip(this.status, {super.key, this.label});
  final String status;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final c = toneColor(statusTone(status), Theme.of(context).brightness);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: c.withAlpha(36), borderRadius: BorderRadius.circular(99)),
      child: Text(label ?? statusLabel(status),
          style: TextStyle(color: c, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.2)),
    );
  }
}

class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 42});
  final String name;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(gradient: Brand.gradient, borderRadius: BorderRadius.circular(size / 3)),
      child: Text(initials(name),
          style: TextStyle(color: Brand.ink, fontWeight: FontWeight.w800, fontSize: size * 0.36)),
    );
  }
}

/// Dashboard number tile.
class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, required this.icon, this.tone = Tone.brand, this.onTap, this.hint});
  final String label;
  final String value;
  final IconData icon;
  final Tone tone;
  final VoidCallback? onTap;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    final s = Theme.of(context).colorScheme;
    final c = toneColor(tone, Theme.of(context).brightness);
    return Material(
      color: s.surface,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(18), border: Border.all(color: s.outline)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(children: [
                Container(
                  padding: const EdgeInsets.all(7),
                  decoration: BoxDecoration(color: c.withAlpha(34), borderRadius: BorderRadius.circular(10)),
                  child: Icon(icon, size: 18, color: c),
                ),
                const Spacer(),
                if (onTap != null) Icon(Icons.chevron_right_rounded, size: 20, color: s.onSurfaceVariant),
              ]),
              const SizedBox(height: 12),
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(value, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, letterSpacing: -0.5)),
              ),
              const SizedBox(height: 2),
              Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: s.onSurfaceVariant, fontSize: 13, fontWeight: FontWeight.w600)),
              if (hint != null) Text(hint!, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: c, fontSize: 12, fontWeight: FontWeight.w700)),
            ],
          ),
        ),
      ),
    );
  }
}

/// Grid of StatTiles, 2 per row on phones.
class StatGrid extends StatelessWidget {
  const StatGrid({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, c) {
      final cols = c.maxWidth > 700 ? 4 : 2;
      const gap = 12.0;
      final w = (c.maxWidth - gap * (cols - 1)) / cols;
      return Wrap(spacing: gap, runSpacing: gap, children: [for (final ch in children) SizedBox(width: w, child: ch)]);
    });
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.action, this.onAction});
  final String text;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 24, 4, 10),
      child: Row(children: [
        Expanded(child: Text(text, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
        if (action != null) TextButton(onPressed: onAction, child: Text(action!)),
      ]),
    );
  }
}

/// White/dark rounded box around a group of rows.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.children, this.padding = EdgeInsets.zero});
  final List<Widget> children;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (var i = 0; i < children.length; i++) {
      if (i > 0) rows.add(Divider(height: 1, color: Theme.of(context).colorScheme.outline));
      rows.add(children[i]);
    }
    return Container(
      padding: padding,
      decoration: cardDecoration(context),
      clipBehavior: Clip.antiAlias,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: rows),
    );
  }
}

class InfoRow extends StatelessWidget {
  const InfoRow(this.label, this.value, {super.key, this.bold = false});
  final String label;
  final String value;
  final bool bold;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(width: 110, child: Text(label, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant))),
        Expanded(child: Text(value.isEmpty ? '—' : value, textAlign: TextAlign.right, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w600))),
      ]),
    );
  }
}

/// Search box used at the top of lists.
class SearchBox extends StatelessWidget {
  const SearchBox({super.key, required this.hint, required this.onChanged, this.controller});
  final String hint;
  final ValueChanged<String> onChanged;
  final TextEditingController? controller;

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: controller,
      onChanged: onChanged,
      textInputAction: TextInputAction.search,
      decoration: field(context, null, hint: hint, icon: Icons.search_rounded),
    );
  }
}

/// Row of filter chips.
class FilterChips extends StatelessWidget {
  const FilterChips({super.key, required this.options, required this.value, required this.onChanged});
  final List<MapEntry<String, String>> options;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 40,
      child: ListView(
        scrollDirection: Axis.horizontal,
        children: [
          for (final o in options)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: ChoiceChip(
                label: Text(o.value),
                selected: value == o.key,
                onSelected: (_) => onChanged(o.key),
                showCheckmark: false,
              ),
            ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------- feedback + actions
void toast(BuildContext context, String message, {bool error = false}) {
  final m = ScaffoldMessenger.maybeOf(context);
  if (m == null) return;
  m.hideCurrentSnackBar();
  m.showSnackBar(SnackBar(
    content: Text(message),
    behavior: SnackBarBehavior.floating,
    backgroundColor: error ? const Color(0xFFB33A1C) : null,
  ));
}

Future<bool> confirm(BuildContext context, String title, String text, {String yes = 'Yes', bool danger = false}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      title: Text(title),
      content: Text(text),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
        FilledButton(
          style: danger ? FilledButton.styleFrom(backgroundColor: const Color(0xFFB33A1C), foregroundColor: Colors.white) : null,
          onPressed: () => Navigator.pop(c, true),
          child: Text(yes),
        ),
      ],
    ),
  );
  return ok == true;
}

/// Asks for one line of text (a note, a reference...). Returns null when cancelled.
Future<String?> askText(BuildContext context, String title, {String label = 'Note (optional)', String initial = '', String yes = 'Save', bool mustFill = false}) async {
  final ctrl = TextEditingController(text: initial);
  final res = await showDialog<String>(
    context: context,
    builder: (c) => AlertDialog(
      title: Text(title),
      content: TextField(controller: ctrl, autofocus: true, maxLines: 3, minLines: 1, decoration: field(c, label)),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c), child: const Text('Cancel')),
        FilledButton(
          onPressed: () {
            if (mustFill && ctrl.text.trim().isEmpty) return;
            Navigator.pop(c, ctrl.text.trim());
          },
          child: Text(yes),
        ),
      ],
    ),
  );
  return res;
}

/// Runs an API call, shows a message, and returns true when it worked.
Future<bool> run(BuildContext context, Future<dynamic> Function() action, {String? success}) async {
  try {
    await action();
    if (success != null && context.mounted) toast(context, success);
    return true;
  } catch (e) {
    if (context.mounted) toast(context, e.toString(), error: true);
    return false;
  }
}

Future<void> openUrl(BuildContext context, String url) async {
  var ok = false;
  try {
    ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  } catch (_) {
    ok = false;
  }
  if (!ok && context.mounted) toast(context, 'Could not open $url', error: true);
}

String digitsOnly(String phone) => phone.replaceAll(RegExp(r'[^0-9]'), '');

Future<void> phoneCall(BuildContext context, String phone) => openUrl(context, 'tel:${phone.replaceAll(' ', '')}');

Future<void> whatsapp(BuildContext context, String phone, [String text = '']) {
  final p = digitsOnly(phone);
  final q = text.isEmpty ? '' : '?text=${Uri.encodeComponent(text)}';
  return openUrl(context, p.isEmpty ? 'https://wa.me/$q' : 'https://wa.me/$p$q');
}

Future<void> sendEmail(BuildContext context, String to, {String subject = '', String body = ''}) {
  final q = <String>[];
  if (subject.isNotEmpty) q.add('subject=${Uri.encodeComponent(subject)}');
  if (body.isNotEmpty) q.add('body=${Uri.encodeComponent(body)}');
  return openUrl(context, 'mailto:$to${q.isEmpty ? '' : '?${q.join('&')}'}');
}

Future<void> copy(BuildContext context, String text, [String what = 'Copied']) async {
  await Clipboard.setData(ClipboardData(text: text));
  if (context.mounted) toast(context, what);
}

/// Contact buttons (call / WhatsApp / email) for a person.
class ContactButtons extends StatelessWidget {
  const ContactButtons({super.key, required this.phone, required this.email, this.message = ''});
  final String phone;
  final String email;
  final String message;

  @override
  Widget build(BuildContext context) {
    return Wrap(spacing: 8, runSpacing: 8, children: [
      if (phone.isNotEmpty) OutlinedButton.icon(onPressed: () => phoneCall(context, phone), icon: const Icon(Icons.call_rounded, size: 18), label: const Text('Call')),
      if (phone.isNotEmpty)
        OutlinedButton.icon(onPressed: () => whatsapp(context, phone, message), icon: const Icon(Icons.chat_rounded, size: 18), label: const Text('WhatsApp')),
      if (email.isNotEmpty)
        OutlinedButton.icon(onPressed: () => sendEmail(context, email), icon: const Icon(Icons.mail_outline_rounded, size: 18), label: const Text('Email')),
    ]);
  }
}

/// Date picker field.
class DateField extends StatelessWidget {
  const DateField({super.key, required this.label, required this.value, required this.onChanged, this.clearable = true});
  final String label;
  final DateTime? value;
  final ValueChanged<DateTime?> onChanged;
  final bool clearable;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () async {
        final now = DateTime.now();
        final d = await showDatePicker(
          context: context,
          initialDate: value ?? now,
          firstDate: DateTime(now.year - 10),
          lastDate: DateTime(now.year + 10),
        );
        if (d != null) onChanged(d);
      },
      child: InputDecorator(
        decoration: field(context, label, icon: Icons.event_rounded,
            suffix: value != null && clearable ? IconButton(icon: const Icon(Icons.close_rounded, size: 18), onPressed: () => onChanged(null)) : null),
        child: Text(value == null ? 'Not set' : date(apiDate(value!))),
      ),
    );
  }
}

/// Simple dropdown field.
class SelectField<T> extends StatelessWidget {
  const SelectField({super.key, required this.label, required this.value, required this.items, required this.onChanged, this.icon});
  final String label;
  final T? value;
  final List<MapEntry<T, String>> items;
  final ValueChanged<T?> onChanged;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final has = items.any((e) => e.key == value);
    return InputDecorator(
      decoration: field(context, label, icon: icon).copyWith(contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4)),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          isExpanded: true,
          value: has ? value : null,
          hint: const Text('Choose'),
          items: [for (final e in items) DropdownMenuItem<T>(value: e.key, child: Text(e.value, overflow: TextOverflow.ellipsis))],
          onChanged: onChanged,
        ),
      ),
    );
  }
}

/// Bottom-sheet menu of actions.
Future<void> actionSheet(BuildContext context, List<SheetAction> actions) {
  return showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    builder: (c) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        for (final a in actions)
          ListTile(
            leading: Icon(a.icon, color: a.danger ? const Color(0xFFB33A1C) : null),
            title: Text(a.label, style: TextStyle(color: a.danger ? const Color(0xFFB33A1C) : null, fontWeight: FontWeight.w600)),
            onTap: () {
              Navigator.pop(c);
              a.onTap();
            },
          ),
        const SizedBox(height: 8),
      ]),
    ),
  );
}

class SheetAction {
  SheetAction(this.icon, this.label, this.onTap, {this.danger = false});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool danger;
}

/// Standard padding for list screens.
const listPadding = EdgeInsets.fromLTRB(16, 8, 16, 100);

String apiError(Object e) => e is ApiException ? e.message : e.toString();
