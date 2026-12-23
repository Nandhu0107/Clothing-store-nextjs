-- Order numbers start at 10001 (shown to customers as #10001).
-- setval keeps any higher numbers already used.
SELECT setval(
  pg_get_serial_sequence('"order"', 'number'),
  GREATEST(10000, (SELECT COALESCE(MAX("number"), 0) FROM "order"))
);
