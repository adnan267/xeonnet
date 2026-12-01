import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';

/// Certificate fees sent by students after passing (JazzCash, bank...) waiting for a check.
/// Approving one issues the student's certificate.
class FeePaymentsScreen extends StatefulWidget {
  const FeePaymentsScreen({super.key});

  @override
  State<FeePaymentsScreen> createState() => _FeePaymentsScreenState();
}

class _FeePaymentsScreenState extends State<FeePaymentsScreen> {
  final _loader = GlobalKey<LoaderState<List<Json>>>();
  String _status = 'pending';

  Future<void> _decide(Json p, bool approve) async {
    final note = await askText(context, approve ? 'Approve payment' : 'Reject payment',
        label: approve ? 'Note to student (optional)' : 'Reason (the student will see it)', yes: approve ? 'Approve' : 'Reject', mustFill: !approve);
    if (note == null) return;
    if (await run(context, () => Api.post('staff/learn/payments/${p['id']}/${approve ? 'approve' : 'reject'}', {'note': note}),
        success: approve ? 'Approved — course opened' : 'Rejected')) {
      _loader.currentState?.reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    final write = Session.instance.can('fees', write: true);
    return Scaffold(
      appBar: AppBar(title: const Text('Certificate fees')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
          child: FilterChips(
            options: const [MapEntry('pending', 'To check'), MapEntry('approved', 'Approved'), MapEntry('rejected', 'Rejected'), MapEntry('all', 'All')],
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
            load: () async => listOf(await Api.get('staff/learn/payments', {'status': _status})),
            builder: (context, list, reload) {
              if (list.isEmpty) {
                return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [EmptyBox(icon: Icons.school_outlined, title: 'Nothing to check')]);
              }
              return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
                for (final p in list)
                  Container(
                    margin: const EdgeInsets.only(bottom: 12),
                    padding: const EdgeInsets.all(16),
                    decoration: cardDecoration(context),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text(str(p['student_name']), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                        StatusChip(str(p['status'])),
                      ]),
                      Text(str(p['course_title']), style: const TextStyle(color: Brand.orange, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 8),
                      Text('Rs ${number(p['amount'])} · ${str(p['method_label'])}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
                      const SizedBox(height: 4),
                      Text([
                        if (str(p['reference']).isNotEmpty) 'Ref ${p['reference']}',
                        if (str(p['payer_name']).isNotEmpty) 'Paid by ${p['payer_name']}',
                        if (boolOf(p['has_proof'])) 'Proof attached',
                        ago(p['created_at']),
                      ].join(' · '), style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 13)),
                      if (str(p['staff_note']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('Note: ${p['staff_note']}')),
                      const SizedBox(height: 10),
                      Wrap(spacing: 8, runSpacing: 8, children: [
                        if (str(p['student_phone']).isNotEmpty)
                          OutlinedButton.icon(onPressed: () => whatsapp(context, str(p['student_phone'])), icon: const Icon(Icons.chat_rounded, size: 18), label: const Text('WhatsApp')),
                        if (boolOf(p['has_proof']))
                          OutlinedButton.icon(onPressed: () => openUrl(context, '${Api.base}/staff/learning/payments'), icon: const Icon(Icons.image_outlined, size: 18), label: const Text('See proof')),
                        if (write && p['status'] == 'pending') ...[
                          FilledButton(style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink), onPressed: () => _decide(p, true), child: const Text('Approve')),
                          OutlinedButton(style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFE5603F)), onPressed: () => _decide(p, false), child: const Text('Reject')),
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
