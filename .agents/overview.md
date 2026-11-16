# Project overview

This is a Node.js + Django project that allows users (in a group) to upload receipts and track their expenses. The backend is built with Django and uses a local database to store the results of uploaded receipts. The receipts are parsed (through an OCR + regex) and stored in the database. Then the frontend (React) allows the user to see the parsed receipt, correct it if needed and tag each user with the items they are in debt for. The app also allows users to see their balance and how much they owe or are owed by other users in the group.

## Backend

In the root of the project there is the `manage.py` file, 2 folders: `reciptor` - the actual app and `web` are the Django project files.

## Frontend

Stored under `reciptor-react` folder, the frontend is a simple React app running on Node.js server. The development server is running on port 3000 (with proxy to avoid CORS issues). Production will be served by Django as a static app.