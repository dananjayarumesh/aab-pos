# Totals fixtures

`totals.json` holds carts with their expected totals. The PHP `App\Pos\TotalsCalculator` (tests/Unit/TotalsCalculatorTest.php), the till's TypeScript calculator and the back office's copy must all reproduce every cart exactly.

The expected values come from `generate_totals.py`, an independent reference implementation using exact fractions. Regenerate with:

```bash
python3 fixtures/generate_totals.py > fixtures/totals.json
```

## Rules

All amounts are integer cents (LKR). `R(x)` rounds a non-negative rational half-up to an integer. Quantities have 3 decimals.

1. `gross = R(unit_price × quantity)`
2. Line discount: percent → `R(gross × bps / 10000)`; fixed → `min(value, gross)`
3. `net = gross − line_discount`
4. Cart discount on `N = Σ net`: percent → `R(N × bps / 10000)`; fixed → `min(value, N)`
5. Allocate the cart discount over lines in proportion to `net`: each line gets `floor(cart × net / N)`. The remaining cents go one at a time to the lines with the largest fractional remainders (ties: earlier line first).
6. `taxable = net − allocation`
7. Taxes, with `S` = sum of inclusive rates (bps):
   - `base = R(taxable × 10000 / (10000 + S))`, the amount before tax.
   - Inclusive taxes total `taxable − base`. Each inclusive rate except the last gets `R(base × bps / 10000)`; the last gets the remainder.
   - Each exclusive rate gets `R(base × bps / 10000)` and is added on top.
   - `line_tax = inclusive total + Σ exclusive`; `line_total = taxable + Σ exclusive`
8. `subtotal = Σ gross`, `discount = Σ (line_discount + allocation)`, `tax = Σ line_tax`, `total = Σ line_total`
9. Service charge (dine-in, optional): `service = R(Σ base × rate_bps / 10000)`, where `base` is each line's pre-tax amount from rule 7 (so it is the same whether prices include tax or not). Each service-charge tax gets `R(service × bps / 10000)`, always added on top. `service_charge = service`, `tax += Σ service taxes`, `total += service + Σ service taxes`. Without a service charge, `service_charge = 0`.
10. If any payment is cash: `rounding = R100(total) − total`, where `R100` rounds half-up to a multiple of 100 (nearest LKR 1). Otherwise `rounding = 0`. Amount due = `total + rounding`.
