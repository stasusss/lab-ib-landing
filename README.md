# LIB — scientific profile site

Static one-page site for LLC "Laboratory of Innovative Biotechnologies" (LIB): its research expertise, facilities, developments and partners, in English, Ukrainian, Polish and Spanish.

- Production: https://www.lab-ib.com.ua/ (deployed manually with `./deploy.sh`, see below).
- Preview: https://stasusss.github.io/lab-ib-landing/ (`main` is deployed automatically by GitHub Pages; its canonical link points to the production domain).

## Run locally

```bash
cd ~/projects/lab-ib-landing && python3 -m http.server 8765
```

Open http://127.0.0.1:8765/ (`?lang=uk`, `?lang=pl`, `?lang=es` for the other languages). Use a local server rather than `file://`, because browsers block web fonts loaded over `file://`.

To try the contact form locally without sending real mail, serve the site with PHP and write messages to a file instead:

```bash
php -S 127.0.0.1:8765 -d "sendmail_path=sh -c 'cat >> /tmp/lib-mail.log' --"
```

## Deploy to the client's hosting

The site lives on ukraine.com.ua (adm.tools), hosting account `topcargo`, directory `/home/topcargo/lab-ib.com.ua/www/`. The same account hosts other sites of the client: never touch anything outside that directory.

Access is by the SSH key `~/.ssh/lab_ib_hosting` (named `lab-ib-deploy` in adm.tools → SSH-доступ → Підключення за ключами).

```bash
./deploy.sh        # dry run: shows what would be uploaded and deleted
./deploy.sh --go   # upload for real
```

The script uploads only `index.html`, `send.php` and `assets/` from the last commit (uncommitted changes are not deployed) and removes other files from the site directory. A backup of the previous site is on the server in `~/backups/` and locally in `.backups/` (git-ignored).

## Structure

- `index.html` — all content; every text has a span per language (`lang="en"`, `"uk"`, `"pl"`, `"es"`), and CSS hides the inactive ones. The language comes from `?lang=`, then the visitor's saved choice, then the browser language, else English.
- `assets/css/style.css` — design tokens, layout, scroll reveals, print styles (the "Company profile (PDF)" button prints the page).
- `assets/js/main.js` — language switch, navigation, contact dialog and form, petri-dish canvas illustration.
- `send.php` — contact form handler: emails the message to office@lab-ib.com.ua and answers with JSON. The GitHub Pages preview cannot run PHP, so there the form offers the email address instead.
- `assets/fonts/` — self-hosted Literata, Onest and JetBrains Mono (latin, latin-ext, cyrillic).
- `assets/img/` — photos and logos taken from the current site.

## Placeholders

Data the client still has to provide can be marked with `class="tbd"` (rendered as "to be confirmed" in the active language). Polish and Spanish texts are machine-quality drafts and should be proofread by native speakers.
