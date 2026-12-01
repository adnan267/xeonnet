import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';

const currencies = ['PKR', 'GBP', 'USD', 'EUR', 'AED', 'SAR'];

const _invoiceFilters = [
  MapEntry('all', 'All'),
  MapEntry('draft', 'Draft'),
  MapEntry('sent', 'Unpaid'),
  MapEntry('partial', 'Part paid'),
  MapEntry('overdue', 'Overdue'),
  MapEntry('paid', 'Paid'),
  MapEntry('cancelled', 'Cancelled'),
];
const _proposalFilters = [
  MapEntry('all', 'All'),
  MapEntry('draft', 'Draft'),
  MapEntry('sent', 'Sent'),
  MapEntry('accepted', 'Accepted'),
  MapEntry('rejected', 'Rejected'),
];

/// Invoices and proposals.
class DocumentsScreen extends StatefulWidget {
  const DocumentsScreen({super.key, this.type = 'invoice', this.status = 'all', this.standalone = false, this.clientId});
  final String type;
  final String status;
  final bool standalone;
  final int? clientId;

  @override
  State<DocumentsScreen> createState() => _DocumentsScreenState();
}

class _DocumentsScreenState extends State<DocumentsScreen> {
  late String _type = widget.type;
  late String _status = widget.status;
  String _q = '';
  Timer? _debounce;
  final _loader = GlobalKey<LoaderState<List<Json>>>();

  Future<List<Json>> _load() async => listOf(await Api.get('staff/documents', {
        'type': _type,
        'status': _status,
        'q': _q,
        if (widget.clientId != null) 'client': '${widget.clientId}',
      }));

  void _reload() => _loader.currentState?.reload();

  void _search(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      _q = v.trim();
      _reload();
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _new() async {
    final created = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => DocumentEditor(type: _type, clientId: widget.clientId)));
    if (created != null && mounted) {
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => DocumentDetail(id: intOf(created['id']))));
      _reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    final canWrite = Session.instance.can('documents', write: true);
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.standalone ? (_type == 'invoice' ? 'Invoices' : 'Proposals') : 'Billing'),
        automaticallyImplyLeading: widget.standalone,
      ),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: _new,
              backgroundColor: Brand.orange,
              foregroundColor: Brand.ink,
              icon: const Icon(Icons.add_rounded),
              label: Text(_type == 'invoice' ? 'New invoice' : 'New proposal'),
            )
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
          child: Column(children: [
            SizedBox(
              width: double.infinity,
              child: SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'invoice', label: Text('Invoices'), icon: Icon(Icons.receipt_long_outlined)),
                  ButtonSegment(value: 'proposal', label: Text('Proposals'), icon: Icon(Icons.description_outlined)),
                ],
                selected: {_type},
                showSelectedIcon: false,
                onSelectionChanged: (v) {
                  setState(() {
                    _type = v.first;
                    _status = 'all';
                  });
                  _reload();
                },
              ),
            ),
            const SizedBox(height: 12),
            SearchBox(hint: 'Search number, client or title', onChanged: _search),
            const SizedBox(height: 10),
            FilterChips(
              options: _type == 'invoice' ? _invoiceFilters : _proposalFilters,
              value: _status,
              onChanged: (v) {
                setState(() => _status = v);
                _reload();
              },
            ),
          ]),
        ),
        Expanded(
          child: Loader<List<Json>>(
            key: _loader,
            load: _load,
            builder: (context, docs, reload) {
              if (docs.isEmpty) {
                return ListView(physics: const AlwaysScrollableScrollPhysics(), children: [
                  EmptyBox(icon: Icons.receipt_long_outlined, title: _type == 'invoice' ? 'No invoices here' : 'No proposals here', text: 'Pull down to refresh.'),
                ]);
              }
              num open = 0;
              for (final d in docs) {
                open += numOf(obj(d['totals'])['balance']);
              }
              return ListView(
                padding: listPadding,
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                  if (_type == 'invoice')
                    Padding(
                      padding: const EdgeInsets.fromLTRB(4, 4, 4, 10),
                      child: Text('${docs.length} invoices · ${number(open)} balance due',
                          style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant, fontWeight: FontWeight.w600)),
                    ),
                  Panel(children: [for (final d in docs) DocumentTile(doc: d, onReturn: reload)]),
                ],
              );
            },
          ),
        ),
      ]),
    );
  }
}

