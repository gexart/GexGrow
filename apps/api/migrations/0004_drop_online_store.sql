-- The Online Store module was dropped from GexGrow (owner decision); hide it from pricing, sign-up and admin lists.
UPDATE modules SET is_active = 0 WHERE code = 'ecommerce';
