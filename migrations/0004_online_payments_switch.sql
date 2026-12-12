-- Switch for online (card) payments. Off while the shop moves from Paystack to PayFast:
-- customers can only choose Cash in Person, and the storefront says online payment is coming back soon.
-- Turn it back on from the admin portal (Shop tab) once a payment provider is live.
INSERT OR IGNORE INTO shop_settings (key, value) VALUES ('online_payments_enabled', '0');
