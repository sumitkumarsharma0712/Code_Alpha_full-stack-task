const express = require('express');
const session = require('express-session');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./database');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY || 'sk_test_4eC39HqLyjWDarjtT1zdp7dc');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(morgan('dev'));
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(session({
  secret: 'aura_ecommerce_secret_key_123987',
  resave: false,
  saveUninitialized: true,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    secure: false, // Set to true if using HTTPS
    sameSite: 'lax'
  }
}));

// Serve static frontend files
app.use(express.static(path.join(__dirname, '../frontend')));

// Authentication Middlewares
const requireAuth = (req, res, next) => {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  next();
};

const requireAdmin = (req, res, next) => {
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
  }
  next();
};

// ==========================================
// AUTHENTICATION ENDPOINTS
// ==========================================

// Register a new user
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required.' });
  }

  try {
    // Check if user already exists
    const existingUser = await db.get('SELECT * FROM Users WHERE email = ?', [email]);
    if (existingUser) {
      return res.status(400).json({ error: 'An account with this email already exists.' });
    }

    // Hash password and save user
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    
    const result = await db.run(
      'INSERT INTO Users (name, email, password, role) VALUES (?, ?, ?, ?)',
      [name, email.toLowerCase(), hashedPassword, 'user']
    );

    // Get newly created user info (excluding password)
    const newUser = { id: result.lastID, name, email: email.toLowerCase(), role: 'user' };
    
    // Auto-login user
    req.session.user = newUser;
    res.status(201).json({ message: 'User registered successfully.', user: newUser });
  } catch (err) {
    res.status(500).json({ error: 'Failed to register user. ' + err.message });
  }
});

// Login user
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const user = await db.get('SELECT * FROM Users WHERE email = ?', [email.toLowerCase()]);
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // Save to session
    req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    res.json({ message: 'Logged in successfully.', user: req.session.user });
  } catch (err) {
    res.status(500).json({ error: 'Login failed. ' + err.message });
  }
});

// Logout user
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      return res.status(500).json({ error: 'Could not log out. Please try again.' });
    }
    res.clearCookie('connect.sid');
    res.json({ message: 'Logged out successfully.' });
  });
});

// Get current user profile
app.get('/api/auth/me', (req, res) => {
  if (req.session.user) {
    res.json({ user: req.session.user });
  } else {
    res.status(401).json({ error: 'Not authenticated.' });
  }
});

// ==========================================
// PRODUCTS ENDPOINTS
// ==========================================

// Fetch list of products (with search & category filtering)
app.get('/api/products', async (req, res) => {
  const { search, category } = req.query;
  try {
    let sql = 'SELECT * FROM Products';
    let params = [];

    if (search && category) {
      sql += ' WHERE (name LIKE ? OR description LIKE ?) AND category = ?';
      params = [`%${search}%`, `%${search}%`, category];
    } else if (search) {
      sql += ' WHERE name LIKE ? OR description LIKE ?';
      params = [`%${search}%`, `%${search}%`];
    } else if (category) {
      sql += ' WHERE category = ?';
      params = [category];
    }

    const products = await db.all(sql, params);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch products. ' + err.message });
  }
});

// Fetch detailed product (including reviews)
app.get('/api/products/:id', async (req, res) => {
  const productId = req.params.id;
  try {
    const product = await db.get('SELECT * FROM Products WHERE id = ?', [productId]);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    // Fetch product reviews
    const reviews = await db.all('SELECT * FROM Reviews WHERE product_id = ? ORDER BY created_at DESC', [productId]);
    res.json({ ...product, reviews });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch product details. ' + err.message });
  }
});

// Add a review to a product
app.post('/api/products/:id/reviews', requireAuth, async (req, res) => {
  const productId = req.params.id;
  const { rating, comment } = req.body;
  const user = req.session.user;

  if (!rating || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
  }

  try {
    // Check product exists
    const product = await db.get('SELECT * FROM Products WHERE id = ?', [productId]);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    await db.run(
      'INSERT INTO Reviews (product_id, user_id, user_name, rating, comment) VALUES (?, ?, ?, ?, ?)',
      [productId, user.id, user.name, rating, comment || '']
    );

    res.status(201).json({ message: 'Review added successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add review. ' + err.message });
  }
});

// ==========================================
// SHOPPING CART ENDPOINTS (Session-backed)
// ==========================================

// Get shopping cart contents
app.get('/api/cart', async (req, res) => {
  req.session.cart = req.session.cart || [];
  try {
    const populatedCart = [];
    for (const item of req.session.cart) {
      const product = await db.get('SELECT id, name, description, price, stock, image, category FROM Products WHERE id = ?', [item.productId]);
      if (product) {
        populatedCart.push({
          product,
          quantity: item.quantity
        });
      }
    }
    res.json(populatedCart);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load cart. ' + err.message });
  }
});

