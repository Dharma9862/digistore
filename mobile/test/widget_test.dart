import 'package:flutter_test/flutter_test.dart';
import 'package:digimarket_app/main.dart';

void main() {
  testWidgets('DigiMarket app renders Store navigation', (WidgetTester tester) async {
    await tester.pumpWidget(const DigiMarketApp());
    expect(find.text('DigiMarket'), findsOneWidget);
  });
}
