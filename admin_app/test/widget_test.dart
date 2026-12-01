import 'package:flutter_test/flutter_test.dart';
import 'package:xeonnet_admin/format.dart';

void main() {
  test('money and number formatting', () {
    expect(number(1234567), '1,234,567');
    expect(number('2500.50'), '2,500.50');
    expect(money('74000.00', 'PKR'), 'PKR 74,000');
    expect(compact(1250000), '1.25M');
  });

  test('dates', () {
    expect(date('2026-12-01'), '1 Dec 2026');
    expect(apiDate(DateTime(2026, 3, 9)), '2026-03-09');
    expect(initials('Muhammad Adnan'), 'MA');
  });

  test('status labels', () {
    expect(statusLabel('partial'), 'Part paid');
    expect(statusTone('overdue'), Tone.bad);
  });
}
