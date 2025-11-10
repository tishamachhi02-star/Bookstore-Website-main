# BookStore Backend (Flask + MongoDB)

This folder provides a minimal Flask backend to serve the static site and offer JSON APIs backed by MongoDB.

## What it does
- Serves the existing static HTML/CSS/JS from the project root.
- Provides REST endpoints:
  - `GET /api/books` — list books
  - `POST /api/admin/books` — add book (JSON: title, author, price, inStock)
  - `DELETE /api/admin/books/<id>` — delete book
  - `POST /api/contact` — store contact messages (JSON: name, email, message)
  - `POST /api/login` — simple login simulation (JSON: email, password)
  - `POST /api/checkout` — process order (JSON: billing, payment, cart)

## Requirements
- Python 3.8+
- MongoDB running and reachable

## Quick start (Windows PowerShell)
1. Change to the project dir (where `index.html` is):

```powershell
cd "c:\Users\tisha\Downloads\Bookstore-Website-main\Bookstore-Website-main"
```

2. (Optional) create and activate a virtual environment:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

3. Install Python deps:

```powershell
pip install -r backend\requirements.txt
```

4. Ensure MongoDB is running locally or provide a connection string:

```powershell
$env:MONGODB_URI = "mongodb://localhost:27017"
# optionally set DB name
$env:MONGODB_DB = "bookstore"
```

5. Run the server:

```powershell
python backend\app.py
```

6. Open http://localhost:5000 in your browser. The existing static site will be served and the API endpoints will be available under `/api/*`.

## Notes & Next steps
- This is a minimal demo. Do NOT use this in production without adding authentication, input sanitization, HTTPS, and secure password handling.
- If you want the front-end to use the APIs, update `JavaScript/script.js` to call `/api/books` for dynamic book lists, and call the other endpoints for admin/contact/checkout actions.
