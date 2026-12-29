import 'package:flutter/material.dart';
import 'screens/account_screen.dart';
import 'screens/admin_screen.dart';
import 'screens/library_screen.dart';
import 'screens/seller_studio_screen.dart';
import 'screens/store_screen.dart';
import 'services/api_service.dart';

void main() {
  runApp(const DigiMarketApp());
}

class DigiMarketApp extends StatelessWidget {
  const DigiMarketApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'DigiMarket',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        brightness: Brightness.dark,
        colorSchemeSeed: const Color(0xFF4F46E5),
        scaffoldBackgroundColor: const Color(0xFF020617),
      ),
      home: const MainShell(),
    );
  }
}

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;
  String _role = 'USER';

  @override
  void initState() {
    super.initState();
    _refreshRole();
  }

  Future<void> _refreshRole() async {
    final user = await ApiService.getCachedUser();
    if (mounted) {
      setState(() {
        _role = (user?['role'] as String?) ?? 'USER';
        _index = 0;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isSellerOrAdmin = _role == 'SELLER' || _role == 'ADMIN';
    final isAdmin = _role == 'ADMIN';

    final pages = <Widget>[
      const StoreScreen(),
      const LibraryScreen(),
      if (isSellerOrAdmin) const SellerStudioScreen(),
      if (isAdmin) const AdminScreen(),
      AccountScreen(onAuthChanged: _refreshRole),
    ];

    final destinations = <NavigationDestination>[
      const NavigationDestination(icon: Icon(Icons.storefront_outlined), label: 'Store'),
      const NavigationDestination(icon: Icon(Icons.download_outlined), label: 'Library'),
      if (isSellerOrAdmin)
        const NavigationDestination(
          icon: Icon(Icons.dashboard_customize_outlined),
          label: 'Seller Admin',
        ),
      if (isAdmin)
        const NavigationDestination(
          icon: Icon(Icons.admin_panel_settings_outlined),
          label: 'Owner Admin',
        ),
      const NavigationDestination(icon: Icon(Icons.person_outline), label: 'Account'),
    ];

    final safeIndex = _index >= pages.length ? 0 : _index;

    return Scaffold(
      body: pages[safeIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: safeIndex,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: destinations,
      ),
    );
  }
}
