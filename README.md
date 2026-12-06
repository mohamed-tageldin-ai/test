# Barcode Receiver

A static web page that receives barcodes from:
- USB / Bluetooth barcode scanners (keyboard-wedge mode)
- Phone or laptop camera
- Manual typing

Scans are saved in the browser (localStorage), can be exported to CSV, and can optionally be POSTed to your own API.

## Deploy on GitHub Pages
1. Create a new repository and upload all files, keeping the folder structure.
2. Go to **Settings -> Pages**.
3. Source: **Deploy from a branch**, Branch: **main**, folder **/ (root)**, then Save.
4. Open `https://<your-username>.github.io/<repo-name>/`.

## Optional API
Enter a URL in the page; each scan is sent as JSON: `{ "code": "...", "source": "...", "time": "..." }`.
Your server must allow CORS.
