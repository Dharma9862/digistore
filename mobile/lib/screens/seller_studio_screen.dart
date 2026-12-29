import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../services/api_service.dart';
import 'warehouses_screen.dart';

class SellerStudioScreen extends StatefulWidget {
  const SellerStudioScreen({super.key});

  @override
  State<SellerStudioScreen> createState() => _SellerStudioScreenState();
}

class _SellerStudioScreenState extends State<SellerStudioScreen> {
  Map<String, dynamic>? _dash;
  List<dynamic> _myProducts = [];
  bool _loading = true;

  final _titleCtrl = TextEditingController();
  final _shortCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _priceCtrl = TextEditingController(text: '499');
  final _thumbCtrl = TextEditingController(
    text: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=900&auto=format&fit=crop',
  );
  final _upiCtrl = TextEditingController();
  final _payoutAmtCtrl = TextEditingController(text: '500');
  final _stockCtrl = TextEditingController(text: '25');
  final _shippingCtrl = TextEditingController(text: 'Ships within 2-3 business days');
  String _productType = 'DIGITAL';
  String? _pickedFilePath;
  String? _pickedFileName;
  String _aiProvider = 'auto';
  bool _aiLoading = false;
  String _copilotWorkflow = 'pricing_strategy';
  String _copilotOutput = '';
  bool _copilotLoading = false;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    try {
      final dash = await ApiService.request('GET', '/seller/dashboard');
      final mine = await ApiService.request('GET', '/products/seller/mine');
      if (mounted) {
        setState(() {
          _dash = dash;
          _myProducts = mine['products'] ?? [];
          _upiCtrl.text = dash['seller']?['upiId'] ?? '';
        });
      }
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _generateAiCopy() async {
    if (_titleCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a product title first')),
      );
      return;
    }
    setState(() => _aiLoading = true);
    try {
      final res = await ApiService.request('POST', '/ai/generate-listing', body: {
        'title': _titleCtrl.text.trim(),
        'provider': _aiProvider,
      });
      setState(() {
        _shortCtrl.text = res['shortDescription'] ?? '';
        _descCtrl.text = res['description'] ?? '';
      });
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _aiLoading = false);
    }
  }

  Future<void> _runCopilot() async {
    if (_titleCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a product title first')),
      );
      return;
    }
    setState(() => _copilotLoading = true);
    try {
      final res = await ApiService.request('POST', '/ai/seller-workflow', body: {
        'workflow': _copilotWorkflow,
        'title': _titleCtrl.text.trim(),
        'provider': _aiProvider,
      });
      if (mounted) setState(() => _copilotOutput = res['output'] ?? '');
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _copilotLoading = false);
    }
  }

  Future<void> _pickFile() async {
    final result = await FilePicker.platform.pickFiles();
    if (result != null && result.files.single.path != null) {
      setState(() {
        _pickedFilePath = result.files.single.path;
        _pickedFileName = result.files.single.name;
      });
    }
  }

  Future<void> _subscribePhysical(String plan) async {
    try {
      final res = await ApiService.request(
        'POST',
        '/seller/subscription/create-order',
        body: {'plan': plan},
      );
      await ApiService.request('POST', '/seller/subscription/verify', body: {
        'subscriptionId': res['subscription']['id'],
        'razorpayOrderId': res['razorpay']['orderId'],
        'razorpayPaymentId': 'sub_pay_${DateTime.now().millisecondsSinceEpoch}',
        'razorpaySignature': 'dev_sig',
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Physical Seller ($plan) subscription activated!')),
      );
      _loadData();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> _uploadProduct() async {
    if (_productType == 'DIGITAL' && _pickedFilePath == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please select a digital product file first')),
      );
      return;
    }
    try {
      await ApiService.uploadProduct(
        title: _titleCtrl.text.trim(),
        shortDescription: _shortCtrl.text.trim(),
        description: _descCtrl.text.trim(),
        price: _priceCtrl.text.trim(),
        thumbnailUrl: _thumbCtrl.text.trim(),
        productType: _productType,
        stockQuantity: _productType == 'PHYSICAL' ? _stockCtrl.text.trim() : null,
        shippingInfo: _productType == 'PHYSICAL' ? _shippingCtrl.text.trim() : null,
        filePath: _productType == 'DIGITAL' ? _pickedFilePath : null,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Product uploaded successfully!')),
      );
      _titleCtrl.clear();
      _shortCtrl.clear();
      _descCtrl.clear();
      setState(() {
        _pickedFilePath = null;
        _pickedFileName = null;
      });
      _loadData();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> _requestPayout() async {
    try {
      await ApiService.request('PUT', '/seller/payout-settings', body: {
        'payoutMethod': 'UPI',
        'upiId': _upiCtrl.text.trim(),
      });
      await ApiService.request('POST', '/seller/payouts/request', body: {
        'amount': num.tryParse(_payoutAmtCtrl.text.trim()) ?? 0,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Payout requested!')),
      );
      _loadData();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final seller = _dash?['seller'] ?? {};
    final stats = _dash?['stats'] ?? {};

    return Scaffold(
      appBar: AppBar(
        title: const Text('Seller Studio'),
        backgroundColor: const Color(0xFF0F172A),
        actions: [
          IconButton(
            icon: const Icon(Icons.warehouse_outlined),
            tooltip: 'Warehouses',
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const WarehousesScreen()),
            ),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadData,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Row(
                    children: [
                      _statCard('Available', '₹${seller['availableBalance'] ?? '0'}'),
                      const SizedBox(width: 8),
                      _statCard('Earned', '₹${seller['totalEarned'] ?? '0'}'),
                      const SizedBox(width: 8),
                      _statCard('Sales', '${stats['totalSales'] ?? 0}'),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Card(
                    color: const Color(0xFF1E1B4B),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Physical Selling Subscription',
                            style: TextStyle(fontWeight: FontWeight.bold),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            seller['isPlatformOwner'] == true ||
                                    seller['physicalSubscriptionActive'] == true
                                ? 'Active — you can list both Digital & Physical products.'
                                : 'Subscribe to unlock selling physical products.',
                            style: const TextStyle(fontSize: 12, color: Colors.white70),
                          ),
                          if (seller['isPlatformOwner'] != true &&
                              seller['physicalSubscriptionActive'] != true) ...[
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                FilledButton(
                                  onPressed: () => _subscribePhysical('MONTHLY'),
                                  child: const Text('Monthly ₹499'),
                                ),
                                const SizedBox(width: 8),
                                OutlinedButton(
                                  onPressed: () => _subscribePhysical('YEARLY'),
                                  child: const Text('Yearly ₹4,999'),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 20),
                  Card(
                    color: const Color(0xFF0F172A),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text(
                                'Upload Digital Product',
                                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                              ),
                              Row(
                                children: [
                                  DropdownButton<String>(
                                    value: _aiProvider,
                                    underline: const SizedBox(),
                                    items: const [
                                      DropdownMenuItem(value: 'auto', child: Text('AI: Auto')),
                                      DropdownMenuItem(value: 'gemini', child: Text('Gemini')),
                                      DropdownMenuItem(value: 'openai', child: Text('ChatGPT')),
                                    ],
                                    onChanged: (v) => setState(() => _aiProvider = v ?? 'auto'),
                                  ),
                                  TextButton(
                                    onPressed: _aiLoading ? null : _generateAiCopy,
                                    child: Text(_aiLoading ? 'Writing...' : '✨ AI Write'),
                                  ),
                                ],
                              ),
                            ],
                          ),
                          TextField(
                            controller: _titleCtrl,
                            decoration: const InputDecoration(labelText: 'Product Title'),
                          ),
                          TextField(
                            controller: _shortCtrl,
                            decoration: const InputDecoration(labelText: 'Short Summary'),
                          ),
                          TextField(
                            controller: _descCtrl,
                            maxLines: 3,
                            decoration: const InputDecoration(labelText: 'Full Description'),
                          ),
                          TextField(
                            controller: _priceCtrl,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(labelText: 'Price (INR)'),
                          ),
                          const SizedBox(height: 12),
                          SegmentedButton<String>(
                            segments: const [
                              ButtonSegment(value: 'DIGITAL', label: Text('Digital')),
                              ButtonSegment(value: 'PHYSICAL', label: Text('Physical')),
                            ],
                            selected: {_productType},
                            onSelectionChanged: (s) => setState(() => _productType = s.first),
                          ),
                          const SizedBox(height: 12),
                          if (_productType == 'PHYSICAL') ...[
                            TextField(
                              controller: _stockCtrl,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(labelText: 'Stock Quantity'),
                            ),
                            TextField(
                              controller: _shippingCtrl,
                              decoration: const InputDecoration(labelText: 'Shipping Info'),
                            ),
                          ] else
                            OutlinedButton.icon(
                              onPressed: _pickFile,
                              icon: const Icon(Icons.attach_file),
                              label: Text(_pickedFileName ?? 'Select ZIP / PDF File'),
                            ),
                          const SizedBox(height: 12),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              onPressed: _uploadProduct,
                              child: const Text('Publish Product'),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Card(
                    color: const Color(0xFF0F172A),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            '✨ AI Seller Copilot',
                            style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                          ),
                          DropdownButton<String>(
                            value: _copilotWorkflow,
                            isExpanded: true,
                            items: const [
                              DropdownMenuItem(
                                value: 'pricing_strategy',
                                child: Text('Pricing & Discount Strategy'),
                              ),
                              DropdownMenuItem(
                                value: 'category_and_tags',
                                child: Text('Category & SEO Tags'),
                              ),
                              DropdownMenuItem(
                                value: 'launch_marketing',
                                child: Text('Launch Marketing Copy'),
                              ),
                              DropdownMenuItem(
                                value: 'buyer_support_reply',
                                child: Text('Draft Buyer Support Reply'),
                              ),
                            ],
                            onChanged: (v) => setState(() => _copilotWorkflow = v ?? 'pricing_strategy'),
                          ),
                          const SizedBox(height: 8),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              onPressed: _copilotLoading ? null : _runCopilot,
                              child: Text(_copilotLoading ? 'Generating...' : 'Run AI Workflow'),
                            ),
                          ),
                          if (_copilotOutput.isNotEmpty) ...[
                            const SizedBox(height: 12),
                            Text(
                              _copilotOutput,
                              style: const TextStyle(fontSize: 12, color: Colors.white70),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Card(
                    color: const Color(0xFF0F172A),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Request UPI Payout',
                            style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                          ),
                          TextField(
                            controller: _upiCtrl,
                            decoration: const InputDecoration(labelText: 'UPI ID (e.g., name@okicici)'),
                          ),
                          TextField(
                            controller: _payoutAmtCtrl,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(labelText: 'Amount (min ₹100)'),
                          ),
                          const SizedBox(height: 12),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              onPressed: _requestPayout,
                              child: const Text('Request Payout'),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Your Listed Products',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  ..._myProducts.map(
                    (p) => Card(
                      color: const Color(0xFF0F172A),
                      child: ListTile(
                        title: Text(p['title'] ?? ''),
                        subtitle: Text('₹${p['price']} • ${p['status']}'),
                      ),
                    ),
                  ),
                ],
              ),
            ),
    );
  }

  Widget _statCard(String label, String value) {
    return Expanded(
      child: Card(
        color: const Color(0xFF0F172A),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: const TextStyle(color: Colors.white60, fontSize: 11)),
              const SizedBox(height: 4),
              Text(value, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            ],
          ),
        ),
      ),
    );
  }
}
