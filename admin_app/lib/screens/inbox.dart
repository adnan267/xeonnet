import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';

/// Contact-form messages from the website.
class InboxScreen extends StatefulWidget {
  const InboxScreen({super.key});

  @override
  State<InboxScreen> createState() => _InboxScreenState();
}

class _InboxScreenState extends State<InboxScreen> {
  final _loader = GlobalKey<LoaderState<List<Json>>>();
  String _show = 'all';

  Future<List<Json>> _load() async => listOf(await Api.get('staff/messages', {if (_show == 'unread') 'show': 'unread'}));

  Future<void> _open(Json m) async {
    if (!boolOf(m['is_read']) && Session.instance.can('inbox', write: true)) {
      try {
        await Api.patch('staff/messages/${m['id']}', {'is_read': true});
        m['is_read'] = true;
      } catch (_) {}
    }
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (c) => _MessageSheet(message: m, onChanged: () => _loader.currentState?.reload()),
    );
    _loader.currentState?.reload();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Inbox')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
          child: FilterChips(
            options: const [MapEntry('all', 'All messages'), MapEntry('unread', 'Unread')],
            value: _show,
            onChanged: (v) {
              setState(() => _show = v);
              _loader.currentState?.reload();
            },
          ),
        ),
        Expanded(
          child: Loader<List<Json>>(
            key: _loader,
            load: _load,
            builder: (context, list, reload) {
              if (list.isEmpty) {
                return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [
                  EmptyBox(icon: Icons.inbox_outlined, title: 'Inbox is empty', text: 'Messages from the website contact form appear here.'),
                ]);
              }
              return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
                Panel(children: [
                  for (final m in list)
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                      leading: Stack(clipBehavior: Clip.none, children: [
                        Avatar(str(m['name'])),
                        if (!boolOf(m['is_read']))
                          Positioned(right: -2, top: -2, child: Container(width: 12, height: 12, decoration: const BoxDecoration(color: Brand.orange, shape: BoxShape.circle))),
                      ]),
                      title: Row(children: [
                        Expanded(child: Text(str(m['name']), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: boolOf(m['is_read']) ? FontWeight.w600 : FontWeight.w800))),
                        Text(ago(m['created_at']), style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                      ]),
                      subtitle: Text('${str(m['service']).isNotEmpty ? '${m['service']} · ' : ''}${str(m['message'])}', maxLines: 2, overflow: TextOverflow.ellipsis),
                      onTap: () => _open(m),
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

class _MessageSheet extends StatelessWidget {
  const _MessageSheet({required this.message, required this.onChanged});
  final Json message;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final write = Session.instance.can('inbox', write: true);
    final reply = 'Hello ${str(m['name'])},\n\nThank you for contacting Xeon Net';
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      maxChildSize: 0.95,
      builder: (c, scroll) => ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(20, 0, 20, 30), children: [
        Row(children: [
          Avatar(str(m['name']), size: 48),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(str(m['name']), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              Text(dateTime(m['created_at']), style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant)),
            ]),
          ),
        ]),
        const SizedBox(height: 16),
        Panel(children: [
          InfoRow('Email', str(m['email'])),
          InfoRow('Phone', str(m['phone'])),
          InfoRow('Service', str(m['service'])),
          InfoRow('Budget', str(m['budget'])),
        ]),
        const SizedBox(height: 16),
        Container(padding: const EdgeInsets.all(16), decoration: cardDecoration(context), child: SelectableText(str(m['message']), style: const TextStyle(fontSize: 15, height: 1.5))),
        const SizedBox(height: 16),
        ContactButtons(phone: str(m['phone']), email: str(m['email']), message: '$reply.'),
        if (str(m['email']).isNotEmpty) ...[
          const SizedBox(height: 8),
          FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
            onPressed: () => sendEmail(context, str(m['email']), subject: 'Re: your enquiry to Xeon Net', body: '$reply.\n\n'),
            icon: const Icon(Icons.reply_rounded),
            label: const Text('Reply by email'),
          ),
        ],
        if (write) ...[
          const SizedBox(height: 8),
          Row(children: [
            Expanded(
              child: OutlinedButton(
                onPressed: () async {
                  if (await run(context, () => Api.patch('staff/messages/${m['id']}', {'is_read': false}), success: 'Marked unread')) {
                    onChanged();
                    if (context.mounted) Navigator.pop(context);
                  }
                },
                child: const Text('Mark unread'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFE5603F)),
                onPressed: () async {
                  if (!await confirm(context, 'Delete message?', 'From ${m['name']}', yes: 'Delete', danger: true)) return;
                  if (await run(context, () => Api.delete('staff/messages/${m['id']}'), success: 'Deleted')) {
                    onChanged();
                    if (context.mounted) Navigator.pop(context);
                  }
                },
                child: const Text('Delete'),
              ),
            ),
          ]),
        ],
      ]),
    );
  }
}

