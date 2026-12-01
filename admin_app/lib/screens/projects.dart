import 'package:flutter/material.dart';

import '../api.dart';
import '../format.dart';
import '../session.dart';
import '../theme.dart';
import '../widgets.dart';

const projectStatuses = [
  MapEntry('planning', 'Planning'),
  MapEntry('active', 'In progress'),
  MapEntry('review', 'In review'),
  MapEntry('hold', 'On hold'),
  MapEntry('done', 'Completed'),
];
const taskStatuses = [MapEntry('todo', 'To do'), MapEntry('doing', 'In progress'), MapEntry('done', 'Done')];
const priorities = [MapEntry('low', 'Low'), MapEntry('normal', 'Normal'), MapEntry('high', 'High')];

/// "Work" tab: projects and my tasks.
class WorkScreen extends StatelessWidget {
  const WorkScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final s = Session.instance;
    final showProjects = s.can('projects');
    final showTasks = s.can('tasks');
    final tabs = [if (showProjects) const Tab(text: 'Projects'), if (showTasks) const Tab(text: 'My tasks')];
    return DefaultTabController(
      length: tabs.length,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Work'),
          bottom: TabBar(tabs: tabs, indicatorColor: Brand.orange, labelStyle: const TextStyle(fontWeight: FontWeight.w800)),
        ),
        body: TabBarView(children: [
          if (showProjects) const ProjectsList(),
          if (showTasks) const TasksList(mine: true),
        ]),
      ),
    );
  }
}

class ProjectsList extends StatefulWidget {
  const ProjectsList({super.key});

  @override
  State<ProjectsList> createState() => _ProjectsListState();
}

class _ProjectsListState extends State<ProjectsList> with AutomaticKeepAliveClientMixin {
  final _loader = GlobalKey<LoaderState<List<Json>>>();
  String _status = 'open';

  @override
  bool get wantKeepAlive => true;

  Future<List<Json>> _load() async {
    final all = listOf(await Api.get('staff/projects', {'status': _status == 'open' ? 'all' : _status}));
    return _status == 'open' ? all.where((p) => p['status'] != 'done').toList() : all;
  }

  Future<void> _new() async {
    final p = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => const ProjectForm()));
    if (p != null) _loader.currentState?.reload();
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return Scaffold(
      floatingActionButton: Session.instance.can('projects', write: true)
          ? FloatingActionButton(onPressed: _new, backgroundColor: Brand.orange, foregroundColor: Brand.ink, child: const Icon(Icons.add_rounded))
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
          child: FilterChips(
            options: const [MapEntry('open', 'Open'), MapEntry('all', 'All'), ...projectStatuses],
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
            load: _load,
            builder: (context, list, reload) {
              if (list.isEmpty) {
                return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [EmptyBox(icon: Icons.rocket_launch_outlined, title: 'No projects here')]);
              }
              return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
                Panel(children: [for (final p in list) ProjectTile(project: p, onReturn: reload)]),
              ]);
            },
          ),
        ),
      ]),
    );
  }
}

class ProjectTile extends StatelessWidget {
  const ProjectTile({super.key, required this.project, this.onReturn});
  final Json project;
  final VoidCallback? onReturn;

  @override
  Widget build(BuildContext context) {
    final p = project;
    final progress = (numOf(p['progress']) / 100).clamp(0, 1).toDouble();
    final counts = obj(p['task_counts']);
    final total = intOf(counts['todo']) + intOf(counts['doing']) + intOf(counts['done']);
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      onTap: () async {
        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ProjectDetail(id: intOf(p['id']))));
        onReturn?.call();
      },
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(str(p['title']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15))),
            StatusChip(str(p['status'])),
          ]),
          const SizedBox(height: 4),
          Text([str(p['client_name']), if (str(p['due_date']).isNotEmpty) 'Due ${date(p['due_date'])}'].where((e) => e.isNotEmpty).join(' · '),
              style: TextStyle(color: scheme.onSurfaceVariant, fontSize: 13)),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(99),
                child: LinearProgressIndicator(value: progress, minHeight: 7, color: Brand.orange, backgroundColor: scheme.outline),
              ),
            ),
            const SizedBox(width: 10),
            Text('${(progress * 100).round()}% · $total tasks', style: TextStyle(color: scheme.onSurfaceVariant, fontSize: 12, fontWeight: FontWeight.w700)),
          ]),
        ]),
      ),
    );
  }
}

