import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/api_service.dart';

class LibraryScreen extends StatefulWidget {
  const LibraryScreen({super.key});

  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> {
  List<dynamic> _orders = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadLibrary();
  }

  Future<void> _loadLibrary() async {
    setState(() => _loading = true);
    final token = await ApiService.getToken();
    if (token == null) {
      if (mounted) setState(() => _loading = false);
      return;
    }
    try {
      final res = await ApiService.request('GET', '/orders/my-library');
      if (mounted) setState(() => _orders = res['orders'] ?? []);
    } catch (_) {
      if (mounted) setState(() => _orders = []);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _downloadItem(String itemId) async {
    try {
      final res = await ApiService.request('GET', '/orders/items/$itemId/download');
      final url = res['downloadUrl'] as String;
      await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      _loadLibrary();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Library'), backgroundColor: const Color(0xFF0F172A)),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadLibrary,
              child: _orders.isEmpty
                  ? ListView(
                      children: const [
                        SizedBox(height: 120),
                        Center(child: Text('Sign in & purchase products to download them here.')),
                      ],
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(16),
                      itemCount: _orders.length,
                      itemBuilder: (context, i) {
                        final order = _orders[i];
                        final items = (order['items'] as List<dynamic>?) ?? [];
                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 6),
                              child: Text(
                                'Order #${order['orderNumber']} • ₹${order['totalAmount']}',
                                style: const TextStyle(color: Colors.white54, fontSize: 12),
                              ),
                            ),
                            ...items.map((item) {
                              return Card(
                                color: const Color(0xFF0F172A),
                                child: ListTile(
                                  title: Text(item['product']['title'] ?? ''),
                                  subtitle: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'License: ${item['licenseKey']}',
                                        style: const TextStyle(
                                          color: Color(0xFF818CF8),
                                          fontSize: 12,
                                        ),
                                      ),
                                      Text(
                                        'Downloads: ${item['downloadCount']}/${item['maxDownloads']}',
                                        style: const TextStyle(color: Colors.white54, fontSize: 11),
                                      ),
                                    ],
                                  ),
                                  trailing: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      IconButton(
                                        icon: const Icon(Icons.copy, size: 18),
                                        onPressed: () {
                                          Clipboard.setData(
                                            ClipboardData(text: item['licenseKey'] ?? ''),
                                          );
                                          ScaffoldMessenger.of(context).showSnackBar(
                                            const SnackBar(content: Text('License key copied')),
                                          );
                                        },
                                      ),
                                      IconButton(
                                        icon: const Icon(Icons.download_rounded),
                                        onPressed: () => _downloadItem(item['id']),
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            }),
                          ],
                        );
                      },
                    ),
            ),
    );
  }
}