/// Website reviews waiting for approval.
class ReviewsScreen extends StatefulWidget {
  const ReviewsScreen({super.key});

  @override
  State<ReviewsScreen> createState() => _ReviewsScreenState();
}

class _ReviewsScreenState extends State<ReviewsScreen> {
  final _loader = GlobalKey<LoaderState<List<Json>>>();

  @override
  Widget build(BuildContext context) {
    final write = Session.instance.can('inbox', write: true);
    return Scaffold(
      appBar: AppBar(title: const Text('Reviews')),
      body: Loader<List<Json>>(
        key: _loader,
        load: () async => listOf(await Api.get('staff/reviews')),
        builder: (context, list, reload) {
          if (list.isEmpty) {
            return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [EmptyBox(icon: Icons.star_outline_rounded, title: 'No reviews yet')]);
          }
          final sorted = [...list]..sort((a, b) => (boolOf(a['approved']) ? 1 : 0).compareTo(boolOf(b['approved']) ? 1 : 0));
          return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
            for (final r in sorted)
              Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(16),
                decoration: cardDecoration(context),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(str(r['name']), style: const TextStyle(fontWeight: FontWeight.w800)),
                        if (str(r['role']).isNotEmpty) Text(str(r['role']), style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 13)),
                      ]),
                    ),
                    StatusChip(boolOf(r['approved']) ? 'approved' : 'pending', label: boolOf(r['approved']) ? 'On website' : 'Waiting'),
                  ]),
                  const SizedBox(height: 8),
                  Row(children: [for (var i = 1; i <= 5; i++) Icon(i <= intOf(r['rating']) ? Icons.star_rounded : Icons.star_outline_rounded, size: 18, color: const Color(0xFFF0A21F))]),
                  const SizedBox(height: 8),
                  Text(str(r['text'])),
                  const SizedBox(height: 6),
                  Text(ago(r['created_at']), style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontSize: 12)),
                  if (write) ...[
                    const SizedBox(height: 10),
                    Row(children: [
                      Expanded(
                        child: boolOf(r['approved'])
                            ? OutlinedButton(onPressed: () async {
                                if (await run(context, () => Api.patch('staff/reviews/${r['id']}', {'approved': false}), success: 'Hidden from website')) reload();
                              }, child: const Text('Hide'))
                            : FilledButton(
                                style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
                                onPressed: () async {
                                  if (await run(context, () => Api.patch('staff/reviews/${r['id']}', {'approved': true}), success: 'Approved — now on the website')) reload();
                                },
                                child: const Text('Approve'),
                              ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        icon: const Icon(Icons.delete_outline_rounded),
                        onPressed: () async {
                          if (!await confirm(context, 'Delete review?', 'From ${r['name']}', yes: 'Delete', danger: true)) return;
                          if (await run(context, () => Api.delete('staff/reviews/${r['id']}'), success: 'Deleted')) reload();
                        },
                      ),
                    ]),
                  ],
                ]),
              ),
          ]);
        },
      ),
    );
  }
}
