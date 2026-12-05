DROP INDEX IF EXISTS commerce_payment_order_unique;

CREATE UNIQUE INDEX commerce_payment_order_unique ON payments (reference_id)
  WHERE application IN ('marketplace', 'restaurant', 'hospitality')
    AND reference_type = 'order';