class ProjectDetail extends StatefulWidget {
  const ProjectDetail({super.key, required this.id});
  final int id;

  @override
  State<ProjectDetail> createState() => _ProjectDetailState();
}

class _ProjectDetailState extends State<ProjectDetail> {
  final _loader = GlobalKey<LoaderState<List<dynamic>>>();
  Json _p = {};

  Future<List<dynamic>> _load() async {
    final r = await Future.wait([
      Api.get('staff/projects/${widget.id}'),
      Api.get('staff/tasks', {'project': '${widget.id}'}),
      Session.instance.can('tasks') ? Api.get('staff/projects/${widget.id}/updates') : Future.value(<dynamic>[]),
    ]);
    if (mounted) setState(() => _p = obj(r[0]));
    return r;
  }

  void _reload() => _loader.currentState?.reload();

  Future<void> _setStatus() async {
    final v = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final st in projectStatuses)
            ListTile(
              leading: Icon(st.key == _p['status'] ? Icons.radio_button_checked : Icons.radio_button_off, color: Brand.orange),
              title: Text(st.value),
              onTap: () => Navigator.pop(c, st.key),
            ),
        ]),
      ),
    );
    if (v == null || v == _p['status']) return;
    if (await run(context, () => Api.patch('staff/projects/${widget.id}', {'status': v}), success: 'Status: ${statusLabel(v)}')) _reload();
  }

  Future<void> _addTask() async {
    final t = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => TaskForm(projectId: widget.id)));
    if (t != null) _reload();
  }

  Future<void> _addUpdate() async {
    final ctrl = TextEditingController();
    var visible = true;
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, setLocal) => AlertDialog(
          title: const Text('Post an update'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: ctrl, autofocus: true, minLines: 3, maxLines: 6, decoration: field(c, 'What happened?')),
            SwitchListTile(contentPadding: EdgeInsets.zero, value: visible, onChanged: (v) => setLocal(() => visible = v), title: const Text('Client can see it')),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Post')),
          ],
        ),
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return;
    if (await run(context, () => Api.post('staff/projects/${widget.id}/updates', {'text': ctrl.text.trim(), 'visible_to_client': visible}), success: 'Update posted')) _reload();
  }

  Future<void> _edit() async {
    final p = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => ProjectForm(existing: _p)));
    if (p != null) _reload();
  }

  Future<void> _delete() async {
    if (!await confirm(context, 'Delete project?', '${_p['title']} and all its tasks will be deleted.', yes: 'Delete', danger: true)) return;
    if (await run(context, () => Api.delete('staff/projects/${widget.id}'), success: 'Project deleted') && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final s = Session.instance;
    final write = s.can('projects', write: true);
    return Scaffold(
      appBar: AppBar(
        title: Text(str(_p['title']).isEmpty ? 'Project' : str(_p['title'])),
        actions: [
          if (write && _p.isNotEmpty)
            IconButton(
              icon: const Icon(Icons.more_vert_rounded),
              onPressed: () => actionSheet(context, [
                SheetAction(Icons.edit_outlined, 'Edit project', _edit),
                SheetAction(Icons.flag_outlined, 'Change status', _setStatus),
                SheetAction(Icons.delete_outline_rounded, 'Delete project', _delete, danger: true),
              ]),
            ),
        ],
      ),
      floatingActionButton: s.can('tasks', write: true)
          ? FloatingActionButton.extended(onPressed: _addTask, backgroundColor: Brand.orange, foregroundColor: Brand.ink, icon: const Icon(Icons.add_task_rounded), label: const Text('Task'))
          : null,
      body: Loader<List<dynamic>>(
        key: _loader,
        load: _load,
        builder: (context, r, reload) {
          final p = obj(r[0]);
          final tasks = listOf(r[1]);
          final updates = listOf(r[2]);
          final scheme = Theme.of(context).colorScheme;
          final progress = (numOf(p['progress']) / 100).clamp(0, 1).toDouble();
          final members = listOf(p['members_detail']);
          return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: cardDecoration(context),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(str(p['client_name']), style: TextStyle(color: scheme.onSurfaceVariant, fontWeight: FontWeight.w600))),
                  InkWell(onTap: write ? _setStatus : null, child: StatusChip(str(p['status']))),
                ]),
                const SizedBox(height: 6),
                Text(str(p['title']), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                if (str(p['description']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(str(p['description']))),
                const SizedBox(height: 16),
                Row(children: [
                  Expanded(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(value: progress, minHeight: 9, color: Brand.orange, backgroundColor: scheme.outline),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Text('${(progress * 100).round()}%', style: const TextStyle(fontWeight: FontWeight.w800)),
                ]),
              ]),
            ),
            const SectionTitle('Details'),
            Panel(children: [
              InfoRow('Start', date(p['start_date'])),
              InfoRow('Due', date(p['due_date'])),
              InfoRow('Manager', str(obj(p['manager_detail'])['name'])),
              InfoRow('Team', members.map((m) => str(m['name'])).join(', ')),
              InfoRow('Client sees it', boolOf(p['visible_to_client']) ? 'Yes' : 'No'),
            ]),
            SectionTitle('Tasks (${tasks.length})', action: s.can('tasks', write: true) ? 'Add' : null, onAction: _addTask),
            if (tasks.isEmpty)
              Panel(children: [Padding(padding: const EdgeInsets.all(16), child: Text('No tasks yet.', style: TextStyle(color: scheme.onSurfaceVariant)))])
            else
              Panel(children: [for (final t in tasks) TaskTile(task: t, onChanged: reload, showProject: false)]),
            if (s.can('tasks')) ...[
              SectionTitle('Updates', action: s.can('tasks', write: true) ? 'Post' : null, onAction: _addUpdate),
              if (updates.isEmpty)
                Panel(children: [Padding(padding: const EdgeInsets.all(16), child: Text('No updates yet.', style: TextStyle(color: scheme.onSurfaceVariant)))])
              else
                Panel(children: [
                  for (final u in updates)
                    ListTile(
                      title: Text(str(u['text'])),
                      subtitle: Text('${str(u['author_name'])} · ${ago(u['created_at'])}${boolOf(u['visible_to_client']) ? ' · client can see' : ''}'),
                    ),
                ]),
            ],
          ]);
        },
      ),
    );
  }
}

