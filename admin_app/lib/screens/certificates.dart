import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';

const _defaultTypes = [
  'Internship Completion Certificate',
  'Experience Letter',
  'Appointment Letter',
  'Course Certificate',
  'Recommendation Letter',
  'Other Document',
];

String verifyLink(Json c) => '${Api.base}/verify/${c['code']}';

/// Certificates & letters with a verification code.
class CertificatesScreen extends StatefulWidget {
  const CertificatesScreen({super.key});

  @override
  State<CertificatesScreen> createState() => _CertificatesScreenState();
}

class _CertificatesScreenState extends State<CertificatesScreen> {
  final _loader = GlobalKey<LoaderState<List<Json>>>();
  String _q = '';
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _new() async {
    final c = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => const CertificateForm()));
    if (c != null) {
      _loader.currentState?.reload();
      if (mounted) _show(c);
    }
  }

  void _show(Json c) {
    final write = Session.instance.can('certificates', write: true);
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheet) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Expanded(child: Text(str(c['holder_name']), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
              StatusChip(str(c['status'])),
            ]),
            const SizedBox(height: 4),
            Text(str(c['doc_type']), style: const TextStyle(color: Brand.orange, fontWeight: FontWeight.w700)),
            const SizedBox(height: 14),
            Panel(children: [
              InfoRow('Code', str(c['code']), bold: true),
              InfoRow('Program / role', str(c['title'])),
              InfoRow('Period', str(c['period']).isNotEmpty ? str(c['period']) : [date(c['start_date']), date(c['end_date'])].where((e) => e.isNotEmpty).join(' – ')),
              InfoRow('Duration', str(c['duration'])),
              InfoRow('Issued', date(c['issued_on'])),
              if (str(c['note']).isNotEmpty) InfoRow('Remarks', str(c['note'])),
            ]),
            const SizedBox(height: 14),
            Wrap(spacing: 8, runSpacing: 8, children: [
              OutlinedButton.icon(onPressed: () => copy(sheet, verifyLink(c), 'Verification link copied'), icon: const Icon(Icons.link_rounded, size: 18), label: const Text('Copy link')),
              OutlinedButton.icon(
                onPressed: () => whatsapp(sheet, '', 'Verify the ${c['doc_type']} of ${c['holder_name']} issued by Xeon Net:\n${verifyLink(c)}'),
                icon: const Icon(Icons.chat_rounded, size: 18),
                label: const Text('WhatsApp'),
              ),
              OutlinedButton.icon(onPressed: () => openUrl(sheet, verifyLink(c)), icon: const Icon(Icons.verified_outlined, size: 18), label: const Text('Open')),
              OutlinedButton.icon(onPressed: () => openUrl(sheet, '${Api.base}/staff/certificates/${c['id']}/print'), icon: const Icon(Icons.print_outlined, size: 18), label: const Text('Print')),
            ]),
            if (write) ...[
              const SizedBox(height: 10),
              Row(children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () async {
                      Navigator.pop(sheet);
                      final saved = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => CertificateForm(existing: c)));
                      if (saved != null) _loader.currentState?.reload();
                    },
                    icon: const Icon(Icons.edit_outlined, size: 18),
                    label: const Text('Edit'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(foregroundColor: c['status'] == 'valid' ? const Color(0xFFE5603F) : null),
                    onPressed: () async {
                      final revoking = c['status'] == 'valid';
                      if (revoking && !await confirm(sheet, 'Revoke ${c['code']}?', 'Anyone who checks this code will see it is no longer valid.', yes: 'Revoke', danger: true)) return;
                      if (await run(sheet, () => Api.post('staff/certificates/${c['id']}/toggle'), success: revoking ? 'Revoked' : 'Valid again')) {
                        if (sheet.mounted) Navigator.pop(sheet);
                        _loader.currentState?.reload();
                      }
                    },
                    icon: Icon(c['status'] == 'valid' ? Icons.block_rounded : Icons.restore_rounded, size: 18),
                    label: Text(c['status'] == 'valid' ? 'Revoke' : 'Make valid'),
                  ),
                ),
              ]),
            ],
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Certificates')),
      floatingActionButton: Session.instance.can('certificates', write: true)
          ? FloatingActionButton.extended(onPressed: _new, backgroundColor: Brand.orange, foregroundColor: Brand.ink, icon: const Icon(Icons.add_rounded), label: const Text('Issue'))
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
          child: SearchBox(
            hint: 'Search name or code',
            onChanged: (v) {
              _debounce?.cancel();
              _debounce = Timer(const Duration(milliseconds: 400), () {
                _q = v.trim();
                _loader.currentState?.reload();
              });
            },
          ),
        ),
        Expanded(
          child: Loader<List<Json>>(
            key: _loader,
            load: () async => listOf(await Api.get('staff/certificates', {'q': _q})),
            builder: (context, list, reload) {
              if (list.isEmpty) {
                return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [
                  EmptyBox(icon: Icons.workspace_premium_outlined, title: 'No certificates yet', text: 'Issue internship certificates and letters with a code anyone can verify.'),
                ]);
              }
              return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
                Panel(children: [
                  for (final c in list)
                    ListTile(
                      leading: const Icon(Icons.workspace_premium_rounded, color: Brand.orange),
                      title: Text(str(c['holder_name']), style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text('${c['code']} · ${c['doc_type']}', maxLines: 1, overflow: TextOverflow.ellipsis),
                      trailing: StatusChip(str(c['status'])),
                      onTap: () => _show(c),
                    ),
                ]),
              ]);
            },
          ),
        ),
      ]),
    );
  }
}

