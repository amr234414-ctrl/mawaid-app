# مواعيد — Mawaid

Appointment booking for a salon, a clinic or any small business that works on time
slots. A customer picks a service, a day and a free slot, leaves a name and a phone
number, and gets a booking code. The owner sees the day's bookings, marks them done
or cancelled, and sees the expected revenue.

Arabic first with full RTL, an English switch, mobile responsive, no backend.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

## Deploy

Static files, no build step. Import the folder as a Vercel project and Vercel serves
`index.html` at `/`.

## What is in it

- **Booking flow** in three steps: service, day and time, your details.
- **Services** with duration and price (haircut, colour, facial, makeup — edit them in `app.js`).
- **Day strip** for the next 14 days; closed days are disabled.
- **Slots** every 30 minutes inside opening hours; taken slots and past times are disabled.
- **Confirmation** with a booking code (for example `MW-7K2A`).
- **Owner dashboard** with the day's bookings, mark done, cancel, restore, and totals for
  bookings, confirmed bookings and expected revenue.
- **Language switch** between Arabic and English, including `dir="rtl"` and mirrored layout.

## Data

Everything lives in `localStorage` under the key `mawaid.v1`: services, opening hours,
closed weekdays and bookings. On first load the app seeds five sample bookings across the
next three days so a demo looks alive. Clearing site data resets it.

## Configuration

Opening hours, closed weekdays and services are in the `DEFAULT` object at the top of
`app.js`. `hours.closed` takes JavaScript weekday numbers, where `5` is Friday.

## Limits

- Single user, single browser. No accounts, no server, no sync.
- One booking per slot; no staff or chair-level scheduling.
- No SMS or WhatsApp confirmation. The booking code is the confirmation.

## Files

`index.html`, `styles.css`, `i18n.js` (Arabic and English strings), `app.js`.
