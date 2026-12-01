import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';

/// Remote workers' submitted work, waiting for review.
class SubmissionsScreen extends StatefulWidget {
  const SubmissionsScreen({super.key});

  @override
  State<SubmissionsScreen> createState() => _SubmissionsScreenState();
}

class _SubmissionsScreenState extends State<SubmissionsScreen> {
  final _loader = GlobalKey<LoaderState<List<Json>>>();
  String _status = 'pending';

  Future<void> _approve(Json s) async {
    final coins = TextEditingController(text: '${intOf(s['task_coins'])}');
    final note = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Approve work'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: coins, keyboardType: TextInputType.number, decoration: field(c, 'Coins to give', icon: Icons.toll_rounded)),
          const SizedBox(height: 12),
          TextField(controller: note, minLines: 1, maxLines: 3, decoration: field(c, 'Note (optional)')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Approve')),
        ],
      ),
    );
    if (ok != true) return;
    final body = <String, dynamic>{'note': note.text.trim()};
    final n = int.tryParse(coins.text.trim());
    if (n != null) body['coins'] = n;
    if (await run(context, () => Api.post('staff/remote/submissions/${s['id']}/approve', body), success: 'Approved')) _loader.currentState?.reload();
  }

  Future<void> _reject(Json s) async {
    final note = await askText(context, 'Ask for changes', label: 'What needs to change? (worker sees it)', yes: 'Send back', mustFill: true);
    if (note == null) return;
    if (await run(context, () => Api.post('staff/remote/submissions/${s['id']}/reject', {'note': note}), success: 'Sent back to the worker')) _loader.currentState?.reload();
  }

  @override
  Widget build(BuildContext context) {
    final write = Session.instance.can('remote', write: true);
    return Scaffold(
      appBar: AppBar(title: const Text('Remote work')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
          child: FilterChips(
            options: const [MapEntry('pending', 'To review'), MapEntry('approved', 'Approved'), MapEntry('rejected', 'Sent back'), MapEntry('all', 'All')],
            value: _status,
            onChanged: (v) {
              setState(() => _status = v);
              _loader.currentState?.reload();
            },
          ),
        ),
        Expanded(
          child: Loader<List<Json>>(
            key: _loader,
            load: () async => listOf(await Api.get('staff/remote/submissions', {'status': _status})),
            builder: (context, list, reload) {
              if (list.isEmpty) return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [EmptyBox(icon: Icons.fact_check_outlined, title: 'Nothing to review')]);
              return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
                for (final s in list)
                  Container(
                    margin: const EdgeInsets.only(bottom: 12),
                    padding: const EdgeInsets.all(16),
                    decoration: cardDecoration(context),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text(str(s['task_title']), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                        StatusChip(str(s['status'])),
                      ]),
                      const SizedBox(height: 2),
                      Text('${s['worker_name']} · ${intOf(s['task_coins'])} coins · ${ago(s['created_at'])}', style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 13)),
                      if (str(s['text']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(str(s['text']), maxLines: 6, overflow: TextOverflow.ellipsis)),
                      if (str(s['review_note']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text('Review: ${s['review_note']}', style: const TextStyle(fontStyle: FontStyle.italic))),
                      const SizedBox(height: 10),
                      Wrap(spacing: 8, runSpacing: 8, children: [
                        if (str(s['link']).isNotEmpty) OutlinedButton.icon(onPressed: () => openUrl(context, str(s['link'])), icon: const Icon(Icons.open_in_new_rounded, size: 18), label: const Text('Open work')),
                        if (write && s['status'] == 'pending') ...[
                          FilledButton(style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink), onPressed: () => _approve(s), child: const Text('Approve')),
                          OutlinedButton(onPressed: () => _reject(s), child: const Text('Send back')),
                        ],
                      ]),
                    ]),
                  ),
              ]);
            },
          ),
        ),
      ]),
    );
  }
}

