# MAZALI

MAZALI retseptlar sayti uchun Node.js backend va SQLite baza.

## Ishga tushirish

```powershell
npm.cmd start
```

Sayt: `http://127.0.0.1:3000`

Baza sahifasi: `http://127.0.0.1:3000/database`

Administrator paneli: `http://127.0.0.1:3000/admin/index.php`

Admin panelga `admin` / `admin` bilan kiring. Bu parol faqat lokal sinov uchun: server `127.0.0.1` manzilida ishlaydi, admin API esa faqat shu kompyuterdan ochiladi. Uni internetga yoki boshqa qurilmalarga ochmang; ommaviy hosting uchun kuchli `ADMIN_PASSWORD` va alohida himoyalangan hosting sozlamalari kerak.

Baza birinchi ishga tushishda `mazali.db` fayli sifatida avtomatik yaratiladi.

GitHub Pages faqat statik sahifalarni ko‘rsatadi; Node.js backend, login va SQLite bazasi u yerda ishlamaydi. Backendni ishlatish uchun yuqoridagi Node.js serverini ishga tushiring.

## Boshqa kompyuterda namoyish qilish

1. Node.js 22 yoki undan yangisini o‘rnating.
2. GitHub’dagi `Retseplar` repository’ni kompyuterga yuklab, ZIP faylni oching.
3. Loyiha papkasida terminal ochib `npm.cmd start` buyrug‘ini bajaring.
4. Saytni `http://127.0.0.1:3000`, bazani `/database`, admin panelni `/admin/index.php` manzilida oching.
5. Admin kirishi: `admin` / `admin`. Bazada yangi foydalanuvchi va retseptlar yaratish uchun sayt yoki admin paneldan foydalaning.

Baza fayli birinchi ishga tushganda loyiha papkasida yaratiladi va dastlabki retseptlar avtomatik qo‘shiladi. GitHub Pages havolasi faqat sayt ko‘rinishini namoyish qiladi; API va SQLite ko‘rsatish uchun Node.js serverni albatta ishga tushiring.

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