class TaskTile extends StatelessWidget {
  const TaskTile({super.key, required this.task, this.onChanged, this.showProject = true});
  final Json task;
  final VoidCallback? onChanged;
  final bool showProject;

  @override
  Widget build(BuildContext context) {
    final t = task;
    final status = str(t['status']);
    final done = status == 'done';
    final scheme = Theme.of(context).colorScheme;
    final overdue = !done && parseDate(t['due_date']) != null && parseDate(t['due_date'])!.isBefore(DateTime.now().subtract(const Duration(days: 1)));
    final sub = [
      if (showProject) str(t['project_title']),
      str(obj(t['assignee_detail'])['name']),
      if (str(t['due_date']).isNotEmpty) 'Due ${date(t['due_date'])}',
    ].where((e) => e.isNotEmpty).join(' · ');
    final canWrite = Session.instance.can('tasks', write: true);
    return ListTile(
      leading: IconButton(
        icon: Icon(done ? Icons.check_circle_rounded : (status == 'doing' ? Icons.timelapse_rounded : Icons.radio_button_unchecked_rounded),
            color: done ? const Color(0xFF3FAE64) : (status == 'doing' ? toneColor(Tone.info, Theme.of(context).brightness) : scheme.onSurfaceVariant)),
        onPressed: !canWrite
            ? null
            : () async {
                final next = status == 'todo' ? 'doing' : (status == 'doing' ? 'done' : 'todo');
                if (await run(context, () => Api.patch('staff/tasks/${t['id']}', {'status': next}), success: statusLabel(next))) onChanged?.call();
              },
      ),
      title: Text(str(t['title']),
          style: TextStyle(fontWeight: FontWeight.w700, decoration: done ? TextDecoration.lineThrough : null, color: done ? scheme.onSurfaceVariant : null)),
      subtitle: sub.isEmpty ? null : Text(sub, style: TextStyle(color: overdue ? toneColor(Tone.bad, Theme.of(context).brightness) : null)),
      trailing: str(t['priority']) == 'high' ? const StatusChip('high') : null,
      onTap: () async {
        final changed = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => TaskForm(projectId: intOf(t['project']), existing: t)));
        if (changed != null) onChanged?.call();
      },
    );
  }
}

