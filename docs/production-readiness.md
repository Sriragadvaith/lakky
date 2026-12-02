# Production readiness

Historical report for the retired storefront. The active application is the private local inventory workspace.

The local production build is verified in demo mode. Launch readiness still depends on the hosted staging checks, approval of the showroom assets and physical-device verification. No migrations were applied to a hosted database. No WhatsApp messages were sent and nothing was deployed.

## Production build and automated checks

| Check | Result |
| --- | --- |
| `npm run build -- --webpack` | Passed with Next.js 16.4.6. Used Webpack after build-cache locking in the OneDrive workspace. |
| `npm run typecheck` | Passed. |
| `npm run lint` | Passed. |
| `npm test` | 13 passed, including all four migrations run in embedded PostgreSQL. |
| `npm audit` | 0 reported dependency vulnerabilities. |

## Desktop and mobile browsers

The Playwright cross-browser suite passed all 18 checks against `next start` at 1440 × 900 and 390 × 844 in Chromium, Firefox and WebKit. It exercised search, product variants, the cart, pickup checkout, print pricing, service requests and staff dashboard access. The suite also verifies that search works with JavaScript disabled and that private forms stay disabled until they can handle submissions. The WebKit run caught early-input failures in search and the printing calculator. Both were fixed and retested.

The full Chromium suite passed all 31 checks against the production build. At each desktop and mobile viewport, it opened 65 non-product routes and all 127 product pages, exercised every active pack and submitted every active service form. It checked image loads, broken links, horizontal overflow, cart and staff workflows and six viewport widths. Axe reported no WCAG A or AA violations on the tested layouts.

## 3D canvas and loading performance

The homepage uses an interactive Three.js showroom with seven keyboard-accessible links, a detailed copier, a finite paper animation and pause controls. All three desktop engines rendered the scene and returned to the poster after a forced model-load failure. Mobile viewports and the reduced-motion test used the poster. Browsers loaded the model and texture only after the 3D control was activated.

| Asset | Transfer size |
| --- | ---: |
| Gzip GLB | 405,785 bytes |
| Packaging texture | 285,590 bytes |
| Desktop WebP poster | 154,440 bytes |
| Mobile WebP poster | 45,990 bytes |

From activation to a visible canvas, the local run measured 2.45 seconds in Chromium, 8.24 seconds in Firefox and 4.50 seconds in WebKit. These measurements used headless desktop engines on the development machine. The Chromium mobile run with throttled 4G and 4× CPU slowdown measured an LCP of 1.51 seconds and a cumulative layout-shift score of 0.073. Field performance and hardware acceleration need physical-device checks.

The poster and live scene depict original illustrative products and equipment. The live model remains visibly stylized. The source and licensing list identifies the branded packaging and verified equipment references still needed for a faithful reproduction. [Asset sources and licensing](assets.md)

[Desktop live canvas](../qa/showroom-chromium-desktop-live.png) · [Desktop poster](../qa/showroom-chromium-desktop-poster.png) · [Mobile poster](../qa/showroom-chromium-mobile-poster.png)

## Hosted authentication

`npm run test:staging` stopped at configuration validation before any remote calls. Hosted sign-in, sign-out, session persistence, expiry and staff-route authorization remain open. Supply the authorized staging app origin and Supabase project reference and URL, its publishable key, a confirmed staff test account in `admin_profiles`, and a separate confirmed shopper test account. Configure the service-role key in the application server’s secrets. For the expiry test, use a staging JWT lifetime of 120 seconds or less. [Staging configuration](staging.md)

## Database permissions and checkout migration

Embedded PostgreSQL ran the existing checkout migration and the follow-up migration. It verified role restrictions, rejection and rollback on stale unit prices, delivery fees and totals, stock reservations and idempotency. The follow-up checks the complete quote within the stock transaction. Hosted migration history, server permissions and checkout remain open. Supply CLI or database migration access to the named staging project, a backup or snapshot, and an active stocked QA product and SKU. [Staging migration procedure](staging.md)

## Private document uploads

The application now requires a private bucket, the expected file limit and MIME types, and an active restrictive Storage policy before offering or accepting attachments. In-store printing requests continue to work when attachment controls are unavailable. SQL integration verified the restrictive policy against a broader permissive policy and confirmed that the check fails when RLS is disabled. Hosted verification still needs the configured `xerox` service, uploads enabled on staging, an approved QA contact number, and the retention scheduler configured for staging. The staging suite covers PDF integrity, staff authorization, shopper/public denial, size and type validation, signed URL expiry and deletion.

## WhatsApp ordering

Local tests verified number normalization and message encoding. The hosted suite is ready to verify that the generated URL targets the approved shop number and contains product, pack, quantity, prices, total, fulfilment and customer details. Provide the real shop number and a non-sensitive QA delivery address if delivery is enabled. Confirm opening the composer with WhatsApp installed on a physical device. The staging check leaves the message unsent.

## Physical devices

Playwright WebKit verified the Windows test engine. To finish the device check, provide access to a Mac with Safari and working WebGL, an iPhone with Safari, and an Android phone with Chrome. The device tests cover accelerated 3D, the mobile poster, touch and form behaviour, loading over a real mobile connection and WhatsApp handoff.
