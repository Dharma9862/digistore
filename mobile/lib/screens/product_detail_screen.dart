import 'package:flutter/material.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/api_service.dart';

class ProductDetailScreen extends StatefulWidget {
  final String slug;
  const ProductDetailScreen({super.key, required this.slug});

  @override
  State<ProductDetailScreen> createState() => _ProductDetailScreenState();
}

class _ProductDetailScreenState extends State<ProductDetailScreen> {
  Map<String, dynamic>? _product;
  bool _loading = true;
  bool _buying = false;
  late Razorpay _razorpay;
  String? _pendingOrderId;

  @override
  void initState() {
    super.initState();
    _razorpay = Razorpay();
    _razorpay.on(Razorpay.EVENT_PAYMENT_SUCCESS, _onPaymentSuccess);
    _razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, _onPaymentError);
    _loadProduct();
  }

  @override
  void dispose() {
    _razorpay.clear();
    super.dispose();
  }

  Future<void> _loadProduct() async {
    try {
      final res = await ApiService.request('GET', '/products/${widget.slug}', auth: false);
      if (mounted) setState(() => _product = res['product']);
    } catch (_) {
      if (mounted) setState(() => _product = null);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _buyNow() async {
    if (_product == null) return;
    final token = await ApiService.getToken();
    if (token == null) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please sign in from the Account tab first.')),
      );
      return;
    }

    setState(() => _buying = true);
    try {
      final res = await ApiService.request(
        'POST',
        '/orders/create-razorpay-order',
        body: {'productIds': [_product!['id']]},
      );
      _pendingOrderId = res['order']['id'];
      final rzp = res['razorpay'] as Map<String, dynamic>;

      if ((rzp['keyId'] as String? ?? '').isEmpty) {
        // Dev fallback when Razorpay keys are not yet configured
        await ApiService.request('POST', '/orders/verify-payment', body: {
          'orderId': _pendingOrderId,
          'razorpayOrderId': rzp['orderId'],
          'razorpayPaymentId': 'pay_dev_${DateTime.now().millisecondsSinceEpoch}',
          'razorpaySignature': 'dev_sig',
        });
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Purchase completed! Open Library tab to download.')),
        );
        return;
      }

      _razorpay.open({
        'key': rzp['keyId'],
        'amount': rzp['amount'],
        'name': 'DigiMarket',
        'description': _product!['title'],
        'order_id': rzp['orderId'],
      });
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString())),
      );
    } finally {
      if (mounted) setState(() => _buying = false);
    }
  }

  Future<void> _onPaymentSuccess(PaymentSuccessResponse response) async {
    if (_pendingOrderId == null) return;
    await ApiService.request('POST', '/orders/verify-payment', body: {
      'orderId': _pendingOrderId,
      'razorpayOrderId': response.orderId ?? '',
      'razorpayPaymentId': response.paymentId ?? '',
      'razorpaySignature': response.signature ?? '',
    });
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Purchase complete! Check your Library tab.')),
    );
  }

  void _onPaymentError(PaymentFailureResponse response) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Payment failed: ${response.message ?? 'Cancelled'}')),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_product?['title'] ?? 'Product Details'),
        backgroundColor: const Color(0xFF0F172A),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _product == null
              ? const Center(child: Text('Product not found'))
              : SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (_product!['thumbnailUrl'] != null)
                        ClipRRect(
                          borderRadius: BorderRadius.circular(16),
                          child: Image.network(
                            _product!['thumbnailUrl'],
                            height: 210,
                            width: double.infinity,
                            fit: BoxFit.cover,
                          ),
                        ),
                      const SizedBox(height: 16),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            _product!['seller']?['storeName'] ?? '',
                            style: const TextStyle(color: Colors.white60, fontSize: 13),
                          ),
                          Chip(
                            label: Text(
                              '${_product!['licenseType'] ?? 'PERSONAL'} LICENSE',
                              style: const TextStyle(fontSize: 11),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        _product!['title'] ?? '',
                        style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        '₹${_product!['price']}',
                        style: const TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF818CF8),
                        ),
                      ),
                      const SizedBox(height: 16),
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: _buying ? null : _buyNow,
                          style: FilledButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                          ),
                          child: Text(_buying ? 'Processing...' : 'Buy Now with Razorpay'),
                        ),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton(
                              onPressed: () async {
                                final messenger = ScaffoldMessenger.of(context);
                                try {
                                  await ApiService.request('POST', '/cart/add', body: {
                                    'productId': _product!['id'],
                                    'quantity': 1,
                                  });
                                  messenger.showSnackBar(
                                    const SnackBar(content: Text('Added to cart!')),
                                  );
                                } catch (e) {
                                  messenger.showSnackBar(
                                    SnackBar(content: Text(e.toString())),
                                  );
                                }
                              },
                              child: const Text('+ Add to Cart'),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton(
                              onPressed: () async {
                                final messenger = ScaffoldMessenger.of(context);
                                try {
                                  final res = await ApiService.request(
                                    'POST',
                                    '/cart/wishlist/toggle',
                                    body: {'productId': _product!['id']},
                                  );
                                  messenger.showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        res['wishlisted'] == true
                                            ? 'Saved to wishlist ♥'
                                            : 'Removed from wishlist',
                                      ),
                                    ),
                                  );
                                } catch (e) {
                                  messenger.showSnackBar(
                                    SnackBar(content: Text(e.toString())),
                                  );
                                }
                              },
                              child: const Text('♥ Wishlist'),
                            ),
                          ),
                        ],
                      ),
                      if ((_product!['demoUrl'] as String? ?? '').isNotEmpty) ...[
                        const SizedBox(height: 10),
                        SizedBox(
                          width: double.infinity,
                          child: OutlinedButton(
                            onPressed: () => launchUrl(
                              Uri.parse(_product!['demoUrl']),
                              mode: LaunchMode.externalApplication,
                            ),
                            child: const Text('Live Preview'),
                          ),
                        ),
                      ],
                      const SizedBox(height: 20),
                      const Text(
                        'Description',
                        style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        _product!['description'] ?? '',
                        style: const TextStyle(color: Colors.white70, height: 1.5),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        'Version: v${_product!['version']} • File: ${_product!['fileName']}',
                        style: const TextStyle(color: Colors.white54, fontSize: 12),
                      ),
                    ],
                  ),
                ),
    );
  }
}