class TasksList extends StatefulWidget {
  const TasksList({super.key, this.mine = true});
  final bool mine;

  @override
  State<TasksList> createState() => _TasksListState();
}

class _TasksListState extends State<TasksList> with AutomaticKeepAliveClientMixin {
  final _loader = GlobalKey<LoaderState<List<Json>>>();
  String _status = 'open';

  @override
  bool get wantKeepAlive => true;

  Future<List<Json>> _load() async {
    final list = listOf(await Api.get('staff/tasks', {
      if (widget.mine) 'mine': '1',
      if (_status != 'open' && _status != 'all') 'status': _status,
    }));
    return _status == 'open' ? list.where((t) => t['status'] != 'done').toList() : list;
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
        child: FilterChips(
          options: const [MapEntry('open', 'Open'), ...taskStatuses, MapEntry('all', 'All')],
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
          load: _load,
          builder: (context, list, reload) {
            if (list.isEmpty) {
              return ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [EmptyBox(icon: Icons.task_alt_rounded, title: 'No tasks here', text: 'Tap the circle on a task to move it: To do → In progress → Done.')]);
            }
            return ListView(padding: listPadding, physics: const AlwaysScrollableScrollPhysics(), children: [
              Panel(children: [for (final t in list) TaskTile(task: t, onChanged: reload)]),
            ]);
          },
        ),
      ),
    ]);
  }
}

class MyTasksScreen extends StatelessWidget {
  const MyTasksScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('My tasks')), body: const TasksList(mine: true));
}

// ======================================================================= forms
class ProjectForm extends StatefulWidget {
  const ProjectForm({super.key, this.existing});
  final Json? existing;

  @override
  State<ProjectForm> createState() => _ProjectFormState();
}

