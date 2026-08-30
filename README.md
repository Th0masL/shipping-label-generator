# Shipping Label Generator

A small offline web form that turns a sender + recipient address into a printable
shipping label PDF. No build step, no dependencies, no server — just open the file.

👉 **Live:** [https://th0masl.github.io/shipping-label-generator/](https://th0masl.github.io/shipping-label-generator/)

## Usage

```sh
xdg-open index.html
```

Or serve it over HTTP if you prefer:

```sh
python3 -m http.server 8000
```

Fill in the addresses, choose a size, then click **Print / Save as PDF**.

In the browser print dialog:

| Setting | Value |
| --- | --- |
| Destination | **Save as PDF** |
| Margins | **None** |
| Scale | **100 %** (not "Fit to page") |

Those three settings matter — "Fit to page" silently shrinks the label so it no
longer measures 105 × 148 mm on paper.

## Label sizes

| Format | Page | Notes |
| --- | --- | --- |
| A6 label on an A4 page | A4 | One 105 × 148 mm label near the top of the page. Print on plain paper, cut along the dashed border, tape it on. |
| 100 × 150 mm | 100 × 150 mm | The PDF page *is* the label. For thermal label printers (Zebra, Brother QL, DYMO 4 × 6"). |
| 4 labels per A4 page | A4 | The same label repeated in a 2 × 2 grid, inset 5 mm from the page edge so the cut borders stay inside the printable area. Useful for repeat shipments to one address. |

## What the label prints

The sender block sits small at the top above a rule; the delivery address gets
the rest of the label in large type, since that is what has to be readable on a
sorting belt. Address lines follow postal order:

```
Name
Company
Street line(s)
Postcode + city
COUNTRY
```

- **Postcode order** follows the destination. Most of Europe prints
  `12345 Berlin`; the UK, Ireland, US, Canada, Australia, New Zealand and Malta
  print `Paris 75001` style instead. This is picked from the country field.
- **Uppercase city & country** is on by default — the UPU convention for
  international mail. Toggle it off in the form if you don't want it.
- **Country** prints last, on its own line, in the largest type.
- The sender block is never uppercased, only the delivery address.
- **Heading translations** — the two block headings default to `FROM / SENDER`
  and `TO / DELIVER TO`. Typing into the optional heading fields appends a third
  term, giving `FROM / SENDER / EXPÉDITEUR` and
  `TO / DELIVER TO / DESTINATAIRE`. Each field suggests the usual postal word in
  eleven languages, and accepts anything you type. A heading too long for one
  line wraps rather than being clipped. The choice is remembered between visits.
- Long addresses shrink to fit rather than being clipped.
- **Bold** — an optional toggle that prints the whole label bold. The recipient
  name and country stay one weight heavier than the rest, so the address keeps a
  reading order instead of flattening into one block.
- **Text zoom** — a slider from 50 % to 250 % scales everything on the label
  (headings, addresses, phone and email) while the label itself keeps its
  physical size. 100 % is the normal printed size; the setting is remembered
  between visits, and **reset** returns it to 100 %.

  The base sizes in `styles.css` were rebased once (× 1.4) so that comfortable
  reading *is* 100 %, rather than needing the slider pushed up by default. To
  change the standard size again, scale those `--fs-*` values and the two
  literal `pt` sizes on `.label__title` / `.contact` together — the slider then
  stays a true percentage of it.

  Zoom and shrink-to-fit can pull in opposite directions, so zoom sets the
  target and shrink-to-fit only intervenes to stop text being cut off. If the
  address is too long for the zoom you asked for, the label drops to the largest
  size that still fits and a note says so — e.g. *"Address is too long for
  250 % — shrunk to 194 % so nothing is cut off."* The slider is never silently
  ignored.
- The lower part of the label is deliberately left clear — room for stamps or a
  courier's own sticker.

The label uses borders and text only, never background fills, so it still prints
correctly when "Background graphics" is off in the print dialog.

## Convenience

- **Light / System / Dark appearance** — the interface follows your operating
  system by default, with a persistent manual override in the header. This only
  affects the on-screen controls; printed labels remain black on white.
- **English / French interface** — switch languages from the header without
  reloading the page. The choice is remembered by the browser.
- **Swap sender & recipient** — one click, for return labels.
- **Remember my sender details** — your own address is kept in the browser's
  `localStorage` so you only type it once. Nothing is sent anywhere; untick the
  box to stop storing it, or use **Reset everything** to wipe it.

  The stored blob carries a `v` field (`STORE_VERSION` in `app.js`). Because the
  zoom is persisted, raising `DEFAULT_ZOOM` would otherwise never reach anyone
  who had already used the page — their saved value would win. Bumping
  `STORE_VERSION` alongside it discards just the stale zoom and keeps the sender
  address, headings and format.

- **The recipient** is kept in `sessionStorage`, not `localStorage`: a reload
  brings it back so you don't lose a half-typed address, but it is gone once the
  tab closes. **Reset everything** and the recipient's **clear** link both wipe
  it immediately.

  Every field carries an explicit `name` and `autocomplete`. Without them the
  browser guesses what each box is for from its placeholder text and refills the
  form after a reload with values in the wrong fields — country landing in
  "city" and "company", the name landing in "postcode". The sender fields use
  `section-sender` tokens so choosing a browser suggestion there cannot spill
  into the recipient block, and the recipient fields are `autocomplete="off"`
  because your own saved address is never the right answer for someone else's.
  On top of that, `restoreRecipient()` clears the block and reapplies only what
  the app itself saved, so a browser that ignores `autocomplete="off"` still
  cannot leave scrambled values behind.
- The saved PDF is named after the recipient, e.g. `shipping-label-jane-doe.pdf`.

## GitHub Pages

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
validates the JavaScript and deploys only the browser-facing files. It runs when
a GitHub release is published and can also be started manually from the
**Actions** tab.

In the repository settings, configure **Pages → Build and deployment → Source**
to use **GitHub Actions**. A failed validation prevents deployment.

## Files

| File | |
| --- | --- |
| [index.html](index.html) | Form and preview markup |
| [tokens.css](tokens.css) | Shared Nordic Utility light and dark design tokens |
| [styles.css](styles.css) | Screen styles, plus the print styles and label layout at the bottom |
| [app.js](app.js) | Form reading, address-line ordering, rendering, printing |

The `@page` rule is rewritten by `app.js` whenever the format changes — that is
what makes the browser emit a 100 × 150 mm page instead of A4.