class CertificateForm extends StatefulWidget {
  const CertificateForm({super.key, this.existing});
  final Json? existing;

  @override
  State<CertificateForm> createState() => _CertificateFormState();
}

class _CertificateFormState extends State<CertificateForm> {
  late final Json _e = widget.existing ?? {};
  late final _holder = TextEditingController(text: str(_e['holder_name']));
  late final _title = TextEditingController(text: str(_e['title']));
  late final _period = TextEditingController(text: str(_e['period']));
  late final _duration = TextEditingController(text: str(_e['duration']));
  late final _note = TextEditingController(text: str(_e['note']));
  late String _type = str(_e['doc_type']).isEmpty ? _defaultTypes.first : str(_e['doc_type']);
  late DateTime? _start = parseDate(_e['start_date']);
  late DateTime? _end = parseDate(_e['end_date']);
  late DateTime? _issued = parseDate(_e['issued_on']) ?? DateTime.now();
  List<String> _types = _defaultTypes;
  String _nextCode = '';
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Api.get('staff/certificates/types').then((v) {
      if (v is! List || v.isEmpty) return;
      final types = <String>[for (final e in v) e.toString()];
      if (mounted) setState(() => _types = types);
    }).catchError((_) {});
    if (_e.isEmpty) _loadNext();
  }

  void _loadNext() {
    Api.get('staff/certificates/blank', {'doc_type': _type}).then((v) {
      if (mounted) setState(() => _nextCode = str(obj(v)['next_code']));
    }).catchError((_) {});
  }

  Future<void> _save() async {
    if (_holder.text.trim().isEmpty) {
      setState(() => _error = 'Enter the name of the person.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final body = {
      'holder_name': _holder.text.trim(),
      'doc_type': _type,
      'title': _title.text.trim(),
      'period': _period.text.trim(),
      'duration': _duration.text.trim(),
      'start_date': _start == null ? null : apiDate(_start!),
      'end_date': _end == null ? null : apiDate(_end!),
      'issued_on': apiDate(_issued ?? DateTime.now()),
      'note': _note.text.trim(),
    };
    try {
      final c = obj(_e.isEmpty ? await Api.post('staff/certificates', body) : await Api.patch('staff/certificates/${_e['id']}', body));
      if (!mounted) return;
      toast(context, _e.isEmpty ? 'Issued ${c['code']}' : 'Saved');
      Navigator.pop(context, c);
    } catch (e) {
      setState(() {
        _busy = false;
        _error = apiError(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_e.isEmpty ? 'Issue certificate' : 'Edit ${_e['code']}'),
        actions: [TextButton(onPressed: _busy ? null : _save, child: const Text('Save', style: TextStyle(fontWeight: FontWeight.w800)))],
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 40), children: [
        if (_nextCode.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(bottom: 14),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: Brand.orange.withAlpha(28), borderRadius: BorderRadius.circular(14)),
            child: Row(children: [
              const Icon(Icons.qr_code_2_rounded, color: Brand.orange),
              const SizedBox(width: 10),
              Expanded(child: Text('Code will be $_nextCode', style: const TextStyle(fontWeight: FontWeight.w700))),
            ]),
          ),
        TextField(controller: _holder, textCapitalization: TextCapitalization.words, decoration: field(context, 'Full name *', icon: Icons.person_outline_rounded)),
        const SizedBox(height: 12),
        SelectField<String>(
          label: 'Document type',
          icon: Icons.description_outlined,
          value: _type,
          items: [for (final t in {..._types, _type}) MapEntry(t, t)],
          onChanged: (v) {
            setState(() => _type = v ?? _type);
            if (_e.isEmpty) _loadNext();
          },
        ),
        const SizedBox(height: 12),
        TextField(controller: _title, decoration: field(context, 'Program / role', hint: 'e.g. Web Development Internship', icon: Icons.work_outline_rounded)),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(child: DateField(label: 'Start', value: _start, onChanged: (d) => setState(() => _start = d))),
          const SizedBox(width: 10),
          Expanded(child: DateField(label: 'End', value: _end, onChanged: (d) => setState(() => _end = d))),
        ]),
        const SizedBox(height: 12),
        TextField(controller: _duration, decoration: field(context, 'Duration (optional)', hint: 'Worked out from the dates if empty', icon: Icons.timelapse_rounded)),
        const SizedBox(height: 12),
        TextField(controller: _period, decoration: field(context, 'Period text (optional)', hint: 'e.g. Summer 2026', icon: Icons.date_range_rounded)),
        const SizedBox(height: 12),
        DateField(label: 'Issued on', value: _issued, clearable: false, onChanged: (d) => setState(() => _issued = d)),
        const SizedBox(height: 12),
        TextField(controller: _note, maxLength: 300, minLines: 1, maxLines: 3, decoration: field(context, 'Remarks (public)', icon: Icons.notes_rounded)),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(_error!, style: const TextStyle(color: Color(0xFFE5603F), fontWeight: FontWeight.w700))),
        const SizedBox(height: 12),
        SizedBox(
          height: 52,
          child: FilledButton(
            onPressed: _busy ? null : _save,
            style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
            child: Text(_busy ? 'Saving…' : (_e.isEmpty ? 'Issue certificate' : 'Save'), style: const TextStyle(fontWeight: FontWeight.w800)),
          ),
        ),
      ]),
    );
  }
}