class DocumentTile extends StatelessWidget {
  const DocumentTile({super.key, required this.doc, this.onReturn});
  final Json doc;
  final VoidCallback? onReturn;

  @override
  Widget build(BuildContext context) {
    final t = obj(doc['totals']);
    final client = str(doc['client_company']).isNotEmpty ? '${doc['client_name']} · ${doc['client_company']}' : str(doc['client_name']);
    final s = Theme.of(context).colorScheme;
    return InkWell(
      onTap: () async {
        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => DocumentDetail(id: intOf(doc['id']))));
        onReturn?.call();
      },
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(client.isEmpty ? str(doc['number']) : client, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
              const SizedBox(height: 3),
              Text('${doc['number']}${str(doc['title']).isNotEmpty ? ' · ${doc['title']}' : ''}',
                  maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: s.onSurfaceVariant, fontSize: 13)),
              if (str(doc['due_date']).isNotEmpty && doc['doc_type'] == 'invoice')
                Text('Due ${date(doc['due_date'])}', style: TextStyle(color: s.onSurfaceVariant, fontSize: 12)),
            ]),
          ),
          const SizedBox(width: 12),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(money(t['total'], str(doc['currency'])), style: const TextStyle(fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            StatusChip(str(doc['display_status'])),
          ]),
        ]),
      ),
    );
  }
}

// ======================================================================= detail
class DocumentDetail extends StatefulWidget {
  const DocumentDetail({super.key, required this.id});
  final int id;

  @override
  State<DocumentDetail> createState() => _DocumentDetailState();
}

class _DocumentDetailState extends State<DocumentDetail> {
  final _loader = GlobalKey<LoaderState<Json>>();
  Json _doc = {};

  Future<Json> _load() async {
    final d = obj(await Api.get('staff/documents/${widget.id}'));
    if (mounted) setState(() => _doc = d);
    return d;
  }

  void _reload() => _loader.currentState?.reload();

  String get _link => '${Api.base}/d/${_doc['token']}';
  bool get _isInvoice => _doc['doc_type'] == 'invoice';

  String _shareText() {
    final c = obj(_doc['client_detail']);
    final t = obj(_doc['totals']);
    final kind = _isInvoice ? 'invoice' : 'proposal';
    final amount = money(_isInvoice ? t['balance'] : t['total'], str(_doc['currency']));
    return 'Dear ${str(c['name']).isEmpty ? 'Sir/Madam' : c['name']},\n\n'
        'Please find your $kind ${_doc['number']} from Xeon Net ($amount${_isInvoice ? ' due' : ''}):\n$_link\n\n'
        'Thank you,\nXeon Net';
  }

