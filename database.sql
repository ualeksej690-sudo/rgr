-- Удаляем старую базу и создаём новую
DROP DATABASE IF EXISTS auction_db;
CREATE DATABASE auction_db;
USE auction_db;

-- Таблица пользователей
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    surname VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    nickname VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    balance INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Таблица лотов
CREATE TABLE lots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    seller_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    photo LONGTEXT,
    start_price INT NOT NULL,
    current_price INT NOT NULL,
    end_time DATETIME NOT NULL,
    status ENUM('active','completed','cancelled') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Таблица ставок
CREATE TABLE bids (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lot_id INT NOT NULL,
    user_id INT NOT NULL,
    amount INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lot_id) REFERENCES lots(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Таблица подписок
CREATE TABLE subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    lot_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_sub (user_id, lot_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (lot_id) REFERENCES lots(id) ON DELETE CASCADE
);

-- Таблица комментариев
CREATE TABLE comments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lot_id INT NOT NULL,
    user_id INT NOT NULL,
    text TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lot_id) REFERENCES lots(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Добавляем ОДНОГО пользователя: Алексей Устинов, пароль 1111
INSERT INTO users (name, surname, email, nickname, password, balance) VALUES 
('Алексей', 'Устинов', 'ustinovan17@mail.ru', 'lexa', '$2b$10$rY8vY5bL2wK3xL9mN4pQ6eS7tU8vW9xY0zA1bC2dE3fG4hI5jK6l', 0);

-- Добавляем тестовый лот от Алексея
INSERT INTO lots (seller_id, title, description, start_price, current_price, end_time, status, photo) VALUES
(1, 'iPhone 13 Pro 128GB', 'Отличное состояние, полный комплект, серый', 45000, 45000, DATE_ADD(NOW(), INTERVAL 3 DAY), 'active', 'https://store.storeimages.cdn-apple.com/4668/as-images.apple.com/is/iphone-13-pro-family-hero');

-- Показать пользователя
SELECT 
    id AS 'ID',
    CONCAT(name, ' ', surname) AS 'ФИО',
    email AS 'Email',
    nickname AS 'Псевдоним',
    balance AS 'Баланс',
    created_at AS 'Зарегистрирован'
FROM users;

-- Показать лоты
SELECT 
    l.id AS 'ID лота',
    u.name AS 'Продавец',
    l.title AS 'Название',
    l.current_price AS 'Цена',
    l.end_time AS 'Завершение'
FROM lots l 
JOIN users u ON l.seller_id = u.id;