/// Coin withdrawal requests from remote workers.
class WithdrawalsScreen extends StatefulWidget {
  const WithdrawalsScreen({super.key});

  @override
  State<WithdrawalsScreen> createState() => _WithdrawalsScreenState();
}

class _WithdrawalsScreenState extends State<WithdrawalsScreen> {
  final _loader = GlobalKey<LoaderState<List<Json>>>();
  String _status = 'pending';

  Future<void> _paid(Json w) async {
    final ref = await askText(context, 'Mark as paid', label: 'Transaction ID / reference', yes: 'Mark paid', mustFill: true);
    if (ref == null) return;
    if (await run(context, () => Api.post('staff/remote/withdrawals/${w['id']}/paid', {'reference': ref}), success: 'Marked as paid')) _loader.currentState?.reload();
  }

  Future<void> _reject(Json w) async {
    final note = await askText(context, 'Reject withdrawal', label: 'Reason (worker sees it)', yes: 'Reject', mustFill: true);
    if (note == null) return;
    if (await run(context, () => Api.post('staff/remote/withdrawals/${w['id']}/reject', {'note': note}), success: 'Rejected, coins returned')) _loader.currentState?.reload();
  }

  @override
  Widget build(BuildContext context) {
    final write = Session.instance.can('payouts', write: true);
    return Scaffold(
      appBar: AppBar(title: const Text('Withdrawals')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
          child: FilterChips(
            options: const [MapEntry('pending', 'To pay'), MapEntry('paid', 'Paid'), MapEntry('rejected', 'Rejected'), MapEntry('all', 'All')],
            value: _status,
            onChanged: (v) {
              setState(() => _status = v);
              _loader.currentState?.reload();
            },
          ),
        ),
        Expanded(
          child: Loader<List<Json>>(
            key: _loader,
            load: () async => listOf(await Api.get('staff/remote/withdrawals', {'status': _status})),
            builder: (context, list, reload) {
              if (list.isEmpty) return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [EmptyBox(icon: Icons.account_balance_wallet_outlined, title: 'No withdrawals here')]);
              return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
                for (final w in list)
                  Container(
                    margin: const EdgeInsets.only(bottom: 12),
                    padding: const EdgeInsets.all(16),
                    decoration: cardDecoration(context),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text(str(w['worker_name']), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                        StatusChip(str(w['status'])),
                      ]),
                      const SizedBox(height: 6),
                      Text('Rs ${number(w['amount'])}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 22)),
                      Text('${intOf(w['coins'])} coins · ${ago(w['created_at'])}', style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 13)),
                      const SizedBox(height: 10),
                      Panel(children: [
                        InfoRow('Method', str(w['method_label'])),
                        InfoRow('Account name', str(w['account_name'])),
                        InfoRow('Account no.', str(w['account_number'])),
                        if (str(w['bank']).isNotEmpty) InfoRow('Bank', str(w['bank'])),
                        if (str(w['reference']).isNotEmpty) InfoRow('Reference', str(w['reference'])),
                      ]),
                      const SizedBox(height: 10),
                      Wrap(spacing: 8, runSpacing: 8, children: [
                        OutlinedButton.icon(onPressed: () => copy(context, str(w['account_number']), 'Account number copied'), icon: const Icon(Icons.copy_rounded, size: 18), label: const Text('Copy account')),
                        if (str(w['worker_phone']).isNotEmpty)
                          OutlinedButton.icon(onPressed: () => whatsapp(context, str(w['worker_phone'])), icon: const Icon(Icons.chat_rounded, size: 18), label: const Text('WhatsApp')),
                        if (write && w['status'] == 'pending') ...[
                          FilledButton(style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink), onPressed: () => _paid(w), child: const Text('Mark paid')),
                          OutlinedButton(style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFE5603F)), onPressed: () => _reject(w), child: const Text('Reject')),
                        ],
                      ]),
                    ]),
                  ),
              ]);
            },
          ),
        ),
      ]),
    );
  }
}
