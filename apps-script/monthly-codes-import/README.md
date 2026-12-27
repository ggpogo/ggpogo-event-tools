# Monthly codes import (Apps Script)

Adds the Community Ambassador team's "Monthly Digital Codes" passcodes to the
Code Drop bank (`cd:codes`) every morning, so nobody has to paste them into
Manage Codes by hand.

- Runs in **gardengrovepogo@gmail.com**, where the codes emails land (direct
  from `communityambassador` at nia-ops.com, or forwarded by Eric or Daniel).
- Reads the passcodes after "Passcodes:" and the expiry date from the email,
  and writes them in the same shape Manage Codes' bulk add uses: `value`,
  `claimed: false`, the next `order`, `expiresAt`, `reward`, `addedAt`.
- Skips any code already in the bank, so Eric's forward of his own batch adds
  nothing twice. Daniel's batch is a different set of codes and is added.
- Labels each thread `GGPoGo/Codes imported` or `GGPoGo/Codes need review`,
  and emails Eric a count-only summary. Codes never appear in the email.

Tested offline against the real Nov and Dec 2026 emails: 150 + 125 + 125
codes found, the duplicate November forward skipped, expiry read as
2027-02-28 and 2027-03-31 23:59:59 UTC.

## Setup (about 10 minutes)

1. Signed in as **gardengrovepogo@gmail.com**, go to script.google.com,
   **New project**, rename it `GGPoGo Monthly Codes Import`.
2. **Project Settings** (gear): tick **Show "appsscript.json" manifest file**.
3. Back in the editor, replace `appsscript.json` with the one in this folder,
   and replace `Code.gs` with `Code.gs` from this folder. Save.
4. Pick `testFirebase` in the function dropdown and click **Run**. Approve the
   permissions Google asks for. The log should say `Firebase OK. Codes in the
   bank: ...`.
   - If it fails with **401 or 403**, this account doesn't have admin access
     to the `ggpogo-tools-us` Firebase project. Add it in the Firebase console
     under **Project settings > Users and permissions** as Editor, or tell
     Claude and it will switch the script to the service-account sign-in the
     photo pipeline uses.
5. Pick `importMonthlyCodes` and **Run**. `DRY_RUN` is on, so it only logs
   what it would add. Check the counts look right.
6. In `Code.gs`, change `DRY_RUN: true` to `DRY_RUN: false`. Save, run
   `importMonthlyCodes` once more, and check Manage Codes in Event Tools.
7. Pick `setup` and **Run**. That installs the daily 9 AM run.

## Changing things

- `REWARD` is the label shown in Manage Codes. Default `Monthly CA passcode`.
- `LOOKBACK` (default 60 days) is how far back the search looks.
- `FORWARDERS` lists who may forward codes in. Add a new co-ambassador here.
- To re-import a skipped email, remove its `GGPoGo/Codes need review` label.