  Future<void> _send() async {
    var notify = true;
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, setLocal) => AlertDialog(
          title: Text('Send ${_isInvoice ? 'invoice' : 'proposal'}'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text('It will be marked as sent and the client can open it online.'),
            const SizedBox(height: 8),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: notify,
              onChanged: (v) => setLocal(() => notify = v),
              title: const Text('Email / SMS the client'),
            ),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Send')),
          ],
        ),
      ),
    );
    if (ok != true) return;
    try {
      final res = obj(await Api.post('staff/documents/${widget.id}/send', {'notify': notify}));
      final sent = listOf(res['sent']);
      final good = sent.where((l) => l['status'] == 'sent').map((l) => str(l['channel'])).toList();
      final failed = sent.where((l) => l['status'] != 'sent').toList();
      if (mounted) {
        toast(context, good.isNotEmpty ? 'Sent by ${good.join(' & ')}' : (failed.isNotEmpty ? 'Marked as sent. ${str(failed.first['error'])}' : 'Marked as sent'),
            error: failed.isNotEmpty && good.isEmpty);
      }
      _reload();
    } catch (e) {
      if (mounted) toast(context, apiError(e), error: true);
    }
  }

  Future<void> _addPayment() async {
    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => PaymentSheet(doc: _doc),
    );
    if (added == true) _reload();
  }

  Future<void> _setStatus(String status) async {
    if (await run(context, () => Api.post('staff/documents/${widget.id}/set_status', {'status': status}), success: 'Status: ${statusLabel(status)}')) _reload();
  }

  Future<void> _convert() async {
    if (!await confirm(context, 'Make invoice', 'Create an invoice from this proposal?', yes: 'Create invoice')) return;
    try {
      final inv = obj(await Api.post('staff/documents/${widget.id}/convert'));
      if (!mounted) return;
      toast(context, 'Invoice ${inv['number']} created');
      Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => DocumentDetail(id: intOf(inv['id']))));
    } catch (e) {
      if (mounted) toast(context, apiError(e), error: true);
    }
  }

  Future<void> _duplicate() async {
    try {
      final d = obj(await Api.post('staff/documents/${widget.id}/duplicate'));
      if (!mounted) return;
      toast(context, 'Copy ${d['number']} created');
      Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => DocumentDetail(id: intOf(d['id']))));
    } catch (e) {
      if (mounted) toast(context, apiError(e), error: true);
    }
  }

  Future<void> _edit() async {
    final saved = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => DocumentEditor(type: str(_doc['doc_type']), existing: _doc)));
    if (saved != null) _reload();
  }

  Future<void> _delete() async {
    if (!await confirm(context, 'Delete ${_doc['number']}?', 'This cannot be undone.', yes: 'Delete', danger: true)) return;
    if (await run(context, () => Api.delete('staff/documents/${widget.id}'), success: 'Deleted') && mounted) Navigator.of(context).pop();
  }

  Future<void> _deletePayment(Json p) async {
    if (!await confirm(context, 'Remove payment?', '${money(p['amount'], str(_doc['currency']))} on ${date(p['paid_on'])}', yes: 'Remove', danger: true)) return;
    if (await run(context, () => Api.delete('staff/payments/${p['id']}'), success: 'Payment removed')) _reload();
  }

  void _more() {
    final s = Session.instance;
    final write = s.can('documents', write: true);
    final status = str(_doc['status']);
    actionSheet(context, [
      SheetAction(Icons.open_in_browser_rounded, 'Open / print PDF', () => openUrl(context, _link)),
      SheetAction(Icons.link_rounded, 'Copy client link', () => copy(context, _link, 'Link copied')),
      if (write) SheetAction(Icons.edit_outlined, 'Edit', _edit),
      if (write) SheetAction(Icons.copy_all_outlined, 'Duplicate', _duplicate),
      if (write && !_isInvoice && status != 'accepted') SheetAction(Icons.check_circle_outline, 'Mark accepted', () => _setStatus('accepted')),
      if (write && !_isInvoice && status != 'rejected') SheetAction(Icons.cancel_outlined, 'Mark rejected', () => _setStatus('rejected')),
      if (write && _isInvoice && status != 'cancelled') SheetAction(Icons.block_rounded, 'Cancel invoice', () => _setStatus('cancelled')),
      if (write && status != 'draft') SheetAction(Icons.undo_rounded, 'Back to draft', () => _setStatus('draft')),
      if (write) SheetAction(Icons.delete_outline_rounded, 'Delete', _delete, danger: true),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(str(_doc['number']).isEmpty ? 'Document' : str(_doc['number'])),
        actions: [IconButton(onPressed: _doc.isEmpty ? null : _more, icon: const Icon(Icons.more_vert_rounded))],
      ),
      body: Loader<Json>(
        key: _loader,
        load: _load,
        builder: (context, d, reload) => _body(context, d),
      ),
    );
  }

  Widget _body(BuildContext context, Json d) {
    final s = Session.instance;
    final scheme = Theme.of(context).colorScheme;
    final c = obj(d['client_detail']);
    final t = obj(d['totals']);
    final cur = str(d['currency']);
    final items = listOf(d['items']);
    final payments = listOf(d['payments']);
    final status = str(d['display_status']);
    final write = s.can('documents', write: true);
    final canPay = _isInvoice && s.can('payments', write: true) && status != 'cancelled' && status != 'paid';
    return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
      Container(
        padding: const EdgeInsets.all(18),
        decoration: cardDecoration(context),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text(_isInvoice ? 'INVOICE' : 'PROPOSAL', style: const TextStyle(color: Brand.orange, fontWeight: FontWeight.w800, letterSpacing: 1.4, fontSize: 12)),
            const Spacer(),
            StatusChip(status),
          ]),
          const SizedBox(height: 8),
          if (str(d['title']).isNotEmpty) Text(str(d['title']), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(money(t['total'], cur), style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, letterSpacing: -0.8)),
          ),
          if (_isInvoice && numOf(t['paid']) > 0)
            Text('${money(t['paid'], cur)} paid · ${money(t['balance'], cur)} due', style: TextStyle(color: scheme.onSurfaceVariant, fontWeight: FontWeight.w600)),
          const SizedBox(height: 14),
          Wrap(spacing: 8, runSpacing: 8, children: [
            if (write && (str(d['status']) == 'draft' || str(d['status']) == 'sent'))
              FilledButton.icon(
                onPressed: _send,
                icon: const Icon(Icons.send_rounded, size: 18),
                label: Text(str(d['status']) == 'draft' ? 'Send' : 'Send again'),
                style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
              ),
            if (canPay) FilledButton.tonalIcon(onPressed: _addPayment, icon: const Icon(Icons.payments_outlined, size: 18), label: const Text('Add payment')),
            if (!_isInvoice && write && str(d['status']) == 'accepted')
              FilledButton.tonalIcon(onPressed: _convert, icon: const Icon(Icons.receipt_long_outlined, size: 18), label: const Text('Make invoice')),
            OutlinedButton.icon(
              onPressed: () => whatsapp(context, str(c['phone']), _shareText()),
              icon: const Icon(Icons.chat_rounded, size: 18),
              label: const Text('WhatsApp'),
            ),
          ]),
        ]),
      ),
      const SectionTitle('Client'),
      Panel(children: [
        ListTile(
          leading: Avatar(str(c['name']), size: 40),
          title: Text(str(c['name']), style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text([str(c['company']), str(c['phone']), str(c['email'])].where((e) => e.isNotEmpty).join(' · ')),
        ),
        Padding(padding: const EdgeInsets.fromLTRB(16, 4, 16, 14), child: ContactButtons(phone: str(c['phone']), email: str(c['email']), message: _shareText())),
      ]),
      const SectionTitle('Details'),
      Panel(children: [
        InfoRow('Number', str(d['number'])),
        InfoRow('Issued', date(d['issue_date'])),
        InfoRow(_isInvoice ? 'Due' : 'Valid until', date(d['due_date'])),
        InfoRow('Currency', cur),
        if (str(d['sent_at']).isNotEmpty) InfoRow('Sent', dateTime(d['sent_at'])),
        if (str(d['accepted_at']).isNotEmpty) InfoRow('Accepted', dateTime(d['accepted_at'])),
      ]),
      const SectionTitle('Items'),
      Panel(children: [
        for (final it in items)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(str(it['description']), style: const TextStyle(fontWeight: FontWeight.w600)),
                  Text('${number(it['qty'])} × ${number(it['unit_price'])}', style: TextStyle(color: scheme.onSurfaceVariant, fontSize: 13)),
                ]),
              ),
              Text(number(numOf(it['qty']) * numOf(it['unit_price'])), style: const TextStyle(fontWeight: FontWeight.w700)),
            ]),
          ),
        InfoRow('Subtotal', money(t['subtotal'], cur)),
        if (numOf(t['discount']) > 0) InfoRow('Discount', '- ${money(t['discount'], cur)}'),
        if (numOf(t['tax']) > 0) InfoRow('Tax (${number(d['tax_percent'])}%)', money(t['tax'], cur)),
        InfoRow('Total', money(t['total'], cur), bold: true),
        if (_isInvoice) InfoRow('Paid', money(t['paid'], cur)),
        if (_isInvoice) InfoRow('Balance due', money(t['balance'], cur), bold: true),
      ]),
      if (str(d['words']).isNotEmpty)
        Padding(padding: const EdgeInsets.fromLTRB(6, 10, 6, 0), child: Text(str(d['words']), style: TextStyle(color: scheme.onSurfaceVariant, fontStyle: FontStyle.italic))),
      if (_isInvoice) ...[
        SectionTitle('Payments', action: canPay ? 'Add' : null, onAction: _addPayment),
        if (payments.isEmpty)
          Panel(children: [Padding(padding: const EdgeInsets.all(16), child: Text('No payments yet.', style: TextStyle(color: scheme.onSurfaceVariant)))])
        else
          Panel(children: [
            for (final p in payments)
              ListTile(
                leading: const Icon(Icons.check_circle_rounded, color: Color(0xFF3FAE64)),
                title: Text(money(p['amount'], cur), style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text([date(p['paid_on']), str(p['method']), str(p['note'])].where((e) => e.isNotEmpty).join(' · ')),
                trailing: s.can('payments', write: true)
                    ? IconButton(icon: const Icon(Icons.delete_outline_rounded), onPressed: () => _deletePayment(p))
                    : null,
              ),
          ]),
      ],
      if (str(d['scope']).isNotEmpty || str(d['intro']).isNotEmpty || str(d['timeline']).isNotEmpty) ...[
        const SectionTitle('Proposal text'),
        Panel(padding: const EdgeInsets.all(16), children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final f in [['Introduction', 'intro'], ['Scope of work', 'scope'], ['Timeline', 'timeline']])
              if (str(d[f[1]]).isNotEmpty) ...[
                Text(f[0], style: const TextStyle(fontWeight: FontWeight.w800)),
                const SizedBox(height: 4),
                Text(str(d[f[1]])),
                const SizedBox(height: 12),
              ],
          ]),
        ]),
      ],
      if (str(d['notes']).isNotEmpty || str(d['terms']).isNotEmpty) ...[
        const SectionTitle('Notes & terms'),
        Panel(padding: const EdgeInsets.all(16), children: [
          Text([str(d['notes']), str(d['terms'])].where((e) => e.isNotEmpty).join('\n\n')),
        ]),
      ],
    ]);
  }
}

