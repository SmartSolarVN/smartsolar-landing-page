# Website leads in a Google Sheet

Leads go to one Google Sheet with two tabs: **Calculator** and **Contact page**. New rows start with the status "New"; change it as you follow up, and use the Notes column freely. Don't rename the tabs or move the columns.

When this is set up, the Contact form sends straight to the Sheet instead of opening the visitor's email app. The calculator asks for a Zalo number before it shows the savings, and lets visitors add a photo of their bill. Each number becomes a row in your Sheet. Photos are saved in your Google Drive, in the folder "SmartSolar bill photos".

## Set it up (about 5 minutes)

1. Create a new Google Sheet with the company account, for example "SmartSolar website leads".
2. In the Sheet, open **Extensions → Apps Script**.
3. Delete what is in the editor, paste everything from `scripts/lead-sheet.gs`, and save.
4. Choose **setup** in the function list at the top, click **Run**, and allow the permissions Google asks for. Both tabs appear, each with a row marked "TEST ROW, delete me".
5. Click **Deploy → New deployment**. Click the gear and choose **Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**, then click **Deploy**.
6. Copy the **Web app URL**. It ends in `/exec`.

"Anyone" lets the website add rows. It doesn't let anyone read your Sheet or your photos; you share those yourself.

If "Anyone" isn't in the list, your company's Google Workspace administrator has to allow it, or use an account where it is available.

## Turn it on

Put the URL in `LEAD_ENDPOINT` at the top of `calculator.js` and in `FORM_ENDPOINT` at the top of `contact.js`. Send a test from both forms in both languages, check that all four rows arrived, and then publish.

## Good to know

- Someone has to read the Sheet: the page promises the report on Zalo within 24 hours.
- If a number can't be saved, the visitor sees an error with the hotline and can try again.
- After changing the script: **Deploy → Manage deployments → Edit → New version**. The URL stays the same.
- To turn it off, empty both settings. The calculator then shows results straight away and the Contact form opens the visitor's email app.
