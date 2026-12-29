import 'package:flutter/material.dart';
import '../services/api_service.dart';

class CompareScreen extends StatefulWidget {
  const CompareScreen({super.key});

  @override
  State<CompareScreen> createState() => _CompareScreenState();
}

class _CompareScreenState extends State<CompareScreen> {
  List<dynamic> _products = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await ApiService.request('GET', '/products?limit=4&sort=popular', auth: false);
      if (mounted) setState(() => _products = res['products'] ?? []);
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Compare Products'), backgroundColor: const Color(0xFF0F172A)),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _products.length,
              itemBuilder: (context, i) {
                final p = _products[i];
                return Card(
                  color: const Color(0xFF0F172A),
                  child: ListTile(
                    title: Text(p['title'] ?? ''),
                    subtitle: Text(
                      '₹${p['price']} • ${p['productType'] ?? 'DIGITAL'} • ★ ${p['ratingAvg'] ?? '0'} • ${p['licenseType'] ?? 'PERSONAL'}',
                    ),
                  ),
                );
              },
            ),
    );
  }
}
