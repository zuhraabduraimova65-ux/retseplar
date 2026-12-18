# MAZALI

MAZALI retseptlar sayti uchun Node.js backend va SQLite baza.

## Ishga tushirish

```powershell
npm.cmd start
```

Sayt: `http://127.0.0.1:3000`

Baza sahifasi: `http://127.0.0.1:3000/database`

Administrator paneli: `http://127.0.0.1:3000/admin/index.php`

Admin panelga login talab qilinmaydi va u faqat shu kompyuterdan ishlaydi. Serverni boshqa qurilmalar uchun tarmoqqa ochmang.

Baza birinchi ishga tushishda `mazali.db` fayli sifatida avtomatik yaratiladi.

## API

- `POST /api/register`
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `GET /api/recipes`
- `GET /api/saved`
- `PUT /api/saved/:recipeName`
- `DELETE /api/saved/:recipeName`
- `GET /api/admin/stats`
- `GET /api/admin/analytics`
- `GET /api/admin/recipes`
- `POST /api/admin/recipes`
- `PUT /api/admin/recipes/:id`
- `DELETE /api/admin/recipes/:id`
- `GET /api/admin/users`
- `DELETE /api/admin/users/:id`