// Add/Update item in shopping cart
app.post('/api/cart', async (req, res) => {
  req.session.cart = req.session.cart || [];
  const { productId, quantity } = req.body;

  if (!productId || typeof quantity !== 'number' || quantity < 1) {
    return res.status(400).json({ error: 'Invalid product ID or quantity.' });
  }

  try {
    const product = await db.get('SELECT * FROM Products WHERE id = ?', [productId]);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    if (product.stock < quantity) {
      return res.status(400).json({ error: `Insufficient stock. Only ${product.stock} items available.` });
    }

    const itemIndex = req.session.cart.findIndex(item => item.productId == productId);
    if (itemIndex > -1) {
      // Update quantity
      req.session.cart[itemIndex].quantity = quantity;
    } else {
      // Add new item
      req.session.cart.push({ productId: Number(productId), quantity });
    }

    res.json({ message: 'Cart updated successfully.', cart: req.session.cart });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update cart. ' + err.message });
  }
});

// Remove item from shopping cart
app.delete('/api/cart/:productId', (req, res) => {
  req.session.cart = req.session.cart || [];
  const productId = req.params.productId;

  const itemIndex = req.session.cart.findIndex(item => item.productId == productId);
  if (itemIndex > -1) {
    req.session.cart.splice(itemIndex, 1);
    res.json({ message: 'Item removed from cart.', cart: req.session.cart });
  } else {
    res.status(404).json({ error: 'Product not found in cart.' });
  }
});

// Create Stripe Payment Intent
app.post('/api/payment/create-payment-intent', requireAuth, async (req, res) => {
  req.session.cart = req.session.cart || [];
  if (req.session.cart.length === 0) {
    return res.status(400).json({ error: 'Cannot checkout with an empty cart.' });
  }

  try {
    let subtotal = 0;
    for (const item of req.session.cart) {
      const product = await db.get('SELECT price FROM Products WHERE id = ?', [item.productId]);
      if (!product) {
        return res.status(400).json({ error: `Product ID ${item.productId} no longer exists.` });
      }
      subtotal += product.price * item.quantity;
    }

    const isFreeShipping = subtotal >= 150;
    const shipping = isFreeShipping ? 0 : 15.00;
    const tax = subtotal * 0.08;
    const totalAmount = subtotal + shipping + tax;
    const amountInCents = Math.round(totalAmount * 100);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency: 'usd',
      payment_method_types: ['card'],
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || 'pk_test_TYooMQauvdEDq54NiTphI7jx'
    });
  } catch (err) {
    res.status(500).json({ error: 'Stripe Payment Intent initialization failed. ' + err.message });
  }
});

// ==========================================
// ORDER PROCESSING ENDPOINTS
// ==========================================

// Place an order (Checkout)
app.post('/api/orders', requireAuth, async (req, res) => {
  req.session.cart = req.session.cart || [];
  if (req.session.cart.length === 0) {
    return res.status(400).json({ error: 'Cannot checkout with an empty cart.' });
  }

  const user = req.session.user;

  try {
    // 1. Validate all cart items and stock levels
    const cartItems = [];
    let totalPrice = 0;

    for (const item of req.session.cart) {
      const product = await db.get('SELECT * FROM Products WHERE id = ?', [item.productId]);
      if (!product) {
        return res.status(400).json({ error: `Product ID ${item.productId} no longer exists.` });
      }
      if (product.stock < item.quantity) {
        return res.status(400).json({ error: `Insufficient stock for '${product.name}'. Available: ${product.stock}, Requested: ${item.quantity}` });
      }
      cartItems.push({ product, quantity: item.quantity });
      totalPrice += product.price * item.quantity;
    }

    // 2. Create the Order
    const orderResult = await db.run(
      'INSERT INTO Orders (user_id, total_price, status) VALUES (?, ?, ?)',
      [user.id, totalPrice, 'pending']
    );
    const orderId = orderResult.lastID;

    // 3. Create OrderItems & Update stock counts
    for (const item of cartItems) {
      // Save item link
      await db.run(
        'INSERT INTO OrderItems (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
        [orderId, item.product.id, item.quantity, item.product.price]
      );
      // Reduce stock
      const newStock = item.product.stock - item.quantity;
      await db.run('UPDATE Products SET stock = ? WHERE id = ?', [newStock, item.product.id]);
    }

    // 4. Clear the cart session
    req.session.cart = [];

    res.status(201).json({ message: 'Order placed successfully.', orderId });
  } catch (err) {
    res.status(500).json({ error: 'Failed to process order. ' + err.message });
  }
});

