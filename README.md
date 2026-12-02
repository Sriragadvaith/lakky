# Lakky Shop Ledger

A private, local workspace for managing shop stock and Xerox and printing supplies. It starts with no hosted database, account or WhatsApp login.

## Start on Windows

From the project directory, use Node.js 22.13 or newer and run these commands.

```powershell
npm.cmd install
npm.cmd run dev -- --port 3000
```

Open [the local inventory workspace](http://127.0.0.1:3000). The development and production commands listen on loopback.

## First stock check

- **Stock register** includes the existing catalogue’s active packs and separate printing consumables. Quantities start out uncounted. Enter a physical quantity or use the step buttons to save it.
- **Add item** adds a missing SKU. Use the edit button to change an SKU’s name, pack, department or reorder levels.
- **Daily check** uses the India business day. Enter a quantity to record a count or select Verify after confirming an existing quantity. Previous checks remain in the local database.
- **Purchase list** includes counted items that are empty or at or below their reorder level. Suggested purchases bring each item up to its target. Copy the list or download it as CSV. To share through WhatsApp, save a supplier’s number, preview the message, and open WhatsApp. Sending is a separate action.
- **Print supplies** tracks the paper, ink, toner, binding and lamination stock used at the print counter. Keep the counter’s consumable counts separate from retail stock if you sell the same supplies.
- **Local weather** uses the city you select or custom coordinates. The app gets model conditions from MET Norway when connected. The rest of the workspace works when weather is unavailable. [MET Norway forecast documentation](https://api.met.no/weatherapi/locationforecast/2.0/documentation)

## Local data

On Windows, the SQLite file is `%LOCALAPPDATA%\Lakky\inventory.sqlite`. On Linux, it is under `$XDG_DATA_HOME/Lakky` or `~/.local/share/Lakky`. Set `INVENTORY_DB_PATH` in a local environment file to use a different location. To make a backup, stop the server and copy the SQLite file. The previous storefront’s demo stock used browser storage and sample counts. This workspace starts physical counts explicitly.

The inventory is accessible to people who can open the local server on this computer. Browser writes require the same localhost origin. The app has no public ordering or request endpoints.

## Verify

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd exec -- playwright install chromium firefox webkit
npm.cmd run test:e2e
npm.cmd run test:browsers
npm.cmd run build
npm.cmd start -- --port 3000
```

Playwright uses a separate temporary database. Its default weather checks run offline. To exercise the live weather provider, set `$env:INVENTORY_VERIFY_LIVE_WEATHER = "1"` before running the browser suite. To use the production build during the suite, set `$env:INVENTORY_TEST_BUILD = "production"` after building.