// ======================================================================= payment
class PaymentSheet extends StatefulWidget {
  const PaymentSheet({super.key, required this.doc});
  final Json doc;

  @override
  State<PaymentSheet> createState() => _PaymentSheetState();
}

class _PaymentSheetState extends State<PaymentSheet> {
  late final _amount = TextEditingController(text: number(obj(widget.doc['totals'])['balance']).replaceAll(',', ''));
  final _note = TextEditingController();
  DateTime? _date = DateTime.now();
  String _method = 'Bank transfer';
  List<String> _methods = const ['Bank transfer', 'Cash', 'Cheque', 'JazzCash', 'Easypaisa', 'Card / Online', 'Other'];
  bool _notify = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Api.get('staff/documents/defaults').then((d) {
      final m = (obj(d)['payment_methods'] as List?)?.map((e) => e.toString()).toList();
      if (m != null && m.isNotEmpty && mounted) setState(() => _methods = m);
    }).catchError((_) {});
  }

  Future<void> _save() async {
    final amount = num.tryParse(_amount.text.replaceAll(',', '').trim());
    if (amount == null || amount <= 0) {
      setState(() => _error = 'Enter the amount received.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = obj(await Api.post('staff/documents/${widget.doc['id']}/payments', {
        'amount': amount.toString(),
        'paid_on': apiDate(_date ?? DateTime.now()),
        'method': _method,
        'note': _note.text.trim(),
        'notify': _notify,
      }));
      if (!mounted) return;
      final sent = listOf(res['sent']).where((l) => l['status'] == 'sent').length;
      toast(context, sent > 0 ? 'Payment saved, receipt sent' : 'Payment saved');
      Navigator.pop(context, true);
    } catch (e) {
      setState(() {
        _busy = false;
        _error = apiError(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final cur = str(widget.doc['currency']);
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.of(context).viewInsets.bottom + 24),
      child: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Add payment — ${widget.doc['number']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(height: 16),
          TextField(controller: _amount, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: field(context, 'Amount ($cur)', icon: Icons.payments_outlined)),
          const SizedBox(height: 12),
          DateField(label: 'Paid on', value: _date, clearable: false, onChanged: (d) => setState(() => _date = d)),
          const SizedBox(height: 12),
          SelectField<String>(label: 'Method', value: _method, items: [for (final m in _methods) MapEntry(m, m)], onChanged: (v) => setState(() => _method = v ?? _method), icon: Icons.account_balance_outlined),
          const SizedBox(height: 12),
          TextField(controller: _note, decoration: field(context, 'Note / reference (optional)', icon: Icons.notes_rounded)),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _notify, onChanged: (v) => setState(() => _notify = v), title: const Text('Send receipt to client')),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: Color(0xFFE5603F), fontWeight: FontWeight.w600))),
          SizedBox(
            height: 52,
            child: FilledButton(
              onPressed: _busy ? null : _save,
              style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
              child: Text(_busy ? 'Saving…' : 'Save payment', style: const TextStyle(fontWeight: FontWeight.w800)),
            ),
          ),
        ]),
      ),
    );
  }
}

