const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

let db;
let isSQLite = false;

// Mock SQL JSON Fallback Database class
class JsonFallbackDatabase {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = {
      users: [],
      products: [],
      orders: [],
      orderItems: [],
      reviews: []
    };
    this.load();
  }

  load() {
    if (fs.existsSync(this.filePath)) {
      try {
        const content = fs.readFileSync(this.filePath, 'utf8');
        this.data = JSON.parse(content);
      } catch (err) {
        console.error("Error reading JSON fallback database:", err);
      }
    } else {
      this.save();
    }
  }

  save() {
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      try {
        const lower = sql.toLowerCase().trim();
        if (lower.startsWith('select * from products')) {
          let list = [...this.data.products];
          if (lower.includes('where')) {
            const p0 = params[0];
            const p1 = params[1] || p0;
            if (lower.includes('like') && lower.includes('category')) {
              const searchTerm = String(p0).replace(/%/g, '').toLowerCase();
              const categoryTerm = String(p1).toLowerCase();
              list = list.filter(p => 
                (p.name.toLowerCase().includes(searchTerm) || p.description.toLowerCase().includes(searchTerm)) &&
                p.category.toLowerCase() === categoryTerm
              );
            } else if (lower.includes('like')) {
              const searchTerm = String(p0).replace(/%/g, '').toLowerCase();
              list = list.filter(p => 
                p.name.toLowerCase().includes(searchTerm) || p.description.toLowerCase().includes(searchTerm)
              );
            } else if (lower.includes('category =')) {
              const categoryTerm = String(p0).toLowerCase();
              list = list.filter(p => p.category.toLowerCase() === categoryTerm);
            }
          }
          resolve(list);
        } else if (lower.startsWith('select * from reviews')) {
          const productId = params[0];
          const list = this.data.reviews.filter(r => r.product_id == productId);
          resolve(list);
        } else if (lower.startsWith('select * from orders')) {
          let list = [...this.data.orders];
          if (lower.includes('where user_id =')) {
            const userId = params[0];
            list = list.filter(o => o.user_id == userId);
          }
          resolve(list);
        } else if (lower.startsWith('select * from orderitems')) {
          const orderId = params[0];
          const list = this.data.orderItems.filter(oi => oi.order_id == orderId);
          resolve(list);
        } else {
          resolve([]);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      try {
        const lower = sql.toLowerCase().trim();
        if (lower.includes('from users where email =')) {
          const email = params[0].toLowerCase();
          const user = this.data.users.find(u => u.email.toLowerCase() === email);
          resolve(user || null);
        } else if (lower.includes('from users where id =')) {
          const id = params[0];
          const user = this.data.users.find(u => u.id == id);
          resolve(user || null);
        } else if (lower.includes('from products where id =')) {
          const id = params[0];
          const product = this.data.products.find(p => p.id == id);
          resolve(product || null);
        } else if (lower.includes('from orders where id =')) {
          const id = params[0];
          const order = this.data.orders.find(o => o.id == id);
          resolve(order || null);
        } else {
          resolve(null);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      try {
        const lower = sql.toLowerCase().trim();
        let lastID = undefined;
        let changes = 0;

        if (lower.startsWith('insert into users')) {
          const id = this.data.users.length > 0 ? Math.max(...this.data.users.map(u => u.id)) + 1 : 1;
          const [name, email, password, role] = params;
          const user = { id, name, email, password, role: role || 'user' };
          this.data.users.push(user);
          lastID = id;
          changes = 1;
          this.save();
        } else if (lower.startsWith('insert into products')) {
          const id = this.data.products.length > 0 ? Math.max(...this.data.products.map(p => p.id)) + 1 : 1;
          const [name, description, price, stock, image, category] = params;
          const product = { id, name, description, price: Number(price), stock: Number(stock), image, category };
          this.data.products.push(product);
          lastID = id;
          changes = 1;
          this.save();
        } else if (lower.startsWith('insert into orders')) {
          const id = this.data.orders.length > 0 ? Math.max(...this.data.orders.map(o => o.id)) + 1 : 1;
          const [user_id, total_price, status] = params;
          const order = { 
            id, 
            user_id: Number(user_id), 
            total_price: Number(total_price), 
            status: status || 'pending', 
            created_at: new Date().toISOString() 
          };
          this.data.orders.push(order);
          lastID = id;
          changes = 1;
          this.save();
        } else if (lower.startsWith('insert into orderitems')) {
          const id = this.data.orderItems.length > 0 ? Math.max(...this.data.orderItems.map(oi => oi.id)) + 1 : 1;
          const [order_id, product_id, quantity, price] = params;
          const item = { id, order_id: Number(order_id), product_id: Number(product_id), quantity: Number(quantity), price: Number(price) };
          this.data.orderItems.push(item);
          lastID = id;
          changes = 1;
          this.save();
        } else if (lower.startsWith('insert into reviews')) {
          const id = this.data.reviews.length > 0 ? Math.max(...this.data.reviews.map(r => r.id)) + 1 : 1;
          const [product_id, user_id, user_name, rating, comment] = params;
          const review = { 
            id, 
            product_id: Number(product_id), 
            user_id: Number(user_id), 
            user_name, 
            rating: Number(rating), 
            comment, 
            created_at: new Date().toISOString() 
          };
          this.data.reviews.push(review);
          lastID = id;
          changes = 1;
          this.save();
        } else if (lower.startsWith('update products set stock =')) {
          const [stock, id] = params;
          const product = this.data.products.find(p => p.id == id);
          if (product) {
            product.stock = Number(stock);
            changes = 1;
            this.save();
          }
        } else if (lower.startsWith('update products set name =')) {
          const [name, description, price, stock, image, category, id] = params;
          const product = this.data.products.find(p => p.id == id);
          if (product) {
            product.name = name;
            product.description = description;
            product.price = Number(price);
            product.stock = Number(stock);
            product.image = image;
            product.category = category;
            changes = 1;
            this.save();
          }
        } else if (lower.startsWith('update orders set status =')) {
          const [status, id] = params;
          const order = this.data.orders.find(o => o.id == id);
          if (order) {
            order.status = status;
            changes = 1;
            this.save();
          }
        } else if (lower.startsWith('delete from products where id =')) {
          const id = params[0];
          const initialLength = this.data.products.length;
          this.data.products = this.data.products.filter(p => p.id != id);
          changes = initialLength - this.data.products.length;
          this.save();
        }
        resolve({ lastID, changes });
      } catch (err) {
        reject(err);
      }
    });
  }
}

// Try initializing SQLite
try {
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.join(__dirname, 'ecommerce.db');
  const sqliteDb = new sqlite3.Database(dbPath);

  db = {
    all: (sql, params = []) => new Promise((resolve, reject) => {
      sqliteDb.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
    }),
    get: (sql, params = []) => new Promise((resolve, reject) => {
      sqliteDb.get(sql, params, (err, row) => err ? reject(err) : resolve(row || null));
    }),
    run: (sql, params = []) => new Promise((resolve, reject) => {
      sqliteDb.run(sql, params, function(err) {
        err ? reject(err) : resolve({ lastID: this.lastID, changes: this.changes });
      });
    }),
    close: () => new Promise((resolve, reject) => {
      sqliteDb.close((err) => err ? reject(err) : resolve());
    })
  };
  isSQLite = true;
  console.log("Database: Loaded SQLite3 driver successfully.");
} catch (error) {
  console.warn("Database: SQLite3 driver load failed. Falling back to JSON database file. Details:", error.message);
  
  const jsonPath = path.join(__dirname, 'db.json');
  const fallbackDb = new JsonFallbackDatabase(jsonPath);
  
  db = {
    all: (sql, params) => fallbackDb.all(sql, params),
    get: (sql, params) => fallbackDb.get(sql, params),
    run: (sql, params) => fallbackDb.run(sql, params),
    close: () => Promise.resolve()
  };
}

// Initialize tables and seed mock data
async function initDatabase() {
  try {
    if (isSQLite) {
      // Create tables for SQLite
      await db.run(`CREATE TABLE IF NOT EXISTS Users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'user'
      )`);

      await db.run(`CREATE TABLE IF NOT EXISTS Products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        stock INTEGER NOT NULL,
        image TEXT,
        category TEXT
      )`);

      await db.run(`CREATE TABLE IF NOT EXISTS Orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        total_price REAL NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES Users(id)
      )`);

      await db.run(`CREATE TABLE IF NOT EXISTS OrderItems (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER,
        product_id INTEGER,
        quantity INTEGER NOT NULL,
        price REAL NOT NULL,
        FOREIGN KEY(order_id) REFERENCES Orders(id),
        FOREIGN KEY(product_id) REFERENCES Products(id)
      )`);

      await db.run(`CREATE TABLE IF NOT EXISTS Reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER,
        user_id INTEGER,
        user_name TEXT NOT NULL,
        rating INTEGER NOT NULL,
        comment TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(product_id) REFERENCES Products(id),
        FOREIGN KEY(user_id) REFERENCES Users(id)
      )`);
    }

    // Check if seeding is needed (no users or no products)
    const userCountRow = await db.get("SELECT COUNT(*) as count FROM Users");
    const userCount = userCountRow ? userCountRow.count : 0;
    
    const productCountRow = await db.get("SELECT COUNT(*) as count FROM Products");
    const productCount = productCountRow ? productCountRow.count : 0;

    const salt = await bcrypt.genSalt(10);
    
    // Seed Users if empty
    if (userCount === 0) {
      const hashedAdminPassword = await bcrypt.hash("admin123", salt);
      const hashedUserPassword = await bcrypt.hash("user123", salt);
      
      await db.run("INSERT INTO Users (name, email, password, role) VALUES (?, ?, ?, ?)", [
        "Store Admin",
        "admin@aurashop.com",
        hashedAdminPassword,
        "admin"
      ]);
      
      await db.run("INSERT INTO Users (name, email, password, role) VALUES (?, ?, ?, ?)", [
        "John Doe",
        "user@aurashop.com",
        hashedUserPassword,
        "user"
      ]);
      
      console.log("Database: Default users seeded successfully.");
    }

    // Seed Products if empty
    if (productCount === 0) {
      const mockProducts = [
        {
          name: "Aura SoundLink Wireless Headphones",
          description: "Immersive high-fidelity audio featuring active hybrid noise cancellation, plush memory foam earcups, and a stunning 40-hour battery life. Perfect for focus, travel, and audio enthusiasts.",
          price: 199.99,
          stock: 15,
          image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500&auto=format&fit=crop",
          category: "Electronics"
        },
        {
          name: "Aura Type-M Mechanical Keyboard",
          description: "A premium tactile mechanical keyboard with custom linear switches, solid aluminum frame, custom per-key RGB backlighting, and hot-swappable sockets. Designed for smooth typing and gaming perfection.",
          price: 129.99,
          stock: 20,
          image: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=500&auto=format&fit=crop",
          category: "Electronics"
        },
        {
          name: "Aura Chronos Smart Watch",
          description: "Track your health and style seamlessly with an always-on AMOLED crystal display, advanced heart rate & sleep tracking, 50m water resistance, and up to 10 days of battery life.",
          price: 249.99,
          stock: 10,
          image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500&auto=format&fit=crop",
          category: "Electronics"
        },
        {
          name: "Aura Nomad Leather Backpack",
          description: "Handcrafted from water-resistant full-grain leather, featuring a padded 16-inch laptop compartment, hidden security pockets, and magnetic quick-access buckles for the modern commuter.",
          price: 89.99,
          stock: 25,
          image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=500&auto=format&fit=crop",
          category: "Accessories"
        },
        {
          name: "Aura Hydro Flask Water Bottle",
          description: "Double-walled vacuum insulated stainless steel bottle that keeps your cold drinks ice-cold for 24 hours, or hot beverages steaming hot for 12 hours. Sleek sweat-free matte finish.",
          price: 34.99,
          stock: 50,
          image: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=500&auto=format&fit=crop",
          category: "Accessories"
        },
        {
          name: "Aura Premium Cotton Hoodie",
          description: "Ultrasoft organic cotton blend hoodie featuring a relaxed fit, drop-shoulder stitching, warm fleece inner layer, and double-lined hood. Pre-shrunk and built to last.",
          price: 59.99,
          stock: 30,
          image: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=500&auto=format&fit=crop",
          category: "Apparel"
        },
        {
          name: "Aura Ergonomic Office Chair",
          description: "Fully adjustable ergonomic desk chair featuring dynamic lumbar support, breathable mesh backrest, 3D armrests, and synchronous tilt mechanism for long-lasting working comfort.",
          price: 349.99,
          stock: 8,
          image: "https://images.unsplash.com/photo-1505797149-43b0069ec26b?w=500&auto=format&fit=crop",
          category: "Home"
        },
        {
          name: "Aura Ceramic Pour-Over Dripper",
          description: "Artisan-crafted ceramic coffee dripper designed to facilitate optimal heat retention and extraction speed. Provides a clean, full-bodied cup of specialty coffee every morning.",
          price: 24.99,
          stock: 40,
          image: "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500&auto=format&fit=crop",
          category: "Home"
        }
      ];

      for (const p of mockProducts) {
        await db.run(
          "INSERT INTO Products (name, description, price, stock, image, category) VALUES (?, ?, ?, ?, ?, ?)",
          [p.name, p.description, p.price, p.stock, p.image, p.category]
        );
      }

      // Seed some initial reviews
      await db.run("INSERT INTO Reviews (product_id, user_id, user_name, rating, comment) VALUES (?, ?, ?, ?, ?)", [
        1, 2, "John Doe", 5, "These headphones are absolutely stunning! The noise cancellation is perfect for focus, and they are so comfortable to wear all day long."
      ]);
      await db.run("INSERT INTO Reviews (product_id, user_id, user_name, rating, comment) VALUES (?, ?, ?, ?, ?)", [
        1, 1, "Store Admin", 4, "Great high fidelity sounds. Highly recommended product from our store catalog."
      ]);
      await db.run("INSERT INTO Reviews (product_id, user_id, user_name, rating, comment) VALUES (?, ?, ?, ?, ?)", [
        2, 2, "John Doe", 5, "Love the tactile feel and the lighting looks great on my desk."
      ]);

      console.log("Database: Default products and reviews seeded successfully.");
    }

  } catch (err) {
    console.error("Database: Initialization error:", err);
  }
}

initDatabase();

module.exports = db;
