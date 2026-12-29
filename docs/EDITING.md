# Editing the website text

You don't need to touch any code. Layout and links stay as they are.

## Open the editor

**On this computer:** double-click `Edit website.cmd` in the website folder. The editor opens in your browser. Keep the black window open while you work, and close it when you're done.
Saving updates the files in this folder. The live website changes only when those files are committed and pushed to GitHub.

**Online, from any computer:** go to https://smartsolar.com.vn/admin/ and sign in with a GitHub access key (see below). Saving publishes to the live website in 1–2 minutes.

Use one way at a time. If you published online, pull the latest version from GitHub before editing on this computer again.

## Change a text

1. Choose the page and the language at the top.
2. Click a text on the page and type. Press Enter for a new line.
3. The page shows your change right away. Nobody else sees it until you save. The panel on the right shows the same text in Vietnamese and English, so you can update both. Changing one never changes the other.
4. Press **Save**, check the list of changes, and confirm.

Good to know:

- **Image descriptions** (read by Google and by blind visitors): click a photo on the page, or open **Image descriptions and hidden labels** in the list on the right. The photo is shown above its description.
- **Text you can't see on the page** is in the list on the right: image descriptions, form messages, calculator messages. The Google title and description are at the top of the list. Use the search box to find it.
- **Menu, footer and contact banner** appear on many pages. Change them once and every page in that language is updated.
- **Words in curly brackets**, like `{kwh}`, are filled in by the website. Keep them as they are.
- **Try the page** lets you use menus, links and the calculator normally. **Tablet** and **Phone** show how your text fits on smaller screens.
- **Undo change** puts one text back. Unsaved changes are still there if you close the tab by accident.
- **Backups:** each save on this computer keeps the old pages in `.editor-backups`. Online, GitHub keeps every version.

## Replace an image

This works for the images of the "Ms. Moon's home" case study (the article and its card on the Case Studies page).

1. Open the page and click the image, or find it under **Images** in the list on the right.
2. Press **Replace image…** under Vietnamese or English and choose a photo. Tick **Use the new image in both languages** to change both at once.
3. Update the image description too: it's in the list under **Image descriptions and hidden labels**.
4. Press **Save**.

The editor makes the smaller copies for phones and tablets itself. Landscape photos at least 1600 pixels wide look best. The old image files stay in the website folder. A chosen image that isn't saved is lost if you close the tab, unlike text.

What the editor doesn't change: the images of other pages, where links go (including the phone number a link calls), the EVN prices and calculator formulas (in `gia-dien.js` and `calculator.js`), and adding or removing sections or pages.

## Create a GitHub access key (once per person)

You need a GitHub account that can edit `SmartSolarVN/smartsolar-landing-page`.

1. In GitHub, open Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
2. Resource owner: `SmartSolarVN`. Repository access: only `smartsolar-landing-page`.
3. Permissions → Repository permissions → Contents: **Read and write**. Nothing else.
4. Choose an expiry date, create the key, and save it in your password manager.

Treat it like a password. Anyone with the key can change the website. The editor never stores it.
