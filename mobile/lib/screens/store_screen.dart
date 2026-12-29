import 'package:flutter/material.dart';
import '../services/api_service.dart';
import 'compare_screen.dart';
import 'product_detail_screen.dart';

class StoreScreen extends StatefulWidget {
  const StoreScreen({super.key});

  @override
  State<StoreScreen> createState() => _StoreScreenState();
}

class _StoreScreenState extends State<StoreScreen> {
  final _searchCtrl = TextEditingController();
  List<dynamic> _products = [];
  List<dynamic> _categories = [];
  String _selectedCategory = '';
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadInitial();
  }

  Future<void> _loadInitial() async {
    try {
      final catRes = await ApiService.request('GET', '/products/categories', auth: false);
      if (mounted) setState(() => _categories = catRes['categories'] ?? []);
    } catch (_) {}
    await _fetchProducts();
  }

  Future<void> _fetchProducts() async {
    setState(() => _loading = true);
    try {
      final query = <String>[];
      if (_selectedCategory.isNotEmpty) query.add('category=$_selectedCategory');
      if (_searchCtrl.text.trim().isNotEmpty) {
        query.add('q=${Uri.encodeQueryComponent(_searchCtrl.text.trim())}');
      }
      final suffix = query.isEmpty ? '' : '?${query.join('&')}';
      final res = await ApiService.request('GET', '/products$suffix', auth: false);
      if (mounted) setState(() => _products = res['products'] ?? []);
    } catch (_) {
      if (mounted) setState(() => _products = []);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('DigiMarket', style: TextStyle(fontWeight: FontWeight.bold)),
        backgroundColor: const Color(0xFF0F172A),
        actions: [
          IconButton(
            icon: const Icon(Icons.compare_arrows),
            tooltip: 'Compare Products',
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const CompareScreen()),
            ),
          ),
          IconButton(
            icon: const Icon(Icons.auto_awesome),
            tooltip: 'AI Shopping Assistant',
            onPressed: () async {
              final qCtrl = TextEditingController();
              String reply = '';
              await showDialog(
                context: context,
                builder: (ctx) => StatefulBuilder(
                  builder: (ctx, setDlgState) => AlertDialog(
                    title: const Text('✨ AI Shopping Assistant'),
                    content: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        TextField(
                          controller: qCtrl,
                          decoration: const InputDecoration(
                            hintText: 'Ask for product recommendations...',
                          ),
                        ),
                        if (reply.isNotEmpty) ...[
                          const SizedBox(height: 12),
                          Text(reply, style: const TextStyle(fontSize: 12)),
                        ],
                      ],
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(ctx),
                        child: const Text('Close'),
                      ),
                      FilledButton(
                        onPressed: () async {
                          if (qCtrl.text.trim().isEmpty) return;
                          try {
                            final res = await ApiService.request(
                              'POST',
                              '/ai/buyer-assistant',
                              body: {'question': qCtrl.text.trim()},
                              auth: false,
                            );
                            setDlgState(() => reply = res['text'] ?? '');
                          } catch (e) {
                            setDlgState(() => reply = e.toString());
                          }
                        },
                        child: const Text('Ask AI'),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: TextField(
              controller: _searchCtrl,
              onSubmitted: (_) => _fetchProducts(),
              decoration: InputDecoration(
                hintText: 'Search templates, UI kits, eBooks...',
                prefixIcon: const Icon(Icons.search),
                suffixIcon: IconButton(
                  icon: const Icon(Icons.arrow_forward),
                  onPressed: _fetchProducts,
                ),
                filled: true,
                fillColor: const Color(0xFF0F172A),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide.none,
                ),
              ),
            ),
          ),
          SizedBox(
            height: 44,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: const Text('All'),
                    selected: _selectedCategory.isEmpty,
                    onSelected: (_) {
                      setState(() => _selectedCategory = '');
                      _fetchProducts();
                    },
                  ),
                ),
                ..._categories.map((c) {
                  final slug = c['slug'] as String;
                  return Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(c['name'] ?? ''),
                      selected: _selectedCategory == slug,
                      onSelected: (_) {
                        setState(() => _selectedCategory = slug);
                        _fetchProducts();
                      },
                    ),
                  );
                }),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : RefreshIndicator(
                    onRefresh: _fetchProducts,
                    child: _products.isEmpty
                        ? ListView(
                            children: const [
                              SizedBox(height: 100),
                              Center(child: Text('No digital products found.')),
                            ],
                          )
                        : ListView.builder(
                            padding: const EdgeInsets.all(16),
                            itemCount: _products.length,
                            itemBuilder: (context, i) {
                              final p = _products[i];
                              final seller = p['seller'] ?? {};
                              final isOwner = seller['isPlatformOwner'] == true;
                              return Card(
                                color: const Color(0xFF0F172A),
                                margin: const EdgeInsets.only(bottom: 16),
                                clipBehavior: Clip.antiAlias,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(16),
                                ),
                                child: InkWell(
                                  onTap: () {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) => ProductDetailScreen(slug: p['slug']),
                                      ),
                                    );
                                  },
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      if (p['thumbnailUrl'] != null)
                                        Image.network(
                                          p['thumbnailUrl'],
                                          height: 175,
                                          width: double.infinity,
                                          fit: BoxFit.cover,
                                        ),
                                      Padding(
                                        padding: const EdgeInsets.all(16),
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                              children: [
                                                Row(
                                                  children: [
                                                    Text(
                                                      seller['storeName'] ?? '',
                                                      style: const TextStyle(
                                                        color: Colors.white60,
                                                        fontSize: 12,
                                                      ),
                                                    ),
                                                    if (isOwner) ...[
                                                      const SizedBox(width: 6),
                                                      Container(
                                                        padding: const EdgeInsets.symmetric(
                                                          horizontal: 6,
                                                          vertical: 2,
                                                        ),
                                                        decoration: BoxDecoration(
                                                          color: const Color(0x3310B981),
                                                          borderRadius: BorderRadius.circular(6),
                                                        ),
                                                        child: const Text(
                                                          'Official',
                                                          style: TextStyle(
                                                            color: Color(0xFF6EE7B7),
                                                            fontSize: 10,
                                                            fontWeight: FontWeight.bold,
                                                          ),
                                                        ),
                                                      ),
                                                    ],
                                                  ],
                                                ),
                                                Text(
                                                  '★ ${double.tryParse('${p['ratingAvg']}')?.toStringAsFixed(1) ?? '0.0'}',
                                                  style: const TextStyle(
                                                    color: Colors.amber,
                                                    fontSize: 12,
                                                  ),
                                                ),
                                              ],
                                            ),
                                            const SizedBox(height: 6),
                                            Text(
                                              p['title'] ?? '',
                                              style: const TextStyle(
                                                fontSize: 17,
                                                fontWeight: FontWeight.bold,
                                              ),
                                            ),
                                            const SizedBox(height: 4),
                                            Text(
                                              p['shortDescription'] ?? '',
                                              maxLines: 2,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                color: Colors.white70,
                                                fontSize: 13,
                                              ),
                                            ),
                                            const SizedBox(height: 12),
                                            Row(
                                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                              children: [
                                                Text(
                                                  '₹${p['price']}',
                                                  style: const TextStyle(
                                                    fontSize: 18,
                                                    fontWeight: FontWeight.bold,
                                                    color: Color(0xFF818CF8),
                                                  ),
                                                ),
                                                const Text(
                                                  'View Details →',
                                                  style: TextStyle(
                                                    color: Color(0xFF818CF8),
                                                    fontWeight: FontWeight.w600,
                                                    fontSize: 13,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            },
                          ),
                  ),
          ),
        ],
      ),
    );
  }
}
