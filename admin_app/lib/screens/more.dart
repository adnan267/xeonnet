import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';
import 'certificates.dart';
import 'documents.dart';
import 'inbox.dart';
import 'learning.dart';
import 'remote.dart';

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final s = Session.instance;
    void push(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    Widget tile(IconData icon, String title, String sub, Widget page) => ListTile(
          leading: Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(color: Brand.orange.withAlpha(30), borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, color: Brand.orange, size: 22),
          ),
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text(sub),
          trailing: const Icon(Icons.chevron_right_rounded),
          onTap: () => push(page),
        );
    final work = <Widget>[
      if (s.can('inbox')) tile(Icons.inbox_outlined, 'Inbox', 'Messages from the website', const InboxScreen()),
      if (s.can('inbox')) tile(Icons.star_outline_rounded, 'Reviews', 'Approve reviews for the website', const ReviewsScreen()),
      if (s.can('documents')) tile(Icons.description_outlined, 'Proposals', 'Quotes sent to clients', const DocumentsScreen(type: 'proposal', standalone: true)),
      if (s.can('certificates')) tile(Icons.workspace_premium_outlined, 'Certificates', 'Issue and verify letters', const CertificatesScreen()),
    ];
    final people = <Widget>[
      if (s.can('fees')) tile(Icons.school_outlined, 'Certificate fees', 'Approve to issue certificates', const FeePaymentsScreen()),
      if (s.can('remote')) tile(Icons.fact_check_outlined, 'Remote work', 'Review submitted tasks', const SubmissionsScreen()),
      if (s.can('payouts')) tile(Icons.account_balance_wallet_outlined, 'Withdrawals', 'Pay remote workers', const WithdrawalsScreen()),
      if (s.can('team')) tile(Icons.groups_outlined, 'Team', 'Staff accounts and roles', const TeamScreen()),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: ListView(padding: listPadding, children: [
        InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: () => push(const ProfileScreen()),
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: cardDecoration(context),
            child: Row(children: [
              Avatar(s.name, size: 52),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                  Text('${titleCase(s.role)} · ${str(s.user['email'])}', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
                ]),
              ),
              const Icon(Icons.chevron_right_rounded),
            ]),
          ),
        ),
        if (work.isNotEmpty) ...[const SectionTitle('Office'), Panel(children: work)],
        if (people.isNotEmpty) ...[const SectionTitle('Learning & remote'), Panel(children: people)],
        const SectionTitle('Website'),
        Panel(children: [
          ListTile(leading: const Icon(Icons.public_rounded), title: const Text('Open website'), subtitle: Text(Api.base), onTap: () => openUrl(context, Api.base)),
          ListTile(leading: const Icon(Icons.dashboard_customize_outlined), title: const Text('Full staff panel'), subtitle: const Text('Settings, notifications and more'), onTap: () => openUrl(context, '${Api.base}/staff')),
        ]),
        const SizedBox(height: 24),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFE5603F), minimumSize: const Size.fromHeight(50)),
          onPressed: () async {
            if (await confirm(context, 'Sign out?', 'You will need your password to sign in again.', yes: 'Sign out')) {
              await Session.instance.logout();
            }
          },
          icon: const Icon(Icons.logout_rounded),
          label: const Text('Sign out'),
        ),
        const SizedBox(height: 16),
        Center(child: Text('Xeon Net Admin · v1.0', style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 12))),
      ]),
    );
  }
}

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _u = Session.instance.user;
  late final _first = TextEditingController(text: str(_u['first_name']));
  late final _last = TextEditingController(text: str(_u['last_name']));
  late final _phone = TextEditingController(text: str(_u['phone']));
  bool _busy = false;

  Future<void> _save() async {
    setState(() => _busy = true);
    final ok = await run(context, () async {
      await Api.patch('auth/me', {'first_name': _first.text.trim(), 'last_name': _last.text.trim(), 'phone': _phone.text.trim()});
      await Session.instance.refreshUser();
    }, success: 'Profile saved');
    if (mounted) setState(() => _busy = false);
    if (ok && mounted) Navigator.pop(context);
  }

  Future<void> _password() async {
    final current = TextEditingController();
    final next = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Change password'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: current, obscureText: true, decoration: field(c, 'Current password')),
          const SizedBox(height: 12),
          TextField(controller: next, obscureText: true, decoration: field(c, 'New password (8+ characters)')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Change')),
        ],
      ),
    );
    if (ok != true) return;
    await run(context, () => Api.post('auth/password/change', {'current': current.text, 'new': next.text}), success: 'Password changed');
  }

  @override
  Widget build(BuildContext context) {
    final s = Session.instance;
    return Scaffold(
      appBar: AppBar(title: const Text('My profile')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 40), children: [
        Center(child: Avatar(s.name, size: 84)),
        const SizedBox(height: 12),
        Center(child: Text(str(_u['email']), style: const TextStyle(fontWeight: FontWeight.w700))),
        Center(child: Padding(padding: const EdgeInsets.only(top: 6), child: StatusChip('planning', label: '${titleCase(s.role)}${str(_u['job_title']).isNotEmpty ? ' · ${_u['job_title']}' : ''}'))),
        const SizedBox(height: 24),
        TextField(controller: _first, textCapitalization: TextCapitalization.words, decoration: field(context, 'First name', icon: Icons.person_outline_rounded)),
        const SizedBox(height: 12),
        TextField(controller: _last, textCapitalization: TextCapitalization.words, decoration: field(context, 'Last name', icon: Icons.person_outline_rounded)),
        const SizedBox(height: 12),
        TextField(controller: _phone, keyboardType: TextInputType.phone, decoration: field(context, 'Phone', icon: Icons.phone_outlined)),
        const SizedBox(height: 20),
        SizedBox(
          height: 52,
          child: FilledButton(
            onPressed: _busy ? null : _save,
            style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
            child: const Text('Save profile', style: TextStyle(fontWeight: FontWeight.w800)),
          ),
        ),
        const SizedBox(height: 12),
        OutlinedButton.icon(onPressed: _password, icon: const Icon(Icons.password_rounded), label: const Text('Change password')),
      ]),
    );
  }
}

class TeamScreen extends StatelessWidget {
  const TeamScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Team')),
      body: Loader<List<Json>>(
        load: () async => listOf(await Api.get('staff/team')),
        builder: (context, list, reload) => ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
          Panel(children: [
            for (final u in list)
              ListTile(
                leading: Avatar(str(u['name']).isEmpty ? str(u['email']) : str(u['name'])),
                title: Text(str(u['name']).isEmpty ? str(u['email']) : str(u['name']), style: TextStyle(fontWeight: FontWeight.w700, color: boolOf(u['is_active']) ? null : Theme.of(context).colorScheme.onSurfaceVariant)),
                subtitle: Text([titleCase(str(u['role'])), str(u['job_title']), if (!boolOf(u['is_active'])) 'Inactive'].where((e) => e.isNotEmpty).join(' · ')),
                trailing: str(u['phone']).isEmpty ? null : IconButton(icon: const Icon(Icons.chat_rounded), onPressed: () => whatsapp(context, str(u['phone']))),
              ),
          ]),
        ]),
      ),
    );
  }
}
