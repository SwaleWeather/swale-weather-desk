# Swale Weather Desk — website

A static website (no build step, no server code). Upload the whole folder to any web host.

    index.html        the page
    images/           screenshots (WebP) and the social-sharing image
    downloads/        files visitors can download
    README-HOSTING.md this file

## Preview it
Double-click `index.html` to look at it in your browser. (The page checks whether the installer exists using a web request,
which browsers block for local files, so a local preview always shows the "build it yourself" download card. That is expected.)

## Put it online (free options)
- **Netlify:** go to app.netlify.com/drop and drag this whole folder onto the page.
- **GitHub Pages:** create a repository, upload these files, then Settings > Pages > deploy from the main branch.
- **Cloudflare Pages**, or any normal web host: upload the folder contents by FTP or the host's file manager.

## Add the Windows installer (so visitors get a one-click download)
1. On your PC, run `build-installer.bat` from the app package. It produces `dist\Swale Weather Desk Setup 1.4.1.exe`.
2. Rename it to `Swale-Weather-Desk-Setup-1.4.1.exe` and put it in the `downloads` folder of this website.
3. Upload. The page detects the file by itself, switches the download card to the installer, and shows its size.
Until the installer is uploaded, visitors see the "download and build it on your PC" card, which already works.

## Publish a new version
1. Build the new app, then put the new installer and source zip in `downloads/`.
2. Near the bottom of `index.html`, edit `RELEASE` (version number and the two file names).
3. In the Download section, update the two version numbers in the text and the SHA-256 checksum of the zip
   (Command Prompt: `certutil -hashfile Swale-Weather-Desk-1.4.1.zip SHA256`).
4. Add a line to "Version history".

## Things worth knowing
- **Windows SmartScreen:** an unsigned installer triggers "Windows protected your PC". The page explains how to continue.
  A code-signing certificate removes the warning; it is optional and costs money.
- **Fonts:** headings and body text load from Google Fonts (Bricolage Grotesque and Literata). If you would rather not call
  Google, download those fonts and replace the `<link>` near the top with local `@font-face` rules. The page falls back to system fonts.
- **Social preview:** `images/og-image.jpg` is the picture shown when the link is shared. Some sites need an absolute address:
  change `content="images/og-image.jpg"` in the `og:image` tag to `https://your-domain/images/og-image.jpg`.
- **Screenshots** use sample data, and the page says so. Retake them if the look of the app changes.
- **Data terms:** the app uses Open-Meteo (free for non-commercial use, attribution required), Met Office warnings
  (attribution required), the US National Weather Service, and Windy's embedded maps. If you plan to charge for the app
  or distribute it commercially, check each provider's terms first; Open-Meteo in particular has paid plans for commercial use.

## Support
The site lists supportdesk@swaleweather.com and https://www.facebook.com/SwaleWeather. Make sure that mailbox exists and is monitored before you go live.
