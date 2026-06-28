const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const sqlite3 = require('sqlite3').verbose();
const { Server } = require('socket.io');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const dbPath = path.join(__dirname, 'ecommerce.db');
const db = new sqlite3.Database(dbPath);

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);
  socket.on('disconnect', () => {
    console.log('Socket disconnected:', socket.id);
  });
});

async function initDb() {
  await dbRun(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT UNIQUE,
    password TEXT,
    role TEXT
  )`);

  await dbRun(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    description TEXT,
    price REAL,
    stock INTEGER,
    image TEXT
  )`);

  await dbRun(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER,
    userName TEXT,
    total REAL,
    status TEXT,
    createdAt TEXT
  )`);

  await dbRun(`CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    orderId INTEGER,
    productId INTEGER,
    name TEXT,
    price REAL,
    quantity INTEGER
  )`);

  const userCount = await dbGet('SELECT COUNT(*) AS count FROM users');
  if (userCount.count === 0) {
    await dbRun('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)', [
      'Admin', 'admin@shop.com', 'admin123', 'admin'
    ]);
    await dbRun('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)', [
      'User', 'user@shop.com', 'user123', 'user'
    ]);
  }

  const productCount = await dbGet('SELECT COUNT(*) AS count FROM products');
  if (productCount.count === 0) {
    const products = [
      {
        name: 'Blue Jacket',
        description: 'Comfortable jacket for daily wear.',
        price: 49.99,
        stock: 12,
        image: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=600&q=80'
      },
      {
        name: 'Wireless Headphones',
        description: 'Noise-cancelling headphones for clear sound.',
        price: 79.99,
        stock: 8,
        image: 'https://images.unsplash.com/photo-1518444020934-50b8f1c8b54f?auto=format&fit=crop&w=600&q=80'
      },
      {
        name: 'Sneakers',
        description: 'Stylish sneakers with great support.',
        price: 59.99,
        stock: 15,
        image: 'https://images.unsplash.com/photo-1528701800489-20c9f9a15f3b?auto=format&fit=crop&w=600&q=80'
      }
    ];
    for (const product of products) {
      await dbRun(
        'INSERT INTO products (name, description, price, stock, image) VALUES (?, ?, ?, ?, ?)',
        [product.name, product.description, product.price, product.stock, product.image]
      );
    }
  }
}

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await dbGet('SELECT id, name, email, role FROM users WHERE email = ? AND password = ?', [email, password]);
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Login failed' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'All fields are required' });
  }
  try {
    const existing = await dbGet('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }
    const result = await dbRun('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)', [name, email, password, 'user']);
    const user = await dbGet('SELECT id, name, email, role FROM users WHERE id = ?', [result.lastID]);
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Registration failed' });
  }
});

app.get('/api/products', async (req, res) => {
  try {
    const products = await dbAll('SELECT * FROM products');
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: 'Failed to load products' });
  }
});

app.post('/api/products', async (req, res) => {
  const { name, description, price, stock, image, role } = req.body;
  if (role !== 'admin') {
    return res.status(403).json({ message: 'Admin only' });
  }
  try {
    const result = await dbRun(
      'INSERT INTO products (name, description, price, stock, image) VALUES (?, ?, ?, ?, ?)',
      [name, description, Number(price), Number(stock), image || 'https://via.placeholder.com/600x400?text=No+Image']
    );
    const product = await dbGet('SELECT * FROM products WHERE id = ?', [result.lastID]);
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: 'Could not add product' });
  }
});

app.put('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  const { name, description, price, stock, image, role } = req.body;
  if (role !== 'admin') {
    return res.status(403).json({ message: 'Admin only' });
  }
  try {
    const product = await dbGet('SELECT * FROM products WHERE id = ?', [Number(id)]);
    if (!product) {
      return res.status(404).json({ message: 'Not found' });
    }
    await dbRun(
      'UPDATE products SET name = ?, description = ?, price = ?, stock = ?, image = ? WHERE id = ?',
      [name, description, Number(price), Number(stock), image || product.image, Number(id)]
    );
    const updated = await dbGet('SELECT * FROM products WHERE id = ?', [Number(id)]);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Could not update product' });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;
  if (role !== 'admin') {
    return res.status(403).json({ message: 'Admin only' });
  }
  try {
    await dbRun('DELETE FROM products WHERE id = ?', [Number(id)]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: 'Could not delete product' });
  }
});

app.post('/api/orders', async (req, res) => {
  const { user, cart } = req.body;
  if (!user || !cart || cart.length === 0) {
    return res.status(400).json({ message: 'Cart is empty or user not authenticated' });
  }
  try {
    const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const result = await dbRun(
      'INSERT INTO orders (userId, userName, total, status, createdAt) VALUES (?, ?, ?, ?, ?)',
      [user.id, user.name, Number(total.toFixed(2)), 'Processing', new Date().toISOString()]
    );
    const orderId = result.lastID;
    for (const item of cart) {
      await dbRun(
        'INSERT INTO order_items (orderId, productId, name, price, quantity) VALUES (?, ?, ?, ?, ?)',
        [orderId, item.id, item.name, item.price, item.quantity]
      );
      await dbRun('UPDATE products SET stock = stock - ? WHERE id = ?', [item.quantity, item.id]);
    }
    const order = await dbGet('SELECT * FROM orders WHERE id = ?', [orderId]);
    const items = await dbAll('SELECT productId, name, price, quantity FROM order_items WHERE orderId = ?', [orderId]);
    const orderResponse = { ...order, items };
    io.emit('orderCreated', orderResponse);
    res.json(orderResponse);
  } catch (error) {
    res.status(500).json({ message: 'Could not create order' });
  }
});

app.get('/api/orders', async (req, res) => {
  const userId = Number(req.query.userId);
  if (!userId) {
    return res.json([]);
  }
  try {
    const rows = await dbAll(
      `SELECT o.id, o.userId, o.userName, o.total, o.status, o.createdAt,
              oi.productId, oi.name AS productName, oi.price, oi.quantity
       FROM orders o
       JOIN order_items oi ON oi.orderId = o.id
       WHERE o.userId = ?
       ORDER BY o.id DESC`,
      [userId]
    );
    const grouped = rows.reduce((acc, row) => {
      if (!acc[row.id]) {
        acc[row.id] = {
          id: row.id,
          userId: row.userId,
          userName: row.userName,
          total: row.total,
          status: row.status,
          createdAt: row.createdAt,
          items: []
        };
      }
      acc[row.id].items.push({ productId: row.productId, name: row.productName, price: row.price, quantity: row.quantity });
      return acc;
    }, {});
    res.json(Object.values(grouped));
  } catch (error) {
    res.status(500).json({ message: 'Could not fetch orders' });
  }
});

app.put('/api/admin/orders/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, role } = req.body;
  if (role !== 'admin') {
    return res.status(403).json({ message: 'Admin only' });
  }
  try {
    const order = await dbGet('SELECT * FROM orders WHERE id = ?', [Number(id)]);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    await dbRun('UPDATE orders SET status = ? WHERE id = ?', [status, Number(id)]);
    const items = await dbAll('SELECT productId, name, price, quantity FROM order_items WHERE orderId = ?', [Number(id)]);
    const updated = { ...order, status, items };
    io.emit('orderStatusUpdated', updated);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Could not update order status' });
  }
});

app.get('/api/admin/orders', async (req, res) => {
  const role = req.query.role;
  if (role !== 'admin') {
    return res.status(403).json({ message: 'Admin only' });
  }
  try {
    const rows = await dbAll(
      `SELECT o.id, o.userId, o.userName, o.total, o.status, o.createdAt,
              oi.productId, oi.name AS productName, oi.price, oi.quantity
       FROM orders o
       JOIN order_items oi ON oi.orderId = o.id
       ORDER BY o.id DESC`
    );
    const grouped = rows.reduce((acc, row) => {
      if (!acc[row.id]) {
        acc[row.id] = {
          id: row.id,
          userId: row.userId,
          userName: row.userName,
          total: row.total,
          status: row.status,
          createdAt: row.createdAt,
          items: []
        };
      }
      acc[row.id].items.push({ productId: row.productId, name: row.productName, price: row.price, quantity: row.quantity });
      return acc;
    }, {});
    res.json(Object.values(grouped));
  } catch (error) {
    res.status(500).json({ message: 'Could not fetch admin orders' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDb()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database', err);
    process.exit(1);
  });
