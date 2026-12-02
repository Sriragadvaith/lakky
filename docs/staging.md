# Staging verification

Historical instructions for the retired storefront. The active private inventory workspace uses SQLite on this computer.

## Configure the authorized staging tenant

Provide the approved staging project reference and Supabase URL, the staging publishable key and service-role key, and the origin of a staging app or loopback app connected to that tenant. Put the application values in local ignored `.env.local` or the staging host’s secrets. Set `STORE_MODE=live` and point `SITE_URL` at that exact origin. The service-role key belongs only in the application’s server environment. [Application environment template](../.env.example)

Copy the staging test template to ignored `.env.staging.local`. Supply the publishable key, a test staff account listed in `admin_profiles`, and a separate confirmed shopper account with no staff role. Provide an active product ID and in-stock SKU reserved for QA, an authorized non-sensitive QA contact number, the expected shop WhatsApp number, and a QA address when delivery is enabled. Open the staging shop and set the approved WhatsApp number in its staff settings. Configure a valid `xerox` service and enable uploads in staging after the storage policy check. Set the staging JWT lifetime to 120 seconds or less for the expiry test. [Staging test environment template](../.env.staging.example)

Keep the credentials in secret storage and run the suite with an approved staging origin. The test configuration disables traces, screenshots, and video. Successful checkout fixtures are cancelled through the staff function to release stock. The document fixture is deleted through the staff API. Staging order and print-request metadata remain available to the staging owner for review. The WhatsApp check verifies the app-generated URL and message without opening a conversation or sending a message.

## Apply and inspect migrations

Use an authenticated Supabase CLI session with permission to manage **the named staging project**. Confirm the linked project, inspect its migration history, and take the approved backup or snapshot before applying changes. Run `supabase db push --linked --dry-run` first and confirm that the listed migrations belong to this repository. Apply the approved pending migrations with `supabase db push --linked`. [Supabase migration workflow](https://supabase.com/docs/guides/deployment/database-migrations)

`202612010003_quote_guard.sql` must run after the base checkout function. The next migration checks each unit price and the delivery fee in the same transaction as the stock reservation. It also adds a restrictive policy to the private print bucket. The older total-only function remains callable by the service role so an earlier application build can be restored if needed.

## Run the checks

```text
npm run test:staging
```

The staging suite covers browser login, logout, session persistence, protected routes and an optional real expired session. It also checks shopper and anonymous database permissions, the pickup and configured delivery quotes, signed PDF downloads, expiry, rejection of invalid or oversized files, and deletion. If valid file uploads are unavailable, the storefront keeps the in-store printing request available.

For device verification, use accelerated desktop Safari on a Mac for the live canvas, iPhone Safari and Android Chrome for the mobile poster and forms, and 4G or a constrained device for startup measurements. Use a device with WhatsApp installed and the authorized staging order to verify opening its compose screen. Keep the message unsent.
