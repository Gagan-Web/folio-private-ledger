# Folio

[Open Folio](https://folio-private-ledger-omega.vercel.app/) · [Explore the source](https://github.com/Gagan-Web/folio-private-ledger)

Folio is a personal finance ledger for Indian investors. Track stock trades, IPO applications, money lent or borrowed, and everyday payments in rupees. Open **Explore demo** to try it with temporary sample records, or create a password-protected vault for your own entries.

## What you can track

| Section | What you can do |
| --- | --- |
| Overview | See invested cost, funds blocked for IPO applications, amounts to collect and amounts to repay. Review the allocation chart, upcoming dues, recent activity and watchlist. |
| Investments | Record buys and sells by symbol, quantity, price and date. View remaining shares, average cost and realised profit or loss. Record contributions and withdrawals for other investments. |
| IPO tracker | Refresh NSE public issues, check issue dates and add an issue to your list. Record bid amount, application status and actual allotment. Manual entry is available when the exchange feed is unavailable. |
| Loans & dues | Track money lent and borrowed by person. Set a due date, choose monthly or yearly simple interest, record partial repayments, and see principal and interest outstanding. Use a zero rate for an interest-free loan. |
| Payments | Record income and expenses by date, with a category or name and a note for the account or payment method. |
| Watchlist | Add a symbol, target price and notes. Target prices are entered manually. |
| All activity | Search by name, note or type. Review trades, applications, payments and individual loan repayments. Open a row to edit the underlying record. |
| Vault & backup | Enable cloud sync, find your Folio ID, refresh from another device, download an encrypted backup or lock the vault. |

## Set up your phone and laptop

**Start on the device that already has your records.** Open the original site in the same browser profile and unlock your vault. First-time users can choose **Create vault** and set a password of at least 12 characters.

1. Open **Vault & backup → Enable cloud sync**. Enter your personal Folio ID and the password that unlocks this vault. Select **Enable and sync** to upload all existing entries together.
2. On your phone or replacement laptop, open [Folio](https://folio-private-ledger-omega.vercel.app/). Select **Open cloud vault** and enter the same ID and password. Your dashboard opens with the records from the first device.
3. Add or edit an entry on either device. **Saved to cloud** confirms that the change was accepted. An unlocked, visible dashboard refreshes on focus and checks again every 30 seconds. Use **Vault & backup → Refresh from cloud** to check immediately. An open entry form pauses background refresh.
4. If two devices edit an older version at the same time, the later save shows a conflict. Copy your unsaved changes, close the form, refresh from cloud, then reopen the entry and reapply the edit.

Keep the ID and password in your password manager. Access is provisioned for the owner of this installation. A synced vault requires internet access for sign-in and saves. Separate local vaults on two devices are not automatically merged.

## Where records are saved

Before sync is enabled, the encrypted vault lives in the current browser's local storage. With sync enabled, a private Vercel Blob store holds an encrypted copy of the full ledger and the browser keeps its encrypted local copy. Changing laptops or clearing a browser leaves the cloud copy available. An open session locks after ten minutes of inactivity.

The browser encrypts records using AES-256-GCM with a fresh nonce per save. PBKDF2-SHA-256 derives the encryption key from the password and a random vault salt. A separately derived proof authenticates cloud requests. The server stores a verifier and ciphertext. Conditional writes protect against one device overwriting another device's newer save. Password recovery is unavailable.

**Back up and restore.** Download an encrypted JSON file from **Vault & backup**. On the welcome screen choose **Restore from backup**, select the file and enter its original password. Restoring replaces that browser's local copy and opens it in local mode. To return to the current cloud records, use **Open cloud vault**. Keep backups outside this repository.

## How the numbers work

- **Stock holdings** use weighted-average purchase cost. Selling shares records realised profit or loss against that average. Holdings show cost basis. Fees, taxes and live market valuations are outside these calculations.
- **IPO applications** move through Tracking, Applied, Allotted, Not allotted or Withdrawn. Applied counts the bid amount as blocked. For Allotted, enter the trading symbol, actual shares received and allotment price. These shares join your holdings. Update statuses manually from the registrar or broker.
- **Loans** accrue simple interest daily on outstanding principal using actual days divided by 365. A monthly rate is multiplied by 12. A repayment covers accrued interest first, then reduces principal.
- **Other investments** show contributions minus withdrawals. Record gains separately as income.
- **Due dates** appear inside Folio. NSE results can include different public issue types. Check exchange details and submission times before acting. Folio records decisions and transactions manually.

## Run locally

Requires Node.js 24 or compatible and npm.

```sh
npm install
node test.js
node server.js
```

Open **http://127.0.0.1:4173**. On Windows, **Start.cmd** launches the site. Local vault features work without cloud credentials. Run **node build.js** to generate a standalone **Folio.html** for local-only use.

## Hosting and configuration

The application uses browser JavaScript, HTML and CSS. Vercel serves the **public** directory and runs Node.js functions in **api**. The production project is connected to the **main** branch.

| Path | Purpose |
| --- | --- |
| public/app.js | Dashboard, entry forms, calculations, encryption and device sync |
| public/style.css | Responsive desktop and mobile layout |
| api/issues.js | NSE public issues feed |
| api/vault.js | Authenticated reads and conditional writes to private Blob storage |
| test.js | Finance calculations, password validation and vault round-trip tests |
| server.js / build.js | Local server and standalone HTML generation |

For a separate deployment, connect a **private** Vercel Blob store to the project. The function reads **BLOB_READ_WRITE_TOKEN** server-side. Configure **FOLIO_ALLOWED_IDS** with comma-separated SHA-256 hex digests of provisioned Folio IDs. Generate each ID from 16 cryptographically random bytes encoded as lowercase hex. Give the original ID privately to its owner. Keep credentials, IDs and vault backups outside source control. Use a separate test ID for integration testing.