// ======================================================================= editor
class _ItemRow {
  _ItemRow({String description = '', String qty = '1', String price = ''})
      : description = TextEditingController(text: description),
        qty = TextEditingController(text: qty),
        price = TextEditingController(text: price);
  final TextEditingController description;
  final TextEditingController qty;
  final TextEditingController price;
  num get total => (num.tryParse(qty.text.trim()) ?? 0) * (num.tryParse(price.text.replaceAll(',', '').trim()) ?? 0);
  void dispose() {
    description.dispose();
    qty.dispose();
    price.dispose();
  }
}

String _plain(dynamic v) {
  final n = numOf(v);
  return n == n.roundToDouble() ? n.toInt().toString() : n.toString();
}

/// Create or edit an invoice / proposal.
class DocumentEditor extends StatefulWidget {
  const DocumentEditor({super.key, required this.type, this.existing, this.clientId});
  final String type;
  final Json? existing;
  final int? clientId;

  @override
  State<DocumentEditor> createState() => _DocumentEditorState();
}

class _DocumentEditorState extends State<DocumentEditor> {
  late final Json _e = widget.existing ?? {};
  late final bool _isInvoice = widget.type == 'invoice';
  late final _title = TextEditingController(text: str(_e['title']));
  late final _discount = TextEditingController(text: _e.isEmpty ? '0' : _plain(_e['discount_value']));
  late final _tax = TextEditingController(text: _e.isEmpty ? '0' : _plain(_e['tax_percent']));
  late final _notes = TextEditingController(text: str(_e['notes']));
  late final _terms = TextEditingController(text: str(_e['terms']));
  late final _intro = TextEditingController(text: str(_e['intro']));
  late final _scope = TextEditingController(text: str(_e['scope']));
  late final _timeline = TextEditingController(text: str(_e['timeline']));
  late int? _client = _e.isEmpty ? widget.clientId : intOf(_e['client']);
  late String _currency = str(_e['currency']).isEmpty ? 'PKR' : str(_e['currency']);
  late String _discountType = str(_e['discount_type']).isEmpty ? 'amount' : str(_e['discount_type']);
  late DateTime? _issue = parseDate(_e['issue_date']) ?? DateTime.now();
  late DateTime? _due = _e.isEmpty ? DateTime.now().add(Duration(days: _isInvoice ? 14 : 30)) : parseDate(_e['due_date']);
  final List<_ItemRow> _items = [];
  List<Json> _clients = [];
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final existing = listOf(_e['items']);
    if (existing.isEmpty) {
      _items.add(_ItemRow());
    } else {
      for (final it in existing) {
        _items.add(_ItemRow(description: str(it['description']), qty: _plain(it['qty']), price: _plain(it['unit_price'])));
      }
    }
    for (final r in _items) {
      _listen(r);
    }
    Api.get('staff/clients').then((v) {
      if (mounted) setState(() => _clients = listOf(v));
    }).catchError((_) {});
    if (_e.isEmpty) {
      Api.get('staff/documents/defaults').then((v) {
        final d = obj(v);
        if (mounted && _terms.text.isEmpty) setState(() => _terms.text = str(d[_isInvoice ? 'invoice_terms' : 'proposal_terms']));
      }).catchError((_) {});
    }
  }

  void _listen(_ItemRow r) {
    r.qty.addListener(_refresh);
    r.price.addListener(_refresh);
  }

  void _refresh() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    for (final r in _items) {
      r.dispose();
    }
    for (final c in [_title, _discount, _tax, _notes, _terms, _intro, _scope, _timeline]) {
      c.dispose();
    }
    super.dispose();
  }

  num get _subtotal => _items.fold<num>(0, (a, r) => a + r.total);
  num get _total {
    final sub = _subtotal;
    final dv = num.tryParse(_discount.text.trim()) ?? 0;
    final disc = _discountType == 'percent' ? sub * dv / 100 : dv;
    final after = sub - disc;
    final tax = after * (num.tryParse(_tax.text.trim()) ?? 0) / 100;
    return after + tax;
  }

  Future<void> _newClient() async {
    final created = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => const QuickClientForm()));
    if (created != null && mounted) {
      setState(() {
        _clients = [created, ..._clients];
        _client = intOf(created['id']);
      });
    }
  }

  Future<void> _save() async {
    final items = [
      for (final r in _items)
        if (r.description.text.trim().isNotEmpty)
          {
            'description': r.description.text.trim(),
            'qty': (num.tryParse(r.qty.text.trim()) ?? 1).toString(),
            'unit_price': (num.tryParse(r.price.text.replaceAll(',', '').trim()) ?? 0).toString(),
          }
    ];
    if (_client == null) {
      setState(() => _error = 'Choose a client.');
      return;
    }
    if (items.isEmpty) {
      setState(() => _error = 'Add at least one item.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final body = <String, dynamic>{
      'client': _client,
      'title': _title.text.trim(),
      'currency': _currency,
      'issue_date': apiDate(_issue ?? DateTime.now()),
      'due_date': _due == null ? null : apiDate(_due!),
      'discount_type': _discountType,
      'discount_value': (num.tryParse(_discount.text.trim()) ?? 0).toString(),
      'tax_percent': (num.tryParse(_tax.text.trim()) ?? 0).toString(),
      'notes': _notes.text.trim(),
      'terms': _terms.text.trim(),
      'items': items,
      if (!_isInvoice) 'intro': _intro.text.trim(),
      if (!_isInvoice) 'scope': _scope.text.trim(),
      if (!_isInvoice) 'timeline': _timeline.text.trim(),
    };
    try {
      final Json saved;
      if (_e.isEmpty) {
        body['doc_type'] = widget.type;
        saved = obj(await Api.post('staff/documents', body));
      } else {
        saved = obj(await Api.patch('staff/documents/${_e['id']}', body));
      }
      if (!mounted) return;
      toast(context, _e.isEmpty ? '${saved['number']} created' : 'Saved');
      Navigator.pop(context, saved);
    } catch (e) {
      setState(() {
        _busy = false;
        _error = apiError(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final kind = _isInvoice ? 'invoice' : 'proposal';
    return Scaffold(
      appBar: AppBar(
        title: Text(_e.isEmpty ? 'New $kind' : 'Edit ${_e['number']}'),
        actions: [TextButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving…' : 'Save', style: const TextStyle(fontWeight: FontWeight.w800)))],
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 40), children: [
        Row(children: [
          Expanded(
            child: SelectField<int>(
              label: 'Client',
              icon: Icons.person_outline_rounded,
              value: _client,
              items: [
                for (final c in _clients) MapEntry(intOf(c['id']), str(c['company']).isEmpty ? str(c['name']) : '${c['name']} · ${c['company']}'),
                if (_client != null && !_clients.any((c) => intOf(c['id']) == _client)) MapEntry(_client!, str(obj(_e['client_detail'])['name']).isEmpty ? 'Client #$_client' : str(obj(_e['client_detail'])['name'])),
              ],
              onChanged: (v) => setState(() => _client = v),
            ),
          ),
          const SizedBox(width: 8),
          IconButton.filledTonal(onPressed: _newClient, icon: const Icon(Icons.person_add_alt_1_rounded), tooltip: 'New client'),
        ]),
        const SizedBox(height: 12),
        TextField(controller: _title, decoration: field(context, 'Title', hint: 'e.g. Website development', icon: Icons.title_rounded)),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(child: DateField(label: 'Issue date', value: _issue, clearable: false, onChanged: (d) => setState(() => _issue = d))),
          const SizedBox(width: 10),
          Expanded(child: DateField(label: _isInvoice ? 'Due date' : 'Valid until', value: _due, onChanged: (d) => setState(() => _due = d))),
        ]),
        const SizedBox(height: 12),
        SelectField<String>(label: 'Currency', value: _currency, icon: Icons.currency_exchange_rounded, items: [for (final c in currencies) MapEntry(c, c)], onChanged: (v) => setState(() => _currency = v ?? 'PKR')),
        const SectionTitle('Items'),
        for (var i = 0; i < _items.length; i++)
          Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(12),
            decoration: cardDecoration(context),
            child: Column(children: [
              Row(children: [
                Expanded(child: TextField(controller: _items[i].description, decoration: field(context, 'Item ${i + 1}', hint: 'Description'))),
                if (_items.length > 1)
                  IconButton(
                    onPressed: () => setState(() {
                      _items.removeAt(i).dispose();
                    }),
                    icon: const Icon(Icons.remove_circle_outline_rounded),
                  ),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                SizedBox(width: 90, child: TextField(controller: _items[i].qty, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: field(context, 'Qty'))),
                const SizedBox(width: 10),
                Expanded(child: TextField(controller: _items[i].price, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: field(context, 'Price'))),
                const SizedBox(width: 10),
                SizedBox(width: 96, child: Text(number(_items[i].total), textAlign: TextAlign.right, style: const TextStyle(fontWeight: FontWeight.w700))),
              ]),
            ]),
          ),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: () => setState(() {
              final r = _ItemRow();
              _listen(r);
              _items.add(r);
            }),
            icon: const Icon(Icons.add_rounded),
            label: const Text('Add item'),
          ),
        ),
        const SizedBox(height: 8),
        Row(children: [
          Expanded(
            child: SelectField<String>(label: 'Discount', value: _discountType, items: const [MapEntry('amount', 'Amount'), MapEntry('percent', 'Percent %')], onChanged: (v) => setState(() => _discountType = v ?? 'amount')),
          ),
          const SizedBox(width: 10),
          Expanded(child: TextField(controller: _discount, onChanged: (_) => _refresh(), keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: field(context, 'Discount'))),
          const SizedBox(width: 10),
          Expanded(child: TextField(controller: _tax, onChanged: (_) => _refresh(), keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: field(context, 'Tax %'))),
        ]),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(color: Brand.orange.withAlpha(28), borderRadius: BorderRadius.circular(16)),
          child: Row(children: [
            Text('Total', style: TextStyle(color: scheme.onSurface, fontWeight: FontWeight.w700)),
            const Spacer(),
            Text(money(_total, _currency), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          ]),
        ),
        if (!_isInvoice) ...[
          const SectionTitle('Proposal text'),
          TextField(controller: _intro, minLines: 2, maxLines: 6, decoration: field(context, 'Introduction')),
          const SizedBox(height: 12),
          TextField(controller: _scope, minLines: 3, maxLines: 10, decoration: field(context, 'Scope of work')),
          const SizedBox(height: 12),
          TextField(controller: _timeline, minLines: 2, maxLines: 6, decoration: field(context, 'Timeline')),
        ],
        const SectionTitle('Notes & terms'),
        TextField(controller: _notes, minLines: 2, maxLines: 6, decoration: field(context, 'Notes for the client')),
        const SizedBox(height: 12),
        TextField(controller: _terms, minLines: 2, maxLines: 8, decoration: field(context, 'Terms')),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 14), child: Text(_error!, style: const TextStyle(color: Color(0xFFE5603F), fontWeight: FontWeight.w700))),
        const SizedBox(height: 20),
        SizedBox(
          height: 54,
          child: FilledButton(
            onPressed: _busy ? null : _save,
            style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
            child: Text(_busy ? 'Saving…' : (_e.isEmpty ? 'Create $kind' : 'Save changes'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          ),
        ),
      ]),
    );
  }
}

