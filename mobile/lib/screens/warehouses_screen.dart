import 'package:flutter/material.dart';
import '../services/api_service.dart';

class WarehousesScreen extends StatefulWidget {
  const WarehousesScreen({super.key});

  @override
  State<WarehousesScreen> createState() => _WarehousesScreenState();
}

class _WarehousesScreenState extends State<WarehousesScreen> {
  List<dynamic> _warehouses = [];
  final _nameCtrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _addrCtrl = TextEditingController();
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await ApiService.request('GET', '/integrations/warehouses');
      if (mounted) setState(() => _warehouses = res['warehouses'] ?? []);
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _add() async {
    if (_nameCtrl.text.trim().isEmpty || _cityCtrl.text.trim().isEmpty) return;
    await ApiService.request('POST', '/integrations/warehouses', body: {
      'name': _nameCtrl.text.trim(),
      'city': _cityCtrl.text.trim(),
      'address': _addrCtrl.text.trim(),
    });
    _nameCtrl.clear();
    _cityCtrl.clear();
    _addrCtrl.clear();
    _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Warehouses'), backgroundColor: const Color(0xFF0F172A)),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Warehouse Name')),
                TextField(controller: _cityCtrl, decoration: const InputDecoration(labelText: 'City')),
                TextField(controller: _addrCtrl, decoration: const InputDecoration(labelText: 'Address')),
                const SizedBox(height: 10),
                FilledButton(onPressed: _add, child: const Text('+ Add Warehouse')),
                const SizedBox(height: 16),
                ..._warehouses.map(
                  (w) => Card(
                    color: const Color(0xFF0F172A),
                    child: ListTile(
                      title: Text(w['name'] ?? ''),
                      subtitle: Text('${w['city']} — ${w['address']}'),
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}