class _ProjectFormState extends State<ProjectForm> {
  late final Json _e = widget.existing ?? {};
  late final _title = TextEditingController(text: str(_e['title']));
  late final _description = TextEditingController(text: str(_e['description']));
  late int? _client = _e.isEmpty ? null : intOf(_e['client']);
  late int? _manager = _e['manager'] == null ? null : intOf(_e['manager']);
  late String _status = str(_e['status']).isEmpty ? 'planning' : str(_e['status']);
  late DateTime? _start = _e.isEmpty ? DateTime.now() : parseDate(_e['start_date']);
  late DateTime? _due = parseDate(_e['due_date']);
  late bool _visible = _e.isEmpty ? true : boolOf(_e['visible_to_client']);
  late final Set<int> _members = {for (final m in (_e['members'] is List ? _e['members'] as List : const [])) intOf(m)};
  List<Json> _clients = [];
  List<Json> _people = [];
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Api.get('staff/clients').then((v) {
      if (mounted) setState(() => _clients = listOf(v));
    }).catchError((_) {});
    Api.get('staff/people').then((v) {
      if (mounted) setState(() => _people = listOf(v));
    }).catchError((_) {});
  }

  Future<void> _save() async {
    if (_title.text.trim().isEmpty || _client == null) {
      setState(() => _error = 'Enter a title and choose the client.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final body = {
      'title': _title.text.trim(),
      'description': _description.text.trim(),
      'client': _client,
      'manager': _manager,
      'members': _members.toList(),
      'status': _status,
      'start_date': _start == null ? null : apiDate(_start!),
      'due_date': _due == null ? null : apiDate(_due!),
      'visible_to_client': _visible,
    };
    try {
      final p = obj(_e.isEmpty ? await Api.post('staff/projects', body) : await Api.patch('staff/projects/${_e['id']}', body));
      if (!mounted) return;
      toast(context, 'Project saved');
      Navigator.pop(context, p);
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
        title: Text(_e.isEmpty ? 'New project' : 'Edit project'),
        actions: [TextButton(onPressed: _busy ? null : _save, child: const Text('Save', style: TextStyle(fontWeight: FontWeight.w800)))],
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 40), children: [
        TextField(controller: _title, decoration: field(context, 'Project title *', icon: Icons.rocket_launch_outlined)),
        const SizedBox(height: 12),
        SelectField<int>(
          label: 'Client *',
          icon: Icons.person_outline_rounded,
          value: _client,
          items: [
            for (final c in _clients) MapEntry(intOf(c['id']), str(c['company']).isEmpty ? str(c['name']) : '${c['name']} · ${c['company']}'),
            if (_client != null && !_clients.any((c) => intOf(c['id']) == _client)) MapEntry(_client!, str(_e['client_name']).isEmpty ? 'Client #$_client' : str(_e['client_name'])),
          ],
          onChanged: (v) => setState(() => _client = v),
        ),
        const SizedBox(height: 12),
        SelectField<String>(label: 'Status', value: _status, icon: Icons.flag_outlined, items: projectStatuses, onChanged: (v) => setState(() => _status = v ?? _status)),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(child: DateField(label: 'Start', value: _start, onChanged: (d) => setState(() => _start = d))),
          const SizedBox(width: 10),
          Expanded(child: DateField(label: 'Due', value: _due, onChanged: (d) => setState(() => _due = d))),
        ]),
        const SizedBox(height: 12),
        SelectField<int>(
          label: 'Manager',
          icon: Icons.badge_outlined,
          value: _manager,
          items: [for (final p in _people) MapEntry(intOf(p['id']), str(p['name']))],
          onChanged: (v) => setState(() => _manager = v),
        ),
        const SizedBox(height: 12),
        TextField(controller: _description, minLines: 3, maxLines: 8, decoration: field(context, 'Description')),
        if (_people.isNotEmpty) ...[
          const SectionTitle('Team members'),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final p in _people)
              FilterChip(
                label: Text(str(p['name'])),
                selected: _members.contains(intOf(p['id'])),
                onSelected: (on) => setState(() => on ? _members.add(intOf(p['id'])) : _members.remove(intOf(p['id']))),
              ),
          ]),
        ],
        const SizedBox(height: 8),
        SwitchListTile(contentPadding: EdgeInsets.zero, value: _visible, onChanged: (v) => setState(() => _visible = v), title: const Text('Show in client portal')),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Color(0xFFE5603F), fontWeight: FontWeight.w700))),
        const SizedBox(height: 16),
        SizedBox(
          height: 52,
          child: FilledButton(
            onPressed: _busy ? null : _save,
            style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
            child: Text(_busy ? 'Saving…' : 'Save project', style: const TextStyle(fontWeight: FontWeight.w800)),
          ),
        ),
      ]),
    );
  }
}

class TaskForm extends StatefulWidget {
  const TaskForm({super.key, required this.projectId, this.existing});
  final int projectId;
  final Json? existing;

  @override
  State<TaskForm> createState() => _TaskFormState();
}

class _TaskFormState extends State<TaskForm> {
  late final Json _e = widget.existing ?? {};
  late final _title = TextEditingController(text: str(_e['title']));
  late final _description = TextEditingController(text: str(_e['description']));
  late int? _assignee = _e['assignee'] == null ? null : intOf(_e['assignee']);
  late String _status = str(_e['status']).isEmpty ? 'todo' : str(_e['status']);
  late String _priority = str(_e['priority']).isEmpty ? 'normal' : str(_e['priority']);
  late DateTime? _due = parseDate(_e['due_date']);
  late bool _visible = _e.isEmpty ? true : boolOf(_e['visible_to_client']);
  List<Json> _people = [];
  bool _busy = false;
  String? _error;

  bool get _canWrite => Session.instance.can('tasks', write: true);

