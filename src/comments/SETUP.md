# Comment mode: connect the Google Sheet (once, about 10 minutes)

The comments live in a Google Sheet in your own Google account. Your client needs no account: in the prototype he only enters his name and the access code.

1. **Create the sheet:** open https://sheets.new (signed in with your Google account) and give it a name top left, e.g. "Wino Kommentare".
2. **Add the script:** in the sheet, go to **Extensions → Apps Script**. Delete everything in `Code.gs` and paste in the whole content of `src/comments/Kommentare.gs`.
3. **Set your access code:** in the line at the very top, `const CODE = "HIER-EIGENEN-CODE-EINTRAGEN";`, replace the text in quotes with your own code (e.g. a long word). This is the code you give your client. Save (disk icon).
4. **Deploy:** top right, **Deploy → New deployment**. Click the gear next to "Select type" → **Web app**.
   - Description: "Wino Kommentare"
   - Execute as: **Me**
   - Who has access: **Anyone** (needed so the prototype can write without a sign-in; the access code protects it)
   - Click **Deploy**.
5. **Allow access:** Google asks for permission to use your sheet → **Authorize access** → pick your account. If you see "Google hasn't verified this app": **Advanced → Go to … (unsafe)** → **Allow**. (This is normal for your own scripts; the script only touches this one sheet.)
6. **Copy the URL:** copy the **Web app URL** shown (it ends in `/exec`) and send it to Claude. It goes into `COMMENTS_URL` in `src/comments/commentStore.ts`.

After that: in the prototype, click "Kommentieren" (bottom left) or press **C** → enter name + access code → click any spot. Everything lands in the "Kommentare" tab of the sheet and under Home → Admin → Kommentare.

**Changing the script later:** after an edit, go to **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. The URL stays the same.