/// Small "new client" form used from the invoice editor.
class QuickClientForm extends StatefulWidget {
  const QuickClientForm({super.key});

  @override
  State<QuickClientForm> createState() => _QuickClientFormState();
}

class _QuickClientFormState extends State<QuickClientForm> {
  final _name = TextEditingController();
  final _company = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();
  bool _busy = false;
  String? _error;

  Future<void> _save() async {
    if (_name.text.trim().isEmpty) {
      setState(() => _error = 'Enter the client name.');
      return;
    }
    setState(() => _busy = true);
    try {
      final c = obj(await Api.post('staff/clients', {
        'name': _name.text.trim(),
        'company': _company.text.trim(),
        'phone': _phone.text.trim(),
        'email': _email.text.trim(),
      }));
      if (mounted) Navigator.pop(context, c);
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
      appBar: AppBar(title: const Text('New client')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        TextField(controller: _name, textCapitalization: TextCapitalization.words, decoration: field(context, 'Name *', icon: Icons.person_outline_rounded)),
        const SizedBox(height: 12),
        TextField(controller: _company, textCapitalization: TextCapitalization.words, decoration: field(context, 'Company', icon: Icons.business_rounded)),
        const SizedBox(height: 12),
        TextField(controller: _phone, keyboardType: TextInputType.phone, decoration: field(context, 'Phone / WhatsApp', hint: '+92 300 0000000', icon: Icons.phone_outlined)),
        const SizedBox(height: 12),
        TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: field(context, 'Email', icon: Icons.mail_outline_rounded)),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: Color(0xFFE5603F), fontWeight: FontWeight.w700))),
        const SizedBox(height: 20),
        SizedBox(
          height: 52,
          child: FilledButton(
            onPressed: _busy ? null : _save,
            style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
            child: const Text('Save client', style: TextStyle(fontWeight: FontWeight.w800)),
          ),
        ),
      ]),
    );
  }
}
