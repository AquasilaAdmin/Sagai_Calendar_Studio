# Sagai Calendar Studio

Turn your family photos into a printed 2027 calendar, in your browser. It is free, and a Christmas gift from Sagai.

![Pages of a finished calendar: the cover, the year at a glance, December and the back page](docs/images/calendar.jpg)

**[Open the studio](https://aquasilaadmin.github.io/Sagai_Calendar_Studio/)**

There is nothing to install. It works in a current version of Chrome, Edge, Firefox or Safari.

## What you get

- A calendar with a cover, the year at a glance, a page for each month and a back page.
- 2027 public holidays for every Australian state and territory, or a general calendar with your own dates.
- Up to three photos a month, cropped to fit and checked for sharp printing.
- Your own dates, such as birthdays.
- Pages you can print, save as a PDF, or download as a PowerPoint file that you can still change. Paper can be A3, A4, A5 or A6, with room for a spiral binding.

Your photos stay on your device. The studio never uploads them. There is no account, no tracking and no AI in it. See [Privacy](PRIVACY.md).

## Make your calendar

| | |
|---|---|
| ![The first stage, with the year and the calendar](docs/images/home.jpg) | ![The pictures stage, with November and December](docs/images/pictures.jpg) |
| Choose the year and your state, then approve the dates. | Add your photos to each month. |

Then build the calendar, look through it and print it. The studio takes you through six stages.

**Your work is saved in your browser, on your device.** You can close the page and come back later in the same browser. Clearing the browser's data removes it, and so may a browser that is short of space, so download your calendar when it is ready.

**Photos** can be in any format your browser opens. JPG, PNG and WebP work everywhere. HEIC photos from an iPhone may need to be saved as JPG first.

## Please check the dates

The studio calculates the holidays and compares 2027 with the official lists as they stood on 22 December 2026. Governments can still change them. Look at your state's list before you print. The studio gives you the link.

## Questions and ideas

- Something is wrong: open an [issue](https://github.com/AquasilaAdmin/Sagai_Calendar_Studio/issues). Please don't attach family photos.
- An idea or a question: use [Discussions](https://github.com/AquasilaAdmin/Sagai_Calendar_Studio/discussions).
- A security problem: email info@sagai.com.au. See [Security](SECURITY.md).

The studio is provided as is, without warranty.

## For developers

You need Node.js 22 or later.

```
npm ci
npm test
npm start
```

`npm run build` makes the website in `dist`. [How it was built](docs/HOW-IT-WAS-BUILT.md) explains the design and the checks.

## Owner and licence

Copyright 2026 Aquasila Pty Ltd, the owner and publisher. The code is under the [Apache License 2.0](LICENSE). The Sagai name and artwork are not: see the [artwork terms](ARTWORK-TERMS.md). You may print, share and sell the calendars you make.
