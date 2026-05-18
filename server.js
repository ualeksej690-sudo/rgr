const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const bcrypt = require("bcrypt");
const path = require("path");

console.log("1. Запуск сервера...");

const app = express();

console.log("2. Express создан");

app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.static(path.join(__dirname, "public")));

console.log("3. Middleware настроен");

const db = mysql
  .createPool({
    host: "localhost",
    user: "root",
    password: "1111",
    database: "auction_db",
    connectionLimit: 10,
  })
  .promise();

console.log("4. Пул создан, пробуем подключиться...");

db.getConnection()
  .then((c) => {
    console.log("✅ MySQL подключен");
    c.release();
  })
  .catch((e) => {
    console.error("❌ Ошибка MySQL:", e.message);
  });

// Регистрация
app.post("/api/register", async (req, res) => {
  try {
    const { name, surname, email, nickname, password } = req.body;

    console.log("📝 Регистрация:", email);

    const [existing] = await db.query(
      "SELECT id FROM users WHERE email = ? OR nickname = ?",
      [email, nickname],
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: "Email или псевдоним уже занят" });
    }

    const hash = await bcrypt.hash(password, 10);

    const [result] = await db.query(
      "INSERT INTO users (name, surname, email, nickname, password, balance) VALUES (?, ?, ?, ?, ?, 0)",
      [name, surname, email, nickname, hash],
    );

    const [user] = await db.query(
      "SELECT id, name, surname, email, nickname, balance FROM users WHERE id = ?",
      [result.insertId],
    );

    console.log("✅ Пользователь создан:", user[0].id);
    res.json({ user: user[0] });
  } catch (e) {
    console.error("❌ Ошибка регистрации:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Вход
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log("🔑 Попытка входа:", email);

    const [users] = await db.query("SELECT * FROM users WHERE email = ?", [
      email,
    ]);

    if (users.length === 0) {
      return res.status(401).json({ error: "Неверный email или пароль" });
    }

    const user = users[0];
    const ok = await bcrypt.compare(password, user.password);

    if (!ok) {
      return res.status(401).json({ error: "Неверный email или пароль" });
    }

    delete user.password;
    console.log("✅ Вход выполнен:", user.id);
    res.json({ user });
  } catch (e) {
    console.error("❌ Ошибка входа:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Все лоты
app.get("/api/lots", async (req, res) => {
  try {
    const [lots] = await db.query(`
            SELECT l.*, u.nickname 
            FROM lots l 
            JOIN users u ON l.seller_id = u.id 
            WHERE l.status = 'active' AND l.end_time > NOW() 
            ORDER BY l.created_at DESC
        `);

    const formattedLots = lots.map((lot) => ({
      ...lot,
      end_time: new Date(lot.end_time).toLocaleString("ru-RU"),
    }));

    res.json(formattedLots);
  } catch (e) {
    console.error("❌ Ошибка загрузки лотов:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Один лот
app.get("/api/lots/:id", async (req, res) => {
  try {
    const [lots] = await db.query(
      `SELECT l.*, u.nickname 
             FROM lots l 
             JOIN users u ON l.seller_id = u.id 
             WHERE l.id = ?`,
      [req.params.id],
    );

    if (lots.length === 0) {
      return res.status(404).json({ error: "Лот не найден" });
    }

    const lot = lots[0];

    const [bids] = await db.query(
      `SELECT b.*, u.nickname 
             FROM bids b 
             JOIN users u ON b.user_id = u.id 
             WHERE b.lot_id = ? 
             ORDER BY b.amount DESC, b.created_at ASC`,
      [req.params.id],
    );

    const [comments] = await db.query(
      `SELECT c.*, u.nickname 
             FROM comments c 
             JOIN users u ON c.user_id = u.id 
             WHERE c.lot_id = ? 
             ORDER BY c.created_at DESC`,
      [req.params.id],
    );

    res.json({
      ...lot,
      end_time: new Date(lot.end_time).toLocaleString("ru-RU"),
      bids,
      comments,
    });
  } catch (e) {
    console.error("❌ Ошибка загрузки лота:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Создать лот
app.post("/api/lots", async (req, res) => {
  try {
    const { title, description, price, photo, end_hours, seller_id } = req.body;

    console.log("📦 Создание лота:", title);

    const end = new Date();
    end.setHours(end.getHours() + (parseInt(end_hours) || 24));

    const [result] = await db.query(
      "INSERT INTO lots (seller_id, title, description, photo, start_price, current_price, end_time) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [seller_id, title, description || "", photo || null, price, price, end],
    );

    console.log("✅ Лот создан, ID:", result.insertId);
    res.json({ id: result.insertId, message: "Лот создан" });
  } catch (e) {
    console.error("❌ Ошибка создания лота:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Ставка (ИСПРАВЛЕНО - INSERT вместо UPDATE)
app.post("/api/bids", async (req, res) => {
  try {
    const { lot_id, user_id, amount } = req.body;

    console.log("💰 Ставка:", { lot_id, user_id, amount });

    // Проверяем существование лота
    const [lots] = await db.query(
      'SELECT * FROM lots WHERE id = ? AND status = "active" AND end_time > NOW()',
      [lot_id],
    );

    if (lots.length === 0) {
      return res.status(400).json({ error: "Лот не активен или завершен" });
    }

    const lot = lots[0];

    // Проверяем сумму ставки
    if (amount <= lot.current_price) {
      return res
        .status(400)
        .json({ error: "Ставка должна быть выше текущей цены" });
    }

    // Проверяем баланс пользователя
    const [users] = await db.query("SELECT balance FROM users WHERE id = ?", [
      user_id,
    ]);
    if (users.length === 0) {
      return res.status(400).json({ error: "Пользователь не найден" });
    }

    if (users[0].balance < amount) {
      return res.status(400).json({ error: "Недостаточно средств на балансе" });
    }

    // СОЗДАЁМ НОВУЮ СТАВКУ (INSERT, не UPDATE)
    const [result] = await db.query(
      "INSERT INTO bids (lot_id, user_id, amount) VALUES (?, ?, ?)",
      [lot_id, user_id, amount],
    );

    console.log("✅ Ставка создана, ID:", result.insertId);

    // Обновляем текущую цену лота
    await db.query("UPDATE lots SET current_price = ? WHERE id = ?", [
      amount,
      lot_id,
    ]);

    res.json({
      message: "Ставка принята",
      bid_id: result.insertId,
    });
  } catch (e) {
    console.error("❌ Ошибка ставки:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Подписки
app.post("/api/subscriptions", async (req, res) => {
  try {
    const { user_id, lot_id } = req.body;

    console.log("🔔 Подписка:", { user_id, lot_id });

    await db.query(
      "INSERT IGNORE INTO subscriptions (user_id, lot_id) VALUES (?, ?)",
      [user_id, lot_id],
    );

    res.json({ message: "Подписка добавлена" });
  } catch (e) {
    console.error("❌ Ошибка подписки:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

app.get("/api/subscriptions/:uid", async (req, res) => {
  try {
    const [lots] = await db.query(
      `SELECT l.* 
             FROM lots l 
             JOIN subscriptions s ON l.id = s.lot_id 
             WHERE s.user_id = ? AND l.status = 'active' 
             ORDER BY l.end_time ASC`,
      [req.params.uid],
    );

    const formattedLots = lots.map((lot) => ({
      ...lot,
      end_time: new Date(lot.end_time).toLocaleString("ru-RU"),
    }));

    res.json(formattedLots);
  } catch (e) {
    console.error("❌ Ошибка загрузки подписок:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Комментарии
app.post("/api/comments", async (req, res) => {
  try {
    const { lot_id, user_id, text } = req.body;

    console.log("💬 Комментарий:", { lot_id, user_id });

    await db.query(
      "INSERT INTO comments (lot_id, user_id, text) VALUES (?, ?, ?)",
      [lot_id, user_id, text],
    );

    res.json({ message: "Комментарий добавлен" });
  } catch (e) {
    console.error("❌ Ошибка комментария:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Профиль
app.get("/api/user/:uid/bids", async (req, res) => {
  try {
    const [bids] = await db.query(
      `SELECT b.*, l.title 
             FROM bids b 
             JOIN lots l ON b.lot_id = l.id 
             WHERE b.user_id = ? AND l.status = 'active' 
             ORDER BY b.created_at DESC`,
      [req.params.uid],
    );

    res.json(bids);
  } catch (e) {
    console.error("❌ Ошибка ставок пользователя:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Пополнение баланса
app.post("/api/user/:uid/balance", async (req, res) => {
  try {
    const { amount } = req.body;
    const uid = req.params.uid;

    console.log("💵 Пополнение баланса:", { uid, amount });

    await db.query("UPDATE users SET balance = balance + ? WHERE id = ?", [
      amount,
      uid,
    ]);

    const [users] = await db.query("SELECT balance FROM users WHERE id = ?", [
      uid,
    ]);

    console.log("✅ Новый баланс:", users[0].balance);
    res.json({ balance: users[0].balance });
  } catch (e) {
    console.error("❌ Ошибка пополнения:", e);
    res.status(500).json({ error: "Ошибка сервера" });
  }
});

// Главная страница
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

console.log("5. Запускаем сервер на порту 3000...");

app.listen(3000, () => {
  console.log("🚀 Сервер запущен: http://localhost:3000");
});
