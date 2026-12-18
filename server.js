const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DB_PATH = path.join(ROOT, "mazali.db");
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    minutes INTEGER NOT NULL,
    description TEXT NOT NULL,
    image TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS saved_recipes (
    user_id INTEGER NOT NULL,
    recipe_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, recipe_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
  );
`);

const userColumns = db.prepare("PRAGMA table_info(users)").all();
if (!userColumns.some(column => column.name === "role")) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
}

const recipeColumns = db.prepare("PRAGMA table_info(recipes)").all();
if (!recipeColumns.some(column => column.name === "created_at")) {
  db.exec("ALTER TABLE recipes ADD COLUMN created_at TEXT");
  db.exec("UPDATE recipes SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL");
}

const adminEmail = (process.env.ADMIN_EMAIL || "admin@mazali.uz").trim().toLowerCase();
const adminUsername = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD || "admin";
const existingAdmin = db.prepare("SELECT id FROM users WHERE email = ?").get(adminEmail);
if (!existingAdmin) {
  db.prepare(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')"
  ).run("Administrator", adminEmail, hashPassword(adminPassword));
} else {
  db.prepare("UPDATE users SET role = 'admin', password_hash = ? WHERE email = ?")
    .run(hashPassword(adminPassword), adminEmail);
}

const seedRecipes = db.prepare(
  "INSERT OR IGNORE INTO recipes (name, category, minutes, description, image) VALUES (?, ?, ?, ?, ?)"
);
seedRecipes.run("Tovuqli tako", "Tushlik", 15, "Yangi tushlik uchun mazali tortiya.", "assets/chicken-tacos.jpg");
seedRecipes.run("Avokadoli tost", "Nonushta", 10, "Avokado va tuxum bilan tezkor nonushta.", "assets/avocado-toast.jpg");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(data));
}

function setCorsHeaders(request, response) {
  const origin = request.headers.origin;
  if (origin) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
  } else {
    response.setHeader("Access-Control-Allow-Origin", "*");
  }
  response.setHeader("Access-Control-Allow-Credentials", "true");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("So‘rov juda katta"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("JSON noto‘g‘ri"));
      }
    });
  });
}

function parseCookies(header = "") {
  return header.split(";").reduce((cookies, pair) => {
    const index = pair.indexOf("=");
    if (index > -1) cookies[pair.slice(0, index).trim()] = decodeURIComponent(pair.slice(index + 1).trim());
    return cookies;
  }, {});
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, derived] = storedHash.split(":");
  if (!salt || !derived) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(derived, "hex");
  return stored.length === candidate.length && crypto.timingSafeEqual(candidate, stored);
}

function getUser(request) {
  const authorization = request.headers.authorization || "";
  const bearerToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  const token = bearerToken || parseCookies(request.headers.cookie || "").mazali_session;
  if (!token) return null;
  const session = db.prepare(`
    SELECT u.id, u.name, u.email, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ?
  `).get(token, Date.now());
  return session || null;
}

function requireLocalAdmin(request, response) {
  const address = request.socket.remoteAddress;
  const isLoopback = address === "127.0.0.1"
    || address === "::1"
    || address === "::ffff:127.0.0.1";
  if (!isLoopback) {
    sendJson(response, 403, { error: "Admin panel faqat shu kompyuterdan ochiladi." });
    return null;
  }
  const user = getUser(request);
  if (!user) {
    sendJson(response, 401, { error: "Admin panelga kirish uchun tizimga kiring." });
    return null;
  }
  if (user.role !== "admin") {
    sendJson(response, 403, { error: "Admin huquqi talab qilinadi." });
    return null;
  }
  return user;
}

function createSession(response, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(token, userId, expiresAt);
  response.setHeader("Set-Cookie", `mazali_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`);
  return token;
}

function clearSession(request, response) {
  const authorization = request.headers.authorization || "";
  const bearerToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  const token = bearerToken || parseCookies(request.headers.cookie || "").mazali_session;
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  response.setHeader("Set-Cookie", "mazali_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax");
}

async function handleApi(request, response, pathname) {
  if (pathname.startsWith("/api/admin/")) {
    if (request.method === "POST" && pathname === "/api/admin/login") {
      const address = request.socket.remoteAddress;
      const isLoopback = address === "127.0.0.1"
        || address === "::1"
        || address === "::ffff:127.0.0.1";
      if (!isLoopback) return sendJson(response, 403, { error: "Admin panel faqat shu kompyuterdan ochiladi." });

      const data = await readJson(request);
      const username = String(data.username || "").trim().toLowerCase();
      const password = String(data.password || "");
      const admin = db.prepare("SELECT id, name, email, password_hash, role FROM users WHERE email = ?")
        .get(adminEmail);
      if (username !== adminUsername || !admin || !verifyPassword(password, admin.password_hash)) {
        return sendJson(response, 401, { error: "Login yoki parol noto‘g‘ri." });
      }

      const user = { id: admin.id, name: admin.name, email: admin.email, role: admin.role };
      const token = createSession(response, user.id);
      return sendJson(response, 200, { user, token });
    }

    const admin = requireLocalAdmin(request, response);
    if (!admin) return;

    if (request.method === "GET" && pathname === "/api/admin/stats") {
      const users = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
      const recipes = db.prepare("SELECT COUNT(*) AS count FROM recipes").get().count;
      const saved = db.prepare("SELECT COUNT(*) AS count FROM saved_recipes").get().count;
      return sendJson(response, 200, { users, recipes, saved });
    }

    if (request.method === "GET" && pathname === "/api/admin/analytics") {
      const categories = db.prepare(
        "SELECT category AS label, COUNT(*) AS count FROM recipes GROUP BY category ORDER BY category"
      ).all();
      const savedByRecipe = db.prepare(`
        SELECT r.name AS label, COUNT(sr.user_id) AS count
        FROM recipes r
        LEFT JOIN saved_recipes sr ON sr.recipe_id = r.id
        GROUP BY r.id
        ORDER BY count DESC, r.name
      `).all();
      const monthlyRecipes = db.prepare(`
        SELECT CAST(strftime('%m', created_at) AS INTEGER) AS month, COUNT(*) AS count
        FROM recipes
        WHERE strftime('%Y', created_at) = strftime('%Y', 'now')
        GROUP BY month
      `).all();
      const monthlyUsers = db.prepare(`
        SELECT CAST(strftime('%m', created_at) AS INTEGER) AS month, COUNT(*) AS count
        FROM users
        WHERE strftime('%Y', created_at) = strftime('%Y', 'now')
        GROUP BY month
      `).all();
      return sendJson(response, 200, { categories, savedByRecipe, monthlyRecipes, monthlyUsers });
    }

    if (request.method === "GET" && pathname === "/api/admin/users") {
      return sendJson(response, 200, {
        users: db.prepare(
          "SELECT id, name, email, role, created_at FROM users ORDER BY id DESC"
        ).all(),
      });
    }

    if (request.method === "GET" && pathname === "/api/admin/recipes") {
      return sendJson(response, 200, {
        recipes: db.prepare(
        "SELECT id, name, category, minutes, description, image, created_at FROM recipes ORDER BY id DESC"
        ).all(),
      });
    }

    if (request.method === "POST" && pathname === "/api/admin/recipes") {
      const data = await readJson(request);
      const name = String(data.name || "").trim();
      const category = String(data.category || "").trim();
      const minutes = Number(data.minutes);
      const description = String(data.description || "").trim();
      const image = String(data.image || "assets/chicken-tacos.jpg").trim();
      if (!name || !category || !Number.isInteger(minutes) || minutes < 1 || !description) {
        return sendJson(response, 400, { error: "Retsept maʼlumotlari toʻliq emas." });
      }
      try {
        const result = db.prepare(
          "INSERT INTO recipes (name, category, minutes, description, image, created_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)"
        ).run(name, category, minutes, description, image);
        return sendJson(response, 201, { id: Number(result.lastInsertRowid), name, category, minutes, description, image });
      } catch (error) {
        if (String(error).includes("UNIQUE")) return sendJson(response, 409, { error: "Bu retsept allaqachon mavjud." });
        throw error;
      }
    }

    if (request.method === "PUT" && pathname.startsWith("/api/admin/recipes/")) {
      const id = Number(pathname.split("/").pop());
      const data = await readJson(request);
      const name = String(data.name || "").trim();
      const category = String(data.category || "").trim();
      const minutes = Number(data.minutes);
      const description = String(data.description || "").trim();
      const image = String(data.image || "").trim();
      if (!id || !name || !category || !Number.isInteger(minutes) || minutes < 1 || !description) {
        return sendJson(response, 400, { error: "Retsept maʼlumotlari toʻliq emas." });
      }
      db.prepare(
        "UPDATE recipes SET name=?, category=?, minutes=?, description=?, image=? WHERE id=?"
      ).run(name, category, minutes, description, image || "assets/chicken-tacos.jpg", id);
      return sendJson(response, 200, { ok: true });
    }

    if (request.method === "DELETE" && pathname.startsWith("/api/admin/recipes/")) {
      const id = Number(pathname.split("/").pop());
      db.prepare("DELETE FROM recipes WHERE id = ?").run(id);
      return sendJson(response, 200, { ok: true });
    }

    if (request.method === "DELETE" && pathname.startsWith("/api/admin/users/")) {
      const id = Number(pathname.split("/").pop());
      if (id === admin.id) return sendJson(response, 400, { error: "Oʻzingizni oʻchira olmaysiz." });
      db.prepare("DELETE FROM users WHERE id = ? AND role != 'admin'").run(id);
      return sendJson(response, 200, { ok: true });
    }

    return sendJson(response, 404, { error: "Admin API yoʻli topilmadi." });
  }

  if (request.method === "GET" && pathname === "/api/database") {
    const users = db.prepare(`
      SELECT id, name, email, created_at
      FROM users
      ORDER BY id
    `).all();
    const recipes = db.prepare(`
      SELECT id, name, category, minutes, description, image
      FROM recipes
      ORDER BY id
    `).all();
    const saved = db.prepare(`
      SELECT u.id AS user_id, u.name AS user_name, u.email, r.id AS recipe_id, r.name AS recipe_name
      FROM saved_recipes sr
      JOIN users u ON u.id = sr.user_id
      JOIN recipes r ON r.id = sr.recipe_id
      ORDER BY sr.created_at DESC
    `).all();
    return sendJson(response, 200, { users, recipes, saved });
  }

  if (request.method === "GET" && pathname === "/api/recipes") {
    return sendJson(response, 200, {
      recipes: db.prepare("SELECT id, name, category, minutes, description, image FROM recipes ORDER BY id").all(),
    });
  }

  if (request.method === "POST" && pathname === "/api/register") {
    const data = await readJson(request);
    const name = String(data.name || "").trim();
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");
    if (name.length < 2) return sendJson(response, 400, { error: "Ism kamida 2 belgidan iborat bo‘lishi kerak." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(response, 400, { error: "E-mail noto‘g‘ri." });
    if (password.length < 6) return sendJson(response, 400, { error: "Parol kamida 6 belgidan iborat bo‘lishi kerak." });
    try {
      const result = db.prepare(
        "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)"
      ).run(name, email, hashPassword(password));
      const user = { id: Number(result.lastInsertRowid), name, email, role: "user" };
      const token = createSession(response, user.id);
      return sendJson(response, 201, { user, token });
    } catch (error) {
      if (String(error).includes("UNIQUE")) return sendJson(response, 409, { error: "Bu e-mail allaqachon ro‘yxatdan o‘tgan." });
      throw error;
    }
  }

  if (request.method === "POST" && pathname === "/api/login") {
    const data = await readJson(request);
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.password || "");
    const row = db.prepare("SELECT id, name, email, password_hash, role FROM users WHERE email = ?").get(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return sendJson(response, 401, { error: "E-mail yoki parol noto‘g‘ri." });
    }
    const user = { id: row.id, name: row.name, email: row.email, role: row.role };
    const token = createSession(response, user.id);
    return sendJson(response, 200, { user, token });
  }

  if (request.method === "POST" && pathname === "/api/logout") {
    clearSession(request, response);
    return sendJson(response, 200, { ok: true });
  }

  if (request.method === "GET" && pathname === "/api/me") {
    const user = getUser(request);
    return sendJson(response, 200, { user });
  }

  const user = getUser(request);
  if (!user) return sendJson(response, 401, { error: "Avval tizimga kiring." });

  if (request.method === "GET" && pathname === "/api/saved") {
    const recipes = db.prepare(`
      SELECT r.name
      FROM saved_recipes s
      JOIN recipes r ON r.id = s.recipe_id
      WHERE s.user_id = ?
      ORDER BY s.created_at DESC
    `).all(user.id);
    return sendJson(response, 200, { names: recipes.map(recipe => recipe.name) });
  }

  if (request.method === "PUT" && pathname.startsWith("/api/saved/")) {
    const name = decodeURIComponent(pathname.slice("/api/saved/".length));
    const recipe = db.prepare("SELECT id FROM recipes WHERE name = ?").get(name);
    if (!recipe) return sendJson(response, 404, { error: "Retsept topilmadi." });
    db.prepare("INSERT OR IGNORE INTO saved_recipes (user_id, recipe_id) VALUES (?, ?)").run(user.id, recipe.id);
    return sendJson(response, 200, { saved: true });
  }

  if (request.method === "DELETE" && pathname.startsWith("/api/saved/")) {
    const name = decodeURIComponent(pathname.slice("/api/saved/".length));
    const recipe = db.prepare("SELECT id FROM recipes WHERE name = ?").get(name);
    if (recipe) db.prepare("DELETE FROM saved_recipes WHERE user_id = ? AND recipe_id = ?").run(user.id, recipe.id);
    return sendJson(response, 200, { saved: false });
  }

  return sendJson(response, 404, { error: "API yo‘li topilmadi." });
}

function serveStatic(request, response, pathname) {
  const relativePath = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  const filePath = path.resolve(ROOT, relativePath);
  if (!filePath.startsWith(ROOT + path.sep)) return sendJson(response, 403, { error: "Ruxsat yo‘q." });
  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      return response.end(error.code === "ENOENT" ? "Topilmadi" : "Server xatosi");
    }
    response.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream" });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  setCorsHeaders(request, response);
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }
  try {
    if (url.pathname === "/admin" || url.pathname === "/admin/" || url.pathname === "/admin/index.php") {
      return serveStatic(request, response, "/admin.html");
    }
    if (url.pathname === "/database") {
      return serveStatic(request, response, "/database.html");
    }
    if (url.pathname.startsWith("/api/")) await handleApi(request, response, url.pathname);
    else serveStatic(request, response, url.pathname);
  } catch (error) {
    console.error(error);
    if (!response.headersSent) sendJson(response, 500, { error: "Serverda xatolik yuz berdi." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`MAZALI ishlab turibdi: http://${HOST}:${PORT}`);
});
