import 'package:flutter/material.dart';
import '../services/api_service.dart';

class AdminScreen extends StatefulWidget {
  const AdminScreen({super.key});

  @override
  State<AdminScreen> createState() => _AdminScreenState();
}

class _AdminScreenState extends State<AdminScreen> with SingleTickerProviderStateMixin {
  late TabController _tabs;
  Map<String, dynamic>? _stats;
  List<dynamic> _products = [];
  List<dynamic> _payouts = [];
  List<dynamic> _users = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 4, vsync: this);
    _loadAdmin();
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _loadAdmin() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        ApiService.request('GET', '/admin/overview'),
        ApiService.request('GET', '/admin/products'),
        ApiService.request('GET', '/admin/payouts'),
        ApiService.request('GET', '/admin/users'),
      ]);
      if (mounted) {
        setState(() {
          _stats = results[0]['stats'];
          _products = results[1]['products'] ?? [];
          _payouts = results[2]['payouts'] ?? [];
          _users = results[3]['users'] ?? [];
        });
      }
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _updateProduct(String id, Map<String, dynamic> body) async {
    await ApiService.request('PATCH', '/admin/products/$id', body: body);
    _loadAdmin();
  }

  Future<void> _processPayout(String id, String status) async {
    await ApiService.request('PATCH', '/admin/payouts/$id', body: {
      'status': status,
      if (status == 'COMPLETED') 'transactionRef': 'APP-TXN-${DateTime.now().millisecondsSinceEpoch}',
    });
    _loadAdmin();
  }

  Future<void> _toggleUserActive(String id, bool current) async {
    await ApiService.request('PATCH', '/admin/users/$id', body: {'isActive': !current});
    _loadAdmin();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Admin Console'),
        backgroundColor: const Color(0xFF0F172A),
        bottom: TabBar(
          controller: _tabs,
          isScrollable: true,
          tabs: const [
            Tab(text: 'Overview'),
            Tab(text: 'Products'),
            Tab(text: 'Payouts'),
            Tab(text: 'Users'),
          ],
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : TabBarView(
              controller: _tabs,
              children: [
                // Overview
                ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    _kpiTile('Gross Revenue', '₹${_stats?['grossRevenue'] ?? 0}'),
                    _kpiTile('Platform Commission', '₹${_stats?['platformCommissionEarned'] ?? 0}'),
                    _kpiTile('Paid Orders', '${_stats?['paidOrdersCount'] ?? 0}'),
                    _kpiTile('Pending Products', '${_stats?['pendingProducts'] ?? 0}'),
                    _kpiTile('Pending Payouts', '${_stats?['pendingPayouts'] ?? 0}'),
                    _kpiTile('Total Users / Sellers', '${_stats?['totalUsers'] ?? 0} / ${_stats?['totalSellers'] ?? 0}'),
                  ],
                ),
                // Products
                ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: _products.length,
                  itemBuilder: (context, i) {
                    final p = _products[i];
                    return Card(
                      color: const Color(0xFF0F172A),
                      child: ListTile(
                        title: Text(p['title'] ?? ''),
                        subtitle: Text('${p['seller']?['storeName'] ?? ''} • ₹${p['price']} • ${p['status']}'),
                        trailing: PopupMenuButton<String>(
                          onSelected: (val) {
                            if (val == 'APPROVE') _updateProduct(p['id'], {'status': 'APPROVED'});
                            if (val == 'REJECT') _updateProduct(p['id'], {'status': 'REJECTED'});
                            if (val == 'FEATURE') {
                              _updateProduct(p['id'], {'isFeatured': !(p['isFeatured'] == true)});
                            }
                          },
                          itemBuilder: (_) => [
                            const PopupMenuItem(value: 'APPROVE', child: Text('Approve')),
                            const PopupMenuItem(value: 'REJECT', child: Text('Reject')),
                            PopupMenuItem(
                              value: 'FEATURE',
                              child: Text(p['isFeatured'] == true ? 'Unfeature' : 'Feature'),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
                // Payouts
                ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: _payouts.length,
                  itemBuilder: (context, i) {
                    final py = _payouts[i];
                    return Card(
                      color: const Color(0xFF0F172A),
                      child: ListTile(
                        title: Text('${py['seller']?['storeName'] ?? ''} — ₹${py['amount']}'),
                        subtitle: Text('${py['payoutMethod']} • ${py['status']}'),
                        trailing: py['status'] == 'REQUESTED'
                            ? Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  IconButton(
                                    icon: const Icon(Icons.check_circle, color: Colors.green),
                                    onPressed: () => _processPayout(py['id'], 'COMPLETED'),
                                  ),
                                  IconButton(
                                    icon: const Icon(Icons.cancel, color: Colors.red),
                                    onPressed: () => _processPayout(py['id'], 'REJECTED'),
                                  ),
                                ],
                              )
                            : null,
                      ),
                    );
                  },
                ),
                // Users
                ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: _users.length,
                  itemBuilder: (context, i) {
                    final u = _users[i];
                    final isActive = u['isActive'] == true;
                    return Card(
                      color: const Color(0xFF0F172A),
                      child: ListTile(
                        title: Text('${u['name']} (${u['role']})'),
                        subtitle: Text(u['email'] ?? ''),
                        trailing: u['role'] != 'ADMIN'
                            ? TextButton(
                                onPressed: () => _toggleUserActive(u['id'], isActive),
                                child: Text(isActive ? 'Suspend' : 'Activate'),
                              )
                            : null,
                      ),
                    );
                  },
                ),
              ],
            ),
    );
  }

  Widget _kpiTile(String title, String value) {
    return Card(
      color: const Color(0xFF0F172A),
      child: ListTile(
        title: Text(title, style: const TextStyle(color: Colors.white70, fontSize: 13)),
        trailing: Text(value, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
      ),
    );
  }
}
