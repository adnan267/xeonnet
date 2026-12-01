import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';
import 'documents.dart';
import 'home.dart';
import 'inbox.dart';
import 'learning.dart';
import 'more.dart';
import 'projects.dart';
import 'remote.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  final _loader = GlobalKey<LoaderState<Json>>();

  Future<Json> _load() async => obj(await Api.get('staff/dashboard'));

  String get _greeting {
    final h = DateTime.now().hour;
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  void _push(Widget page) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => page)).then((_) => _loader.currentState?.reload());

  @override
  Widget build(BuildContext context) {
    final s = Session.instance;
    final first = str(s.user['first_name']).isNotEmpty ? str(s.user['first_name']) : s.name.split('@').first;
    return Scaffold(
      body: SafeArea(
        child: Loader<Json>(
          key: _loader,
          load: _load,
          builder: (context, d, reload) {
            final billing = obj(d['billing']);
            final inbox = obj(d['inbox']);
            final projects = obj(d['projects']);
            final remote = obj(d['remote']);
            final learning = obj(d['learning']);
            final recent = listOf(d['recent_documents']);
            final tasks = listOf(d['my_tasks']);
            return ListView(
              padding: listPadding,
              children: [
                const SizedBox(height: 8),
                Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(_greeting, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontWeight: FontWeight.w600)),
                      Text(first, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, letterSpacing: -0.6)),
                    ]),
                  ),
                  InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => _push(const ProfileScreen()),
                    child: Avatar(s.name, size: 46),
                  ),
                ]),
                if (billing.isNotEmpty) ...[
                  const SizedBox(height: 20),
                  _BalanceCard(billing: billing, onTap: () => HomeShell.goTo(context, 'Billing')),
                  const SizedBox(height: 12),
                  StatGrid(children: [
                    StatTile(label: 'Received', value: compact(billing['received']), icon: Icons.south_west_rounded, tone: Tone.good),
                    StatTile(label: 'Overdue invoices', value: '${intOf(billing['overdue'])}', icon: Icons.warning_amber_rounded, tone: intOf(billing['overdue']) > 0 ? Tone.bad : Tone.neutral,
                        onTap: () => _push(const DocumentsScreen(type: 'invoice', status: 'overdue', standalone: true))),
                    StatTile(label: 'Open proposals', value: '${intOf(billing['proposals_open'])}', icon: Icons.description_outlined, tone: Tone.info,
                        onTap: () => _push(const DocumentsScreen(type: 'proposal', status: 'sent', standalone: true))),
                    StatTile(label: 'Proposals won', value: '${intOf(billing['proposals_won'])}', icon: Icons.emoji_events_outlined, tone: Tone.good),
                  ]),
                ],
                const SizedBox(height: 12),
                StatGrid(children: [
                  if (inbox.isNotEmpty)
                    StatTile(label: 'Unread messages', value: '${intOf(inbox['unread'])}', icon: Icons.mark_email_unread_outlined, tone: intOf(inbox['unread']) > 0 ? Tone.brand : Tone.neutral,
                        onTap: () => _push(const InboxScreen())),
                  if (inbox.isNotEmpty)
                    StatTile(label: 'Reviews to approve', value: '${intOf(inbox['pending_reviews'])}', icon: Icons.star_outline_rounded, tone: Tone.warn,
                        onTap: () => _push(const ReviewsScreen())),
                  if (projects.isNotEmpty)
                    StatTile(label: 'Active projects', value: '${intOf(projects['active'])}', icon: Icons.rocket_launch_outlined, tone: Tone.info,
                        onTap: () => HomeShell.goTo(context, 'Work')),
                  if (d['certificates'] != null)
                    StatTile(label: 'Valid certificates', value: '${intOf(d['certificates'])}', icon: Icons.workspace_premium_outlined, tone: Tone.good),
                  if (remote.isNotEmpty)
                    StatTile(label: 'Work to review', value: '${intOf(remote['to_review'])}', icon: Icons.fact_check_outlined, tone: intOf(remote['to_review']) > 0 ? Tone.warn : Tone.neutral,
                        onTap: () => _push(const SubmissionsScreen())),
                  if (remote.isNotEmpty)
                    StatTile(label: 'Withdrawals', value: '${intOf(remote['withdrawals'])}', icon: Icons.account_balance_wallet_outlined, tone: intOf(remote['withdrawals']) > 0 ? Tone.warn : Tone.neutral,
                        onTap: () => _push(const WithdrawalsScreen())),
                  if (learning.isNotEmpty)
                    StatTile(label: 'Fees to check', value: '${intOf(learning['fees_to_check'])}', icon: Icons.school_outlined, tone: intOf(learning['fees_to_check']) > 0 ? Tone.warn : Tone.neutral,
                        onTap: () => _push(const FeePaymentsScreen())),
                  if (learning.isNotEmpty)
                    StatTile(label: 'Students studying', value: '${intOf(learning['studying'])}', icon: Icons.menu_book_outlined, tone: Tone.info),
                ]),
                SectionTitle('My tasks', action: tasks.isEmpty ? null : 'All', onAction: () => _push(const MyTasksScreen())),
                if (tasks.isEmpty)
                  Panel(children: [
                    Padding(
                      padding: const EdgeInsets.all(18),
                      child: Row(children: [
                        const Icon(Icons.check_circle_outline_rounded, color: Brand.orange),
                        const SizedBox(width: 12),
                        Expanded(child: Text('No open tasks. Nice work!', style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant))),
                      ]),
                    ),
                  ])
                else
                  Panel(children: [for (final t in tasks) TaskTile(task: t, onChanged: reload)]),
                if (recent.isNotEmpty) ...[
                  const SectionTitle('Recent invoices & proposals'),
                  Panel(children: [for (final doc in recent) DocumentTile(doc: doc, onReturn: reload)]),
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class _BalanceCard extends StatelessWidget {
  const _BalanceCard({required this.billing, required this.onTap});
  final Json billing;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final invoiced = numOf(billing['invoiced']);
    final received = numOf(billing['received']);
    final pct = invoiced <= 0 ? 0.0 : (received / invoiced).clamp(0, 1).toDouble();
    return InkWell(
      borderRadius: BorderRadius.circular(22),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(gradient: Brand.gradient, borderRadius: BorderRadius.circular(22)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Outstanding balance', style: TextStyle(color: Brand.ink, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(number(billing['outstanding']), style: const TextStyle(color: Brand.ink, fontSize: 34, fontWeight: FontWeight.w800, letterSpacing: -1)),
          ),
          const SizedBox(height: 14),
          ClipRRect(
            borderRadius: BorderRadius.circular(99),
            child: LinearProgressIndicator(value: pct, minHeight: 8, color: Brand.ink, backgroundColor: Brand.ink.withAlpha(40)),
          ),
          const SizedBox(height: 8),
          Text('${number(billing['received'])} received of ${number(billing['invoiced'])} invoiced', style: TextStyle(color: Brand.ink.withAlpha(200), fontSize: 13, fontWeight: FontWeight.w600)),
        ]),
      ),
    );
  }
}
