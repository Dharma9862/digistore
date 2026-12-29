import 'package:flutter/material.dart';
import '../services/api_service.dart';

class SupportScreen extends StatefulWidget {
  const SupportScreen({super.key});

  @override
  State<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends State<SupportScreen> {
  List<dynamic> _notifications = [];
  List<dynamic> _tickets = [];
  final _subjCtrl = TextEditingController();
  final _msgCtrl = TextEditingController();
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    try {
      final nRes = await ApiService.request('GET', '/notifications');
      final tRes = await ApiService.request('GET', '/tickets');
      if (mounted) {
        setState(() {
          _notifications = nRes['notifications'] ?? [];
          _tickets = tRes['tickets'] ?? [];
        });
      }
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _createTicket() async {
    if (_subjCtrl.text.trim().isEmpty || _msgCtrl.text.trim().isEmpty) return;
    await ApiService.request('POST', '/tickets', body: {
      'subject': _subjCtrl.text.trim(),
      'message': _msgCtrl.text.trim(),
    });
    _subjCtrl.clear();
    _msgCtrl.clear();
    _loadData();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications & Support'),
        backgroundColor: const Color(0xFF0F172A),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadData,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  const Text(
                    'Notifications',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  if (_notifications.isEmpty)
                    const Text('No notifications yet.', style: TextStyle(color: Colors.white54))
                  else
                    ..._notifications.map(
                      (n) => Card(
                        color: const Color(0xFF0F172A),
                        child: ListTile(
                          title: Text(n['title'] ?? ''),
                          subtitle: Text(n['body'] ?? ''),
                        ),
                      ),
                    ),
                  const SizedBox(height: 20),
                  const Text(
                    'Open Support Ticket',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  TextField(
                    controller: _subjCtrl,
                    decoration: const InputDecoration(labelText: 'Subject'),
                  ),
                  TextField(
                    controller: _msgCtrl,
                    decoration: const InputDecoration(labelText: 'Message'),
                  ),
                  const SizedBox(height: 10),
                  FilledButton(onPressed: _createTicket, child: const Text('Submit Ticket')),
                  const SizedBox(height: 16),
                  ..._tickets.map(
                    (t) => Card(
                      color: const Color(0xFF0F172A),
                      child: ListTile(
                        title: Text(t['subject'] ?? ''),
                        subtitle: Text('Status: ${t['status']}'),
                      ),
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
