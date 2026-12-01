import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';
import 'documents.dart';
import 'projects.dart';

class ClientsScreen extends StatefulWidget {
  const ClientsScreen({super.key});

  @override
  State<ClientsScreen> createState() => _ClientsScreenState();
}

class _ClientsScreenState extends State<ClientsScreen> {
  final _loader = GlobalKey<LoaderState<List<Json>>>();
  String _q = '';
  Timer? _debounce;

  Future<List<Json>> _load() async => listOf(await Api.get('staff/clients', {'q': _q}));

  void _search(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      _q = v.trim();
      _loader.currentState?.reload();
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _new() async {
    final c = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => const ClientForm()));
    if (c != null) _loader.currentState?.reload();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Clients')),
      floatingActionButton: Session.instance.can('clients', write: true)
          ? FloatingActionButton.extended(
              onPressed: _new,
              backgroundColor: Brand.orange,
              foregroundColor: Brand.ink,
              icon: const Icon(Icons.person_add_alt_1_rounded),
              label: const Text('New client'),
            )
          : null,
      body: Column(children: [
        Padding(padding: const EdgeInsets.fromLTRB(16, 4, 16, 8), child: SearchBox(hint: 'Search name, company, phone, email', onChanged: _search)),
        Expanded(
          child: Loader<List<Json>>(
            key: _loader,
            load: _load,
            builder: (context, list, reload) {
              if (list.isEmpty) {
                return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [
                  EmptyBox(icon: Icons.people_outline_rounded, title: 'No clients found', text: 'Add your first client with the button below.'),
                ]);
              }
              return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
                Panel(children: [
                  for (final c in list)
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                      leading: Avatar(str(c['name'])),
                      title: Text(str(c['name']), style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text([str(c['company']), str(c['phone'])].where((e) => e.isNotEmpty).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis),
                      trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
                        Text('${intOf(c['doc_count'])} docs', style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 12)),
                        if (boolOf(c['has_portal'])) const Padding(padding: EdgeInsets.only(top: 4), child: StatusChip('valid', label: 'Portal')),
                      ]),
                      onTap: () async {
                        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ClientDetail(id: intOf(c['id']))));
                        reload();
                      },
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

class ClientDetail extends StatefulWidget {
  const ClientDetail({super.key, required this.id});
  final int id;

  @override
  State<ClientDetail> createState() => _ClientDetailState();
}

class _ClientDetailState extends State<ClientDetail> {
  final _loader = GlobalKey<LoaderState<List<dynamic>>>();
  Json _c = {};

  Future<List<dynamic>> _load() async {
    final s = Session.instance;
    final results = await Future.wait([
      Api.get('staff/clients/${widget.id}'),
      s.can('documents') ? Api.get('staff/documents', {'client': '${widget.id}'}) : Future.value(<dynamic>[]),
      s.can('projects') ? Api.get('staff/projects', {'client': '${widget.id}'}) : Future.value(<dynamic>[]),
    ]);
    if (mounted) setState(() => _c = obj(results[0]));
    return results;
  }

  void _reload() => _loader.currentState?.reload();

  Future<void> _edit() async {
    final saved = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => ClientForm(existing: _c)));
    if (saved != null) _reload();
  }

  Future<void> _invite() async {
    if (str(_c['email']).isEmpty) {
      toast(context, 'Add the client\'s email first.', error: true);
      return;
    }
    final again = boolOf(_c['has_portal']);
    if (!await confirm(context, again ? 'Send new portal link?' : 'Invite to client portal?',
        'We will email ${_c['email']} a link to set a password and see their invoices, proposals and projects.', yes: 'Send invite')) {
      return;
    }
    if (await run(context, () => Api.post('staff/clients/${widget.id}/invite'), success: 'Invitation sent')) _reload();
  }

  Future<void> _revoke() async {
    if (!await confirm(context, 'Remove portal access?', 'The client will no longer be able to log in.', yes: 'Remove', danger: true)) return;
    if (await run(context, () => Api.post('staff/clients/${widget.id}/revoke_portal'), success: 'Portal access removed')) _reload();
  }

  Future<void> _delete() async {
    if (!await confirm(context, 'Delete ${_c['name']}?', 'Their invoices and proposals may stop the delete. This cannot be undone.', yes: 'Delete', danger: true)) return;
    if (await run(context, () => Api.delete('staff/clients/${widget.id}'), success: 'Client deleted') && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final s = Session.instance;
    final write = s.can('clients', write: true);
    return Scaffold(
      appBar: AppBar(
        title: Text(str(_c['name']).isEmpty ? 'Client' : str(_c['name'])),
        actions: [
          if (write && _c.isNotEmpty)
            IconButton(
              icon: const Icon(Icons.more_vert_rounded),
              onPressed: () => actionSheet(context, [
                SheetAction(Icons.edit_outlined, 'Edit', _edit),
                SheetAction(Icons.key_rounded, boolOf(_c['has_portal']) ? 'Send new portal link' : 'Invite to client portal', _invite),
                if (boolOf(_c['has_portal'])) SheetAction(Icons.no_accounts_outlined, 'Remove portal access', _revoke),
                SheetAction(Icons.delete_outline_rounded, 'Delete client', _delete, danger: true),
              ]),
            ),
        ],
      ),
      floatingActionButton: s.can('documents', write: true) && _c.isNotEmpty
          ? FloatingActionButton.extended(
              backgroundColor: Brand.orange,
              foregroundColor: Brand.ink,
              onPressed: () async {
                final d = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => DocumentEditor(type: 'invoice', clientId: widget.id)));
                if (d != null) _reload();
              },
              icon: const Icon(Icons.add_rounded),
              label: const Text('Invoice'),
            )
          : null,
      body: Loader<List<dynamic>>(
        key: _loader,
        load: _load,
        builder: (context, r, reload) {
          final c = obj(r[0]);
          final docs = listOf(r[1]);
          final projects = listOf(r[2]);
          num due = 0;
          for (final d in docs) {
            if (d['doc_type'] == 'invoice') due += numOf(obj(d['totals'])['balance']);
          }
          return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: cardDecoration(context),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Avatar(str(c['name']), size: 56),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(str(c['name']), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                      if (str(c['company']).isNotEmpty) Text(str(c['company']), style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
                    ]),
                  ),
                  if (boolOf(c['has_portal'])) const StatusChip('valid', label: 'Portal'),
                ]),
                const SizedBox(height: 14),
                ContactButtons(phone: str(c['phone']), email: str(c['email'])),
              ]),
            ),
            const SizedBox(height: 12),
            StatGrid(children: [
              StatTile(label: 'Documents', value: '${docs.length}', icon: Icons.receipt_long_outlined, tone: Tone.info),
              StatTile(label: 'Balance due', value: compact(due), icon: Icons.account_balance_wallet_outlined, tone: due > 0 ? Tone.warn : Tone.good),
            ]),
            const SectionTitle('Contact'),
            Panel(children: [
              InfoRow('Phone', str(c['phone'])),
              InfoRow('Email', str(c['email'])),
              InfoRow('Country', str(c['country'])),
              InfoRow('Address', str(c['address'])),
              InfoRow('Notify by', [if (boolOf(c['notify_email'])) 'Email', if (boolOf(c['notify_sms'])) 'SMS'].join(' & ')),
              InfoRow('Client since', date(c['created_at'])),
            ]),
            if (str(c['notes']).isNotEmpty) ...[
              const SectionTitle('Notes'),
              Panel(padding: const EdgeInsets.all(16), children: [Text(str(c['notes']))]),
            ],
            if (docs.isNotEmpty) ...[
              const SectionTitle('Invoices & proposals'),
              Panel(children: [for (final d in docs) DocumentTile(doc: d, onReturn: reload)]),
            ],
            if (projects.isNotEmpty) ...[
              const SectionTitle('Projects'),
              Panel(children: [for (final p in projects) ProjectTile(project: p, onReturn: reload)]),
            ],
          ]);
        },
      ),
    );
  }
}

