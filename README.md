# Folio
Use https://folio-private-ledger-omega.vercel.app in one regular browser profile. Explore demo is temporary. Create a vault using a unique long password. Download encrypted backups after updates via Vault & backup. To restore, lock and select Restore from backup. Restore replaces the entire local vault. Verify backups on a separate profile first. Password recovery and cloud sync are unavailable. Anyone with browser access can delete or replace local data. Never store credentials or PINs.

Use Add entry and select a type. Click any row to edit. For repayment open the original loan, enter payment and date, then save. Remove repayment also requires Save entry. Interest uses actual days / 365, simple interest with monthly rates multiplied by 12. Use zero for friends. Dates use India time. Due reminders show inside the app only.

For an allotted IPO use the exact same ticker as future stock sales. Record allotted quantity and actual price. Applied tracks blocked funds. Record status manually. NSE refresh depends on an external public issues endpoint and may include non-IPO issues or miss listings. Verify with the exchange. No brokerage integration. Stock profit uses weighted average without taxes or fees. Other investments use contributions minus withdrawals, enter principal only and separately record gains. No live valuation.

## Run locally
Node.js 24, no packages. Run node server.js and open http://127.0.0.1:4173 or launch Start.cmd. Run node test.js for automated checks. Run node build.js to rebuild Folio.html. The HTML copy works offline where browser storage and Web Crypto are supported, without NSE refresh. Each address has separate storage. Keep encrypted backups outside the project. Never commit a backup. Deploy public/ as static output and api/ as Vercel functions.