// Fetch order history for logged-in user
app.get('/api/orders', requireAuth, async (req, res) => {
  const user = req.session.user;
  try {
    const orders = await db.all('SELECT * FROM Orders WHERE user_id = ? ORDER BY created_at DESC', [user.id]);
    
    // Populate items for each order
    const populatedOrders = [];
    for (const order of orders) {
      const items = await db.all(
        'SELECT oi.*, p.name as product_name, p.image as product_image FROM OrderItems oi JOIN Products p ON oi.product_id = p.id WHERE oi.order_id = ?',
        [order.id]
      );
      populatedOrders.push({
        ...order,
        items
      });
    }
    res.json(populatedOrders);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch order history. ' + err.message });
  }
});

// ==========================================
// ADMINISTRATOR DASHBOARD ENDPOINTS
// ==========================================

// Get dashboard statistics
app.get('/api/admin/stats', requireAuth, requireAdmin, async (req, res) => {
  try {
    const totalOrdersRow = await db.get('SELECT COUNT(*) as count FROM Orders');
    const totalRevenueRow = await db.get('SELECT SUM(total_price) as sum FROM Orders WHERE status != "cancelled"');
    const totalProductsRow = await db.get('SELECT COUNT(*) as count FROM Products');
    const lowStockRow = await db.get('SELECT COUNT(*) as count FROM Products WHERE stock <= 5');

    res.json({
      totalOrders: totalOrdersRow ? totalOrdersRow.count : 0,
      totalRevenue: totalRevenueRow && totalRevenueRow.sum ? totalRevenueRow.sum : 0.0,
      totalProducts: totalProductsRow ? totalProductsRow.count : 0,
      lowStockCount: lowStockRow ? lowStockRow.count : 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch admin stats. ' + err.message });
  }
});

// Fetch all orders in the system (Admin only)
app.get('/api/admin/orders', requireAuth, requireAdmin, async (req, res) => {
  try {
    const orders = await db.all('SELECT o.*, u.name as user_name, u.email as user_email FROM Orders o JOIN Users u ON o.user_id = u.id ORDER BY o.created_at DESC');
    const populatedOrders = [];
    for (const order of orders) {
      const items = await db.all(
        'SELECT oi.*, p.name as product_name, p.image as product_image FROM OrderItems oi JOIN Products p ON oi.product_id = p.id WHERE oi.order_id = ?',
        [order.id]
      );
      populatedOrders.push({
        ...order,
        items
      });
    }
    res.json(populatedOrders);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch all orders. ' + err.message });
  }
});

// Update order status (Admin only)
app.put('/api/admin/orders/:id/status', requireAuth, requireAdmin, async (req, res) => {
  const orderId = req.params.id;
  const { status } = req.body;

  const validStatuses = ['pending', 'shipped', 'delivered', 'cancelled'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid order status value.' });
  }

  try {
    const order = await db.get('SELECT * FROM Orders WHERE id = ?', [orderId]);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    await db.run('UPDATE Orders SET status = ? WHERE id = ?', [status, orderId]);
    res.json({ message: `Order status updated to '${status}' successfully.` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update order status. ' + err.message });
  }
});

// Create a new product (Admin only)
app.post('/api/admin/products', requireAuth, requireAdmin, async (req, res) => {
  const { name, description, price, stock, image, category } = req.body;
  if (!name || !price || stock === undefined || !image || !category) {
    return res.status(400).json({ error: 'Name, price, stock, image URL, and category are required.' });
  }

  try {
    const result = await db.run(
      'INSERT INTO Products (name, description, price, stock, image, category) VALUES (?, ?, ?, ?, ?, ?)',
      [name, description || '', price, stock, image, category]
    );
    res.status(201).json({ message: 'Product created successfully.', productId: result.lastID });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create product. ' + err.message });
  }
});

// Update an existing product (Admin only)
app.put('/api/admin/products/:id', requireAuth, requireAdmin, async (req, res) => {
  const productId = req.params.id;
  const { name, description, price, stock, image, category } = req.body;

  if (!name || !price || stock === undefined || !image || !category) {
    return res.status(400).json({ error: 'Name, price, stock, image URL, and category are required.' });
  }

  try {
    const product = await db.get('SELECT * FROM Products WHERE id = ?', [productId]);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    await db.run(
      'UPDATE Products SET name = ?, description = ?, price = ?, stock = ?, image = ?, category = ? WHERE id = ?',
      [name, description || '', price, stock, image, category, productId]
    );
    res.json({ message: 'Product updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update product. ' + err.message });
  }
});

// Delete a product (Admin only)
app.delete('/api/admin/products/:id', requireAuth, requireAdmin, async (req, res) => {
  const productId = req.params.id;
  try {
    const product = await db.get('SELECT * FROM Products WHERE id = ?', [productId]);
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    await db.run('DELETE FROM Products WHERE id = ?', [productId]);
    res.json({ message: 'Product deleted successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete product. ' + err.message });
  }
});

// Fallback for SPA routing/File Serve: Redirect index queries
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running in development mode on http://localhost:${PORT}`);
});
