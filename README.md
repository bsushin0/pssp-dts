# PSSP Digital Testing Site

One site for Purdue Student Safety Patrol testing and practice, served from the `main` branch of this repo with GitHub Pages: <https://bsushin0.github.io/pssp-dts/>

- **Testing** (admins): an admin signs in once on the home page with their SP number and PIN (their name comes from the admin account list), enters the SP being tested, then starts a test. The unlock ends after 60 minutes with no activity, when the tab closes, or on sign out. A test cannot be redone or edited once started.
- **Practice** (every SP, no login): campus map practice, radio codes practice, and links to the SOP and Common Situations in SharePoint.

## The tests

| Test | Opens from Testing home | Pass mark |
|---|---|---|
| **CMT** Campus Map Test (initial) | CMT tile, straight to the start screen | 90% of items and every required item |
| **Map refresher only** (remedial) | Map refresher only tile, straight to its start screen | same pass mark, shorter test |
| **Refresher** (RCT, SOP and CMT in one sitting) | Refresher tile | one score across the three parts (default: no more than 2 wrong in total) |
| **RCT** Radio Codes Test | RCT tile | no more than 2 wrong |
| **SOP** Standard Operating Procedures Test | SOP tile (random approved questions, admin review before print) | no more than 2 wrong |
| **SIT** Situations Test | SIT tile (3 scenarios, admin marks pass or fail on each) | majority of scenarios passed |

The Refresher runs radio codes, SOP questions and map items back to back (defaults: 14 codes with 4 signals, 8 SOP questions, 16 map items, 2 wrong allowed; an admin changes them on Admin home, Refresher setup, which saves `data/refresher.json`), with no report between parts. At the end an admin reviews all of the answers together on one page, can mark any answer correct or wrong, and approves it under their own name and SP number. One combined record (REF) is saved to the vault. The Situations Test is not part of it. The offline `PSSP-Radio-Codes-Test.html` in SharePoint stays as the fail-safe and keeps its own codes list.

Every finished test saves an encrypted result to `database/`, and the vault can filter by test.

```
index.html            home page: Testing or Practice
map/index.html        Campus Map Test (initial; map/?v=refresher opens the refresher)
map/practice.html     campus map practice
map/admin.html        map test setup
codes/index.html      Radio Codes Test
codes/practice.html   radio codes practice
codes/setup.html      edit the codes list (admin passcode)
situations/index.html Situations Test
situations/setup.html edit topics, checklists and detail lists
sop/index.html        SOP Test
sop/setup.html        question bank: approve, edit, compare against a new SOP .docx
admin/index.html      admin home: links, status, study links
vault.html            where admins read saved results and delete test reports
shared/               unlock, session, saving, theme and Refresher sizes (shared/refresher.js) used by the pages above
data/                 settings the pages load (codes list, encrypted test data, vault lock, study links)
database/             encrypted test results, one file per test, plus deleted-reports.txt
refresher/index.html  Refresher start screen and combined review
refresher/setup.html  Refresher setup (sizes and wrong answers allowed, saves data/refresher.json)
practice.html, admin.html   forward old links to map/
```

## Sign-in: SP number and PIN

- Each admin has an SP number and a 6 to 8 digit PIN. Everything except the results vault signs in this way: Testing, the Admin home and all setup pages, the in-test Admin and Admin review, and report deletion. The vault keeps its own password.
- Signing in checks the SP number and PIN against `data/accounts.json`. The name and SP number come from the admin roster that root keeps (inside the encrypted settings), and they are used for every evaluation, change, save and deletion. Nobody types a name.
- It works on any device and browser. There is nothing to set up, so trainees can test on their own devices.
- The PIN fields are plain text boxes that show dots, with autofill turned off, so browsers do not offer to save the PIN.
- **Root** is SP 0. Root manages the admin names, SP numbers and PINs on the Admin home (Admin accounts). Root also needs the **site key**, a long passphrase, the first time it signs in on a computer. It is kept in that browser after that. Root cannot start a test.
- On Admin accounts, root can **Add** and **Edit** admins. **Clear** removes an admin's name and PIN and keeps the SP number for reuse. **Delete** removes the whole row, for one added by accident.
- Root can **Log out all users** (Admin home, under Admin accounts). It raises the number in `data/signout.json`, and each page ends any older testing or admin sign-in once GitHub Pages has published it (a minute or two). A running test is not cut off; a test page signs out at its next load. Root stays signed in. PINs are unchanged.
- Removing an admin ends their open session at the next page. It does not lock out someone who already knows a PIN and has used it: the settings key and the autosave token are still in what they opened. For that, also rotate the autosave token (see SECURITY.md).
- A new admin: root adds them (name, SP number, PIN) and gives them the PIN.
- One-time move from the old passcodes: `admin/migrate.html` (needs the current admin passcode). The previous settings file stays in the repo history.

