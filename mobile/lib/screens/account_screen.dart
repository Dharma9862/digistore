import 'package:flutter/material.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../services/api_service.dart';
import 'support_screen.dart';

class AccountScreen extends StatefulWidget {
  final VoidCallback onAuthChanged;
  const AccountScreen({super.key, required this.onAuthChanged});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _storeCtrl = TextEditingController();
  bool _isRegister = false;
  bool _becomeSeller = false;
  bool _acceptedTerms = false;
  bool _loading = false;
  Map<String, dynamic>? _user;

  @override
  void initState() {
    super.initState();
    _loadUser();
  }

  Future<void> _loadUser() async {
    final cached = await ApiService.getCachedUser();
    if (mounted) setState(() => _user = cached);
  }

  Future<void> _submitEmailAuth() async {
    if (!_acceptedTerms) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Please accept the Terms & Conditions and Privacy Policy.'),
        ),
      );
      return;
    }
    setState(() => _loading = true);
    try {
      final path = _isRegister ? '/auth/register' : '/auth/login';
      final body = _isRegister
          ? {
              'name': _nameCtrl.text.trim(),
              'email': _emailCtrl.text.trim(),
              'password': _passCtrl.text,
              'becomeSeller': _becomeSeller,
              if (_becomeSeller) 'storeName': _storeCtrl.text.trim(),
            }
          : {
              'email': _emailCtrl.text.trim(),
              'password': _passCtrl.text,
            };

      final res = await ApiService.request('POST', path, body: body, auth: false);
      await ApiService.saveSession(res['accessToken'], res['refreshToken'], res['user']);
      if (mounted) setState(() => _user = res['user']);
      widget.onAuthChanged();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loginWithGoogle() async {
    try {
      final googleSignIn = GoogleSignIn(
        scopes: ['email', 'profile'],
        serverClientId: kGoogleServerClientId.isEmpty ? null : kGoogleServerClientId,
      );
      final account = await googleSignIn.signIn();
      if (account == null) return;
      final auth = await account.authentication;
      if (auth.idToken == null) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Google Sign-In is currently unavailable. Please sign in with email.'),
          ),
        );
        return;
      }

      final res = await ApiService.request(
        'POST',
        '/auth/google',
        body: {'idToken': auth.idToken},
        auth: false,
      );
      await ApiService.saveSession(res['accessToken'], res['refreshToken'], res['user']);
      if (mounted) setState(() => _user = res['user']);
      widget.onAuthChanged();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Google error: $e')));
    }
  }

  Future<void> _logout() async {
    await ApiService.clearSession();
    await GoogleSignIn().signOut();
    if (mounted) setState(() => _user = null);
    widget.onAuthChanged();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Account'), backgroundColor: const Color(0xFF0F172A)),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: _user != null
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Card(
                    color: const Color(0xFF0F172A),
                    child: ListTile(
                      leading: const CircleAvatar(child: Icon(Icons.person)),
                      title: Text(_user!['name'] ?? ''),
                      subtitle: Text('${_user!['email']} • ${_user!['role']}'),
                    ),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.tonal(
                      onPressed: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute(builder: (_) => const SupportScreen()),
                        );
                      },
                      child: const Text('Notifications & Support Tickets'),
                    ),
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton(onPressed: _logout, child: const Text('Sign Out')),
                  ),
                ],
              )
            : Column(
                children: [
                  SegmentedButton<bool>(
                    segments: const [
                      ButtonSegment(value: false, label: Text('Sign In')),
                      ButtonSegment(value: true, label: Text('Create Account')),
                    ],
                    selected: {_isRegister},
                    onSelectionChanged: (s) => setState(() => _isRegister = s.first),
                  ),
                  const SizedBox(height: 16),
                  if (_isRegister)
                    TextField(
                      controller: _nameCtrl,
                      decoration: const InputDecoration(labelText: 'Full Name'),
                    ),
                  TextField(
                    controller: _emailCtrl,
                    decoration: const InputDecoration(labelText: 'Email Address'),
                  ),
                  TextField(
                    controller: _passCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'Password'),
                  ),
                  if (_isRegister) ...[
                    CheckboxListTile(
                      value: _becomeSeller,
                      onChanged: (v) => setState(() => _becomeSeller = v ?? false),
                      title: const Text('Register as a Creator / Seller'),
                      contentPadding: EdgeInsets.zero,
                    ),
                    if (_becomeSeller)
                      TextField(
                        controller: _storeCtrl,
                        decoration: const InputDecoration(labelText: 'Store Name'),
                      ),
                  ],
                  CheckboxListTile(
                    value: _acceptedTerms,
                    onChanged: (v) => setState(() => _acceptedTerms = v ?? false),
                    title: const Text(
                      'I agree to the Terms & Conditions and Privacy Policy',
                      style: TextStyle(fontSize: 13),
                    ),
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _loading ? null : _submitEmailAuth,
                      child: Text(_loading
                          ? 'Please wait...'
                          : _isRegister
                              ? 'Create Account'
                              : 'Sign In'),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text('or', style: TextStyle(color: Colors.white54)),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      onPressed: _loginWithGoogle,
                      icon: const Icon(Icons.g_mobiledata, size: 24),
                      label: const Text('Continue with Google'),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
