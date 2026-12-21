# How it was built

Aquasila Pty Ltd built Sagai Calendar Studio with an AI coding assistant, Claude by Anthropic. The AI wrote code and ran tests. A person set the goals, made the decisions and approves each release. There is no AI in the studio itself.

## The design

- The studio is a set of plain web pages. All the work happens in your browser, and there is no server of ours behind it.
- Photos and dates are kept in the browser's own database on your device.
- Holidays are calculated from written rules in `site/config`. For 2027 they are compared with the official lists.
- Every calendar is opened again after it is built, to check that each approved date is in it. The preview and the printed pages are drawn from the finished file.
- It uses two open-source libraries, PptxGenJS and JSZip, to write the PowerPoint file.

## The checks on every version

GitHub makes the website from this code. These checks have to pass first:

1. Tests of the dates for every state and territory, the calendar file, and the rules for photos.
2. A search for private information in the source and in the finished website.
3. A check of the libraries for known security problems.
4. A test in the engines of Chrome, Firefox and Safari. It makes a calendar with photos, downloads it, prepares it for printing, deletes everything, and confirms that the page contacted no other address. It runs on a separate machine, so the test programs can't change the website.

A person then puts the website online by hand.

## The security review

We reviewed the code on 22 December 2026 with [CodeCheck](https://github.com/Commonwealth-Bank-of-Australia/CodeCheck), an open-source tool released by Commonwealth Bank of Australia. The bank has not reviewed or endorsed this studio. CodeCheck uses AI, can miss problems and does not replace a review by a security engineer.

We ran it twice. The first time was on an earlier version, a program for Windows. We then moved the studio into the browser, because Windows can block programs that come from the internet, and ran CodeCheck again on this version.

It found **no malicious code** in either version. In the browser version it raised 18 points. A second AI reviewer judged each one: 15 were confirmed, one stayed open, and two were ordinary faults and not security problems.

**We changed the studio for these:**

- The test browsers now run on a separate machine from the website that is published.
- "Delete everything" also stops other open tabs and unfinished work. Before, they could put photos back.
- Deleting a photo for good also deletes the finished calendars that show it.
- Very large photos, and PowerPoint files made to jam the browser, are refused.
- "Set the author again" also replaces names in comments, in the list of changes and in custom properties, and checks the result.
- The page doesn't run inside another website's page.
- The search for private information also looks for photo details, and no longer says on GitHub where it found a private name.
- Our privacy and security pages promised a little too much about the security policy. They are now exact.
- Smaller faults: a slow answer for one state could appear under another, two photos could get one name, and a file name with two spaces was lost.

**These stay as they are:**

- Anyone who uses the same browser profile can see your work. The studio has no accounts. Use "Delete everything" on a shared computer.
- Browsers share storage between all pages of one web address, so Aquasila must publish nothing else at `aquasilaadmin.github.io`.

We tested the changes, but did not run CodeCheck a third time on them.