## How saving works

- Autosave writes straight to `main` with a token kept in the encrypted admin settings. Saves and deletes are made as **signed commits** (through GitHub's GraphQL `createCommitOnBranch`), so they work with the "require signed commits" branch rule on. The token needs Contents read and write on this repo.
- The repo's autosave setting should be `bsushin0/pssp-dts`. A renamed repo still answers under its old name for most calls, but update the setting in Admin so it matches.
- Fake or practice results should be deleted from the vault before real testing starts.

### Deleting a test report

Open `vault.html`, load from the repository, open the report and click **Delete report**. You must be signed in on the Admin home, so the deletion is recorded under your name and SP number. It removes the encrypted result from `database/` and adds one line to `database/deleted-reports.txt`: admin, test, test taker, date taken, date deleted and a short record ID. That file is plain text and the repo is public, so see `SECURITY.md`. If the delete works but the line fails to save, the page shows the line so you can add it by hand on GitHub.

### Working on a separate branch later

Everything uses `main`. To let an editor work on a `dev` branch, create the branch on GitHub and set `DEV_BRANCH = true` at the top of `shared/dts.js`. Preview copies (any address other than the live site) will then read and write `dev` and show a "Preview copy (dev)" banner, while the live site keeps using `main`. Merge `dev` into `main` with a pull request when it passes testing.

### If a save or delete fails

The message now includes GitHub's reason. The usual ones: the token expired or lacks Contents write, the repo name in settings is wrong, or the browser is running an old cached script (hard refresh with Ctrl+Shift+R or Cmd+Shift+R).

---

# Campus Map Test (CMT)

You click a building, street or landmark on the map and type its name or abbreviation. The test is graded in your browser.

Test: <https://bsushin0.github.io/pssp-dts/map/> · Refresher: <https://bsushin0.github.io/pssp-dts/map/?v=refresher> · Practice: <https://bsushin0.github.io/pssp-dts/map/practice.html> · Setup: <https://bsushin0.github.io/pssp-dts/map/admin.html>

To reach practice from the test, click **Practice version** on the start screen. To get back, click **Go to the test** on the practice page. The link is not shown during a test.

There are three ways to use it:

- **Practice** is for trainees. Nothing is graded or saved, and you see right away whether each answer is right.
- **Initial test** is for new SPs. It covers every building, street and landmark and takes about 30 minutes.
- **Refresher test** is the yearly check. It covers about 40% of the items (an admin can change that in Test setup), picked at random, and takes 10 to 15 minutes. Every required item is always included.

To pass you need at least 90% of the items you were tested on, and every required item (marked with a star) has to be right. Miss a required item and it's a retest no matter what your percentage is.

## For SPs

1. An admin opens the test for you and unlocks it. You won't need the passcode.
2. Your admin has already chosen the version from Testing home (CMT is the initial test, Map refresher only is the shorter refresher). You only see a start screen: check your name and SP number, then click Start the test.
3. Click something on the map. The answer box opens. Type the full name or the abbreviation and submit.
4. Answered items turn blue so you can see what's left. Streets and buildings are different shades.
5. Open spaces like malls and parks are yellow. They count as items too.
6. Open the word bank while you're typing and what you've typed is already in its search box. The word bank lists every name that could be an answer. You can filter it. Use it to check spelling, not to find the answer, since it lists everything and not just what's on your test.
7. Anything you type in the answer box is kept even if you don't submit it. The item gets a dashed outline and you'll see a note at the bottom of the panel. It only counts once you click Submit answer, and the Finish button warns you if any are still unsubmitted.
8. Want to change an answer? Click the item and use Clear answer, then answer it again whenever you want.
9. When you're done, click Finish. You can come back and fix things before you confirm.

Spelling doesn't need to be perfect, and common nicknames and abbreviations are accepted. A few places have more than one name, such as Lee-Such Tower, which is also Honors Residence North. Either one counts.

## For admins

**Starting a test.** Sign in to Testing once on the home page (your SP number and PIN), enter the SP being tested, then click CMT or Map refresher only. It opens straight to that version's start screen with the SP's name and number filled in. Hand the screen to the SP. Your name prints at the bottom of the report as "Full Name, SP ##". When you're done for the day, sign out on Testing home.

**After the test.** If autosave is on, results save themselves. When the SP clicks Finish, the encrypted record is added to the `database` folder in this repo and the status line under the buttons says so. Approving a change in Admin review saves it again the same way.

Still do this every time: click Printable report, then Download report, and save the file in the SharePoint Database/Reports folder.

If the status line says it couldn't save, click Save to database to try again. It saves straight to the `database` folder and nothing downloads to your computer. Only if autosave is off does the button download a file, and then you upload it to the `database` folder by hand (Add file, Upload files, Commit). Results only exist in the open tab until they're saved, so don't close it on an error.

**Reviewing and changing a result.** Use Admin review. You sign in with your SP number and PIN. Your name comes from the admin account list and goes on any change you make.

- You can mark a missed item as correct or a correct one as wrong, with a reason. Changes are only pending until you click Approve and save. Revert throws them away.
- To change the overall grade, use the Change grade button next to the grade.
- Approving saves the change to the repo automatically. It uses the same file name as the original, so it replaces the old copy.

**Cancelling a test.** If a test has started and you click Admin on the test page, you get a Cancel this test button and the Test records list. Click Cancel twice to confirm. The test is thrown away without saving anything and the page goes back to the first screen. Admin mode on the test page is only for what happens during and after a test.

**Test setup (admin page).** Everything that changes the test itself is on `admin.html`. Open it from the Test setup link on the test page's first screen. It opens from your Admin home sign-in (SP number and PIN), with no second prompt. If autosave is on, every change is saved to this repo and every admin gets it the next time they unlock the test. The practice page follows the changes too. If autosave is off, changes stay on that computer only.

- **Items.** Click one on the map or in the list. You can fix its name, label or address, add accepted answers, mark it required, or leave it out of the test. Try an answer lets you check what would count.
- **Update buildings from a new campus map.** Choose the new map's building list (a PDF, CSV, JSON or text file) or paste it. Compare reads it and checks it against the buildings already in the test. Buildings that are new get looked up through the state address records and the state building footprints, with OpenStreetMap as a backup, and the outline shows on the map. Fix the abbreviation or address and click Find, or click Place on map and then the building. If the outline doesn't match what is really there, click Draw outline and click each corner on the map (zoom in first), or Adjust outline to drag a corner, drag a gold dot to add one and double-click a corner to remove it. Each row also has a kind: Building, Landmark or Area. Buildings in the test that aren't on the new list show up as possibly removed. Tick the ones to take out. Nothing changes until you click Apply changes. After applying, reload the page to see the new map. A list of names only can miss renamed buildings, so check each row first.
- **Remove a building.** Pick it, then use Remove this building from the map.
- **Test settings.** The size of the refresher test. Admin names, SP numbers and PINs are managed by root on the Admin home. The pass mark stays at 90% plus every required item.

**Refresher reports** are short on purpose. They show the grade and the items the SP missed. Initial reports show everything.

**Reading saved results.** Open `vault.html` and enter the vault password. You get a list of saved tests from all four tests (CMT, RCT, SOP, SIT), filterable by test. You can open one, download its report, or export everything to a CSV. The records are encrypted, so the files in `database` can't be read on GitHub.

## Practice for trainees

Open `map/practice.html`, or use the Practice version link on the test start screen. It goes straight to the map. There is no passcode, name, SP number or version to pick.

- Click a building, street or landmark and type what you think it is. You see right away whether it's correct. Right answers turn green, wrong ones are red and the correct name shows on the map.
- The switch under the title toggles between **testable items only** (what the real test covers, kept up to date from the test site) and **all items**.
- **Show the answer** tells you what it is without counting anything against you.
- Change answer lets you try again on the ones you missed.
- The word bank works the same as on the test.
- Finish practice shows a summary and a report. Practice again starts over.
- Nothing is saved. Closing the tab clears it.

Practice shows the correct names, so it's not the test. Don't use it to take the test.

## Things to know

- Everything except the results vault signs in with an **SP number and PIN** (see Sign-in below). The vault keeps its own password. The vault password is different from the autosave token.
- The protection is basic and meant to keep trainees from reading the answers during a proctored test. A short password could be guessed by someone who downloads the encrypted files.
- Tests aren't stored in the browser. Wait for the saved message before you close the tab.