  @override
  void initState() {
    super.initState();
    Api.get('staff/people').then((v) {
      if (mounted) setState(() => _people = listOf(v));
    }).catchError((_) {});
  }

  Future<void> _save() async {
    if (_title.text.trim().isEmpty) {
      setState(() => _error = 'Enter the task title.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final body = {
      'project': widget.projectId,
      'title': _title.text.trim(),
      'description': _description.text.trim(),
      'assignee': _assignee,
      'status': _status,
      'priority': _priority,
      'due_date': _due == null ? null : apiDate(_due!),
      'visible_to_client': _visible,
    };
    try {
      final t = obj(_e.isEmpty ? await Api.post('staff/tasks', body) : await Api.patch('staff/tasks/${_e['id']}', body));
      if (!mounted) return;
      toast(context, 'Task saved');
      Navigator.pop(context, t);
    } catch (e) {
      setState(() {
        _busy = false;
        _error = apiError(e);
      });
    }
  }

  Future<void> _delete() async {
    if (!await confirm(context, 'Delete task?', str(_e['title']), yes: 'Delete', danger: true)) return;
    if (await run(context, () => Api.delete('staff/tasks/${_e['id']}'), success: 'Task deleted') && mounted) Navigator.pop(context, <String, dynamic>{'deleted': true});
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_e.isEmpty ? 'New task' : 'Task'),
        actions: [
          if (_e.isNotEmpty && _canWrite) IconButton(onPressed: _delete, icon: const Icon(Icons.delete_outline_rounded)),
          if (_canWrite) TextButton(onPressed: _busy ? null : _save, child: const Text('Save', style: TextStyle(fontWeight: FontWeight.w800))),
        ],
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 40), children: [
        if (str(_e['project_title']).isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(str(_e['project_title']), style: const TextStyle(color: Brand.orange, fontWeight: FontWeight.w800))),
        TextField(controller: _title, enabled: _canWrite, decoration: field(context, 'Task *', icon: Icons.task_alt_rounded)),
        const SizedBox(height: 12),
        SelectField<String>(label: 'Status', value: _status, icon: Icons.flag_outlined, items: taskStatuses, onChanged: (v) => setState(() => _status = v ?? _status)),
        const SizedBox(height: 12),
        SelectField<String>(label: 'Priority', value: _priority, icon: Icons.priority_high_rounded, items: priorities, onChanged: (v) => setState(() => _priority = v ?? _priority)),
        const SizedBox(height: 12),
        SelectField<int>(
          label: 'Assigned to',
          icon: Icons.person_outline_rounded,
          value: _assignee,
          items: [
            for (final p in _people) MapEntry(intOf(p['id']), str(p['name'])),
            if (_assignee != null && !_people.any((p) => intOf(p['id']) == _assignee)) MapEntry(_assignee!, str(obj(_e['assignee_detail'])['name']).isEmpty ? 'Person #$_assignee' : str(obj(_e['assignee_detail'])['name'])),
          ],
          onChanged: (v) => setState(() => _assignee = v),
        ),
        const SizedBox(height: 12),
        DateField(label: 'Due date', value: _due, onChanged: (d) => setState(() => _due = d)),
        const SizedBox(height: 12),
        TextField(controller: _description, enabled: _canWrite, minLines: 3, maxLines: 8, decoration: field(context, 'Details')),
        SwitchListTile(contentPadding: EdgeInsets.zero, value: _visible, onChanged: _canWrite ? (v) => setState(() => _visible = v) : null, title: const Text('Client can see this task')),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: Color(0xFFE5603F), fontWeight: FontWeight.w700))),
        if (_canWrite) ...[
          const SizedBox(height: 16),
          SizedBox(
            height: 52,
            child: FilledButton(
              onPressed: _busy ? null : _save,
              style: FilledButton.styleFrom(backgroundColor: Brand.orange, foregroundColor: Brand.ink),
              child: Text(_busy ? 'Saving…' : 'Save task', style: const TextStyle(fontWeight: FontWeight.w800)),
            ),
          ),
        ],
      ]),
    );
  }
}
