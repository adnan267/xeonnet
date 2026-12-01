import 'package:flutter/material.dart';

import '../session.dart';
import 'clients.dart';
import 'dashboard.dart';
import 'documents.dart';
import 'more.dart';
import 'projects.dart';

class _Tab {
  const _Tab(this.label, this.icon, this.selectedIcon, this.page);
  final String label;
  final IconData icon;
  final IconData selectedIcon;
  final Widget page;
}

/// Bottom navigation. Tabs appear only when the staff member's role allows them.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  static void goTo(BuildContext context, String label) => context.findAncestorStateOfType<_HomeShellState>()?.select(label);

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  List<_Tab> get _tabs {
    final s = Session.instance;
    return [
      const _Tab('Home', Icons.space_dashboard_outlined, Icons.space_dashboard_rounded, DashboardScreen()),
      if (s.can('documents')) const _Tab('Billing', Icons.receipt_long_outlined, Icons.receipt_long_rounded, DocumentsScreen()),
      if (s.can('clients')) const _Tab('Clients', Icons.people_outline_rounded, Icons.people_rounded, ClientsScreen()),
      if (s.can('projects') || s.can('tasks')) const _Tab('Work', Icons.view_kanban_outlined, Icons.view_kanban_rounded, WorkScreen()),
      const _Tab('More', Icons.grid_view_outlined, Icons.grid_view_rounded, MoreScreen()),
    ];
  }

  void select(String label) {
    final i = _tabs.indexWhere((t) => t.label == label);
    if (i >= 0) setState(() => _index = i);
  }

  @override
  Widget build(BuildContext context) {
    final tabs = _tabs;
    if (_index >= tabs.length) _index = 0;
    return Scaffold(
      body: IndexedStack(index: _index, children: [for (final t in tabs) t.page]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: [
          for (final t in tabs) NavigationDestination(icon: Icon(t.icon), selectedIcon: Icon(t.selectedIcon), label: t.label),
        ],
      ),
    );
  }
}