class ClientForm extends StatefulWidget {
  const ClientForm({super.key, this.existing});
  final Json? existing;

  @override
  State<ClientForm> createState() => _ClientFormState();
}

class _ClientFormState extends State<ClientForm> {
  late final Json _e = widget.existing ?? {};
  late final _name = TextEditingController(text: str(_e['name']));
  late final _company = TextEditingController(text: str(_e['company']));
  late final _phone = TextEditingController(text: str(_e['phone']));
  late final _email = TextEditingController(text: str(_e['email']));
  late final _country = TextEditingController(text: str(_e['country']).isEmpty ? 'PK' : str(_e['country']));
  late final _address = TextEditingController(text: str(_e['address']));
  late final _notes = TextEditingController(text: str(_e['notes']));
  late bool _notifyEmail = _e.isEmpty ? true : boolOf(_e['notify_email']);
  late bool _notifySms = _e.isEmpty ? true : boolOf(_e['notify_sms']);
  bool _busy = false;
  Map<String, String> _errors = {};

  Future<void> _save() async {
    if (_name.text.trim().isEmpty) {
      setState(() => _errors = {'name': 'Enter the client name.'});
      return;
    }
    setState(() {
      _busy = true;
      _errors = {};
    });
    final body = {
      'name': _name.text.trim(),
      'company': _company.text.trim(),
      'phone': _phone.text.trim(),
      'email': _email.text.trim(),
      'country': _country.text.trim().toUpperCase(),
      'address': _address.text.trim(),
      'notes': _notes.text.trim(),
      'notify_email': _notifyEmail,
      'notify_sms': _notifySms,
    };
    try {
      final saved = obj(_e.isEmpty ? await Api.post('staff/clients', body) : await Api.patch('staff/clients/${_e['id']}', body));
      if (!mounted) return;
      toast(context, 'Client saved');
      Navigator.pop(context, saved);
    } on ApiException catch (e) {
      setState(() {
        _busy = false;
        _errors = e.fields.isEmpty ? {'detail': e.message} : e.fields;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_e.isEmpty ? 'New client' : 'Edit client'),
        actions: [TextButton(onPressed: _busy ? null : _save, child: const Text('Save', style: TextStyle(fontWeight: FontWeight.w800)))],
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 40), children: [
        TextField(controller: _name, textCapitalization: TextCapitalization.words, decoration: field(context, 'Name *', icon: Icons.person_outline_rounded, error: _errors['name'])),
        const SizedBox(height: 12),
        TextField(controller: _company, textCapitalization: TextCapitalization.words, decoration: field(context, 'Company', icon: Icons.business_rounded, error: _errors['company'])),
        const SizedBox(height: 12),
        TextField(controller: _phone, keyboardType: TextInputType.phone, decoration: field(context, 'Phone / WhatsApp', hint: '+92 300 0000000', icon: Icons.phone_outlined, error: _errors['phone'])),
        const SizedBox(height: 12),
        TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: field(context, 'Email', icon: Icons.mail_outline_rounded, error: _errors['email'])),
        const SizedBox(height: 12),
        TextField(controller: _country, textCapitalization: TextCapitalization.characters, maxLength: 2, decoration: field(context, 'Country code', hint: 'PK, GB, AE, OM, SA', icon: Icons.flag_outlined, error: _errors['country'])),
        const SizedBox(height: 4),
        TextField(controller: _address, minLines: 1, maxLines: 3, decoration: field(context, 'Address', icon: Icons.place_outlined, error: _errors['address'])),
        const SizedBox(height: 12),
        TextField(controller: _notes, minLines: 2, maxLines: 6, decoration: field(context, 'Private notes', icon: Icons.sticky_note_2_outlined)),
        const SizedBox(height: 8),
        SwitchListTile(contentPadding: EdgeInsets.zero, value: _notifyEmail, onChanged: (v) => setState(() => _notifyEmail = v), title: const Text('Send emails to this client')),
        SwitchListTile(contentPadding: EdgeInsets.zero, value: _notifySms, onChanged: (v) => setState(() => _notifySms = v), title: const Text('Send SMS to this client')),
        if (_errors['detail'] != null) Text(_errors['detail']!, style: const TextStyle(color: Color(0xFFE5603F), fontWeight: FontWeight.w700)),
        const SizedBox(height: 16),
        SizedBox(
          height: 52,
          child: FilledButton(
            onPressed: _busy ? null : _save,
            style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
            child: Text(_busy ? 'Saving…' : 'Save client', style: const TextStyle(fontWeight: FontWeight.w800)),
          ),
        ),
      ]),
    );
  }
}
