import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import { 
  addDays, 
  isWeekend, 
  eachDayOfInterval, 
  format, 
  isSameDay, 
  startOfYear, 
  endOfYear,
  parseISO,
  addWeeks,
  isBefore,
  startOfDay
} from "date-fns";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("holiday.db");
db.exec("PRAGMA foreign_keys = ON;");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    employee_number TEXT UNIQUE NOT NULL,
    role TEXT CHECK(role IN ('employee', 'manager', 'admin')) DEFAULT 'employee',
    contract_hours_per_week REAL NOT NULL,
    entitlement_weeks REAL DEFAULT 5.6,
    carry_over_hours REAL DEFAULT 0,
    current_year_bank REAL DEFAULT 0
  );
`);

// Migration: Add columns if they don't exist
const columns = db.prepare("PRAGMA table_info(users)").all() as any[];
const hasEmpNum = columns.some(c => c.name === 'employee_number');

if (!hasEmpNum) {
  db.exec("ALTER TABLE users ADD COLUMN employee_number TEXT UNIQUE NOT NULL;");
}

db.exec(`
  CREATE TABLE IF NOT EXISTS leave_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    type TEXT CHECK(type IN ('holiday', 'unpaid')) DEFAULT 'holiday',
    status TEXT CHECK(status IN ('pending', 'approved', 'declined')) DEFAULT 'pending',
    total_hours REAL NOT NULL,
    reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS bank_holidays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL
  );
`);

// Seed Bank Holidays for 2025-2029
const bankHolidays = [
  // 2025
  { date: '2025-01-01', name: "New Year's Day" },
  { date: '2025-04-18', name: "Good Friday" },
  { date: '2025-04-20', name: "Easter Sunday (Closed)" },
  { date: '2025-04-21', name: "Easter Monday" },
  { date: '2025-05-05', name: "Early May Bank Holiday" },
  { date: '2025-05-26', name: "Spring Bank Holiday" },
  { date: '2025-08-25', name: "Summer Bank Holiday" },
  { date: '2025-12-25', name: "Christmas Day (Closed)" },
  { date: '2025-12-26', name: "Boxing Day (Closed)" },
  // 2026
  { date: '2026-01-01', name: "New Year's Day" },
  { date: '2026-04-03', name: "Good Friday" },
  { date: '2026-04-05', name: "Easter Sunday (Closed)" },
  { date: '2026-04-06', name: "Easter Monday" },
  { date: '2026-05-04', name: "Early May Bank Holiday" },
  { date: '2026-05-25', name: "Spring Bank Holiday" },
  { date: '2026-08-31', name: "Summer Bank Holiday" },
  { date: '2026-12-25', name: "Christmas Day (Closed)" },
  { date: '2026-12-26', name: "Boxing Day (Closed)" },
  { date: '2026-12-28', name: "Boxing Day (Substitute)" },
  // 2027
  { date: '2027-01-01', name: "New Year's Day" },
  { date: '2027-03-25', name: "Good Friday" },
  { date: '2027-03-28', name: "Easter Sunday (Closed)" },
  { date: '2027-03-29', name: "Easter Monday" },
  { date: '2027-05-03', name: "Early May Bank Holiday" },
  { date: '2027-05-31', name: "Spring Bank Holiday" },
  { date: '2027-08-30', name: "Summer Bank Holiday" },
  { date: '2027-12-25', name: "Christmas Day (Closed)" },
  { date: '2027-12-26', name: "Boxing Day (Closed)" },
  { date: '2027-12-27', name: "Christmas Day (Substitute)" },
  { date: '2027-12-28', name: "Boxing Day (Substitute)" },
  // 2028
  { date: '2028-01-01', name: "New Year's Day" },
  { date: '2028-01-03', name: "New Year's Day (Substitute)" },
  { date: '2028-04-14', name: "Good Friday" },
  { date: '2028-04-16', name: "Easter Sunday (Closed)" },
  { date: '2028-04-17', name: "Easter Monday" },
  { date: '2028-05-01', name: "Early May Bank Holiday" },
  { date: '2028-05-29', name: "Spring Bank Holiday" },
  { date: '2028-08-28', name: "Summer Bank Holiday" },
  { date: '2028-12-25', name: "Christmas Day (Closed)" },
  { date: '2028-12-26', name: "Boxing Day (Closed)" },
  // 2029
  { date: '2029-01-01', name: "New Year's Day" },
  { date: '2029-03-30', name: "Good Friday" },
  { date: '2029-04-01', name: "Easter Sunday (Closed)" },
  { date: '2029-04-02', name: "Easter Monday" },
  { date: '2029-05-07', name: "Early May Bank Holiday" },
  { date: '2029-05-28', name: "Spring Bank Holiday" },
  { date: '2029-08-27', name: "Summer Bank Holiday" },
  { date: '2029-12-25', name: "Christmas Day (Closed)" },
  { date: '2029-12-26', name: "Boxing Day (Closed)" },
];

const insertBankHoliday = db.prepare("INSERT OR IGNORE INTO bank_holidays (date, name) VALUES (?, ?)");
bankHolidays.forEach(bh => insertBankHoliday.run(bh.date, bh.name));

// Seed a default user if none exists (REMOVED John Doe seeding)
const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
if (userCount.count === 0) {
  // We'll let the first login create the admin or employees
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Cleanup: Remove John Doe account if it exists (Moved inside startServer and wrapped in try-catch)
  try {
    db.prepare("DELETE FROM leave_requests WHERE user_id IN (SELECT id FROM users WHERE name = 'John Doe' OR employee_number = '80012345')").run();
    db.prepare("DELETE FROM users WHERE name = 'John Doe' OR employee_number = '80012345'").run();
  } catch (err) {
    console.error("Cleanup error (ignoring):", err);
  }

  // Migration: Add reason column if it doesn't exist
  const lrColumns = db.prepare("PRAGMA table_info(leave_requests)").all() as any[];
  if (!lrColumns.some(c => c.name === 'reason')) {
    db.exec("ALTER TABLE leave_requests ADD COLUMN reason TEXT;");
  }

  // API Routes
  app.post("/api/login", (req, res) => {
    const { name, employee_number } = req.body;
    if (!name || !employee_number) {
      return res.status(400).json({ error: "Name and employee number are required" });
    }

    // Special Administrator Login
    if (name === "admin" && employee_number === "23042304") {
      let admin = db.prepare("SELECT * FROM users WHERE employee_number = ?").get("ADMIN_ROOT") as any;
      if (!admin) {
        const result = db.prepare(`
          INSERT INTO users (name, email, employee_number, role, contract_hours_per_week, current_year_bank) 
          VALUES (?, ?, ?, ?, ?, ?)
        `).run("Administrator", "admin@tora.com", "ADMIN_ROOT", "admin", 40, 999);
        admin = db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
      }
      return res.json(admin);
    }

    let user = db.prepare("SELECT * FROM users WHERE employee_number = ?").get(employee_number) as any;
    
    if (!user || user.name !== name) {
      return res.status(401).json({ error: "Incorrect user details. Access denied." });
    }

    res.json(user);
  });

  app.get("/api/user", (req, res) => {
    const { id } = req.query;
    if (!id) return res.status(400).json({ error: "User ID required" });
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  });

  app.get("/api/bank-holidays", (req, res) => {
    const holidays = db.prepare("SELECT * FROM bank_holidays").all();
    res.json(holidays);
  });

  app.get("/api/leave-requests", (req, res) => {
    const { user_id } = req.query;
    if (!user_id) return res.status(400).json({ error: "User ID required" });
    
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(user_id) as any;
    if (!user) return res.status(404).json({ error: "User not found" });

    let requests;
    if (user.role === 'manager' || user.role === 'admin') {
      // Managers and Admins see all requests
      requests = db.prepare(`
        SELECT lr.*, u.name as user_name, u.employee_number as user_employee_number
        FROM leave_requests lr 
        JOIN users u ON lr.user_id = u.id 
        ORDER BY lr.created_at DESC
      `).all();
    } else {
      // Employees only see their own
      requests = db.prepare(`
        SELECT lr.*, u.name as user_name, u.employee_number as user_employee_number
        FROM leave_requests lr 
        JOIN users u ON lr.user_id = u.id 
        WHERE lr.user_id = ?
        ORDER BY lr.created_at DESC
      `).all(user_id);
    }
    res.json(requests);
  });

  app.post("/api/leave-requests", (req, res) => {
    const { user_id, start_date, end_date, type, reason } = req.body;
    
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(user_id) as any;
    if (!user) return res.status(404).json({ error: "User not found" });

    // Lead time validation: 4 weeks
    const minDate = addWeeks(startOfDay(new Date()), 4);
    if (isBefore(parseISO(start_date), minDate)) {
      return res.status(400).json({ error: "Holidays must be booked at least 4 weeks in advance." });
    }

    const dailyHours = user.contract_hours_per_week / 5;
    const interval = eachDayOfInterval({
      start: parseISO(start_date),
      end: parseISO(end_date)
    });

    let totalHours = 0;
    interval.forEach((day, index) => {
      const dateStr = format(day, 'yyyy-MM-dd');
      const isClosedDay = (
        (dateStr.endsWith('-01-01')) || // New Year's Day
        (dateStr.endsWith('-12-25')) || // Christmas
        (dateStr.endsWith('-12-26')) || // Boxing Day
        (dateStr === '2025-04-20') ||   // Easter Sunday 2025
        (dateStr === '2026-04-05') ||   // Easter Sunday 2026
        (dateStr === '2027-03-28') ||   // Easter Sunday 2027
        (dateStr === '2028-04-16') ||   // Easter Sunday 2028
        (dateStr === '2029-04-01')      // Easter Sunday 2029
      );

      const isHolidayDay = (index % 7) < 5;

      if (!isClosedDay && isHolidayDay) {
        totalHours += dailyHours;
      }
    });

    if (type === 'unpaid') {
      totalHours = 0;
    }

    if (type === 'holiday' && user.current_year_bank < totalHours) {
      return res.status(400).json({ error: "Insufficient holiday balance" });
    }

    const result = db.prepare(`
      INSERT INTO leave_requests (user_id, start_date, end_date, type, status, total_hours, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(user_id, start_date, end_date, type, 'pending', totalHours, reason);

    // Deduct immediately on creation as per user request
    if (type === 'holiday') {
      db.prepare("UPDATE users SET current_year_bank = current_year_bank - ? WHERE id = ?")
        .run(totalHours, user_id);
    }

    res.json({ id: result.lastInsertRowid, totalHours });
  });

  app.patch("/api/leave-requests/:id", (req, res) => {
    const { id } = req.params;
    const { status, admin_id } = req.body;
    console.log(`PATCH /api/leave-requests/${id} - New Status: ${status}, Admin: ${admin_id}`);

    if (!admin_id) return res.status(400).json({ error: "Admin ID required" });

    const request = db.prepare("SELECT * FROM leave_requests WHERE id = ?").get(id) as any;
    if (!request) {
      console.error(`Request ${id} not found`);
      return res.status(404).json({ error: "Request not found" });
    }

    const admin = db.prepare("SELECT * FROM users WHERE id = ?").get(admin_id) as any;
    if (!admin || (admin.role !== 'manager' && admin.role !== 'admin')) {
      return res.status(403).json({ error: "Unauthorized: Only managers and admins can update statuses" });
    }

    // A manager cannot authorize their own request
    if (admin.role === 'manager' && request.user_id === admin.id) {
      return res.status(403).json({ error: "Managers cannot authorize their own requests." });
    }

    console.log(`Current Request Status: ${request.status}`);

    // Handle status transitions (Hours are deducted on creation)
    const isCurrentlyActive = request.status === 'pending' || request.status === 'approved';
    const willBeActive = status === 'pending' || status === 'approved';

    if (isCurrentlyActive && status === 'declined' && request.type === 'holiday') {
      console.log(`Refunding ${request.total_hours} hours to user ${request.user_id} (Declined)`);
      db.prepare("UPDATE users SET current_year_bank = current_year_bank + ? WHERE id = ?")
        .run(request.total_hours, request.user_id);
    } else if (request.status === 'declined' && willBeActive && request.type === 'holiday') {
      console.log(`Re-deducting ${request.total_hours} hours from user ${request.user_id} (Re-opened)`);
      db.prepare("UPDATE users SET current_year_bank = current_year_bank - ? WHERE id = ?")
        .run(request.total_hours, request.user_id);
    }

    try {
      db.prepare("UPDATE leave_requests SET status = ? WHERE id = ?").run(status, id);
      console.log(`Status updated successfully to ${status}`);
      res.json({ success: true });
    } catch (err) {
      console.error(`Failed to update status:`, err);
      res.status(500).json({ error: "Database update failed" });
    }
  });

  app.delete("/api/leave-requests/:id", (req, res) => {
    const id = Number(req.params.id);
    console.log(`DELETE /api/leave-requests/${id}`);

    const request = db.prepare("SELECT * FROM leave_requests WHERE id = ?").get(id) as any;
    if (!request) {
      console.error(`Request ${id} not found`);
      return res.status(404).json({ error: "Request not found" });
    }

    // Refund logic if deleting a holiday that wasn't declined (since it was deducted on creation)
    if (request.status !== 'declined' && request.type === 'holiday') {
      console.log(`Refunding ${request.total_hours} hours to user ${request.user_id} due to deletion`);
      db.prepare("UPDATE users SET current_year_bank = current_year_bank + ? WHERE id = ?")
        .run(request.total_hours, request.user_id);
    }

    try {
      db.prepare("DELETE FROM leave_requests WHERE id = ?").run(id);
      console.log(`Request ${id} deleted successfully`);
      res.json({ success: true });
    } catch (err) {
      console.error(`Failed to delete request:`, err);
      res.status(500).json({ error: "Database deletion failed" });
    }
  });

  app.patch("/api/user/:id", (req, res) => {
    const { id } = req.params;
    const { name, contract_hours_per_week, employee_number } = req.body;
    
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as any;
    if (!user) return res.status(404).json({ error: "User not found" });

    let newBank = user.current_year_bank;
    if (contract_hours_per_week && contract_hours_per_week !== user.contract_hours_per_week) {
      // Pro-rata recalculation: (new_hours / old_hours) * current_bank
      const ratio = contract_hours_per_week / user.contract_hours_per_week;
      newBank = user.current_year_bank * ratio;
    }

    const updatedName = name !== undefined ? name : user.name;
    const updatedHours = contract_hours_per_week !== undefined ? contract_hours_per_week : user.contract_hours_per_week;
    const updatedEmpNum = employee_number !== undefined ? employee_number : user.employee_number;

    db.prepare("UPDATE users SET name = ?, contract_hours_per_week = ?, current_year_bank = ?, employee_number = ? WHERE id = ?")
      .run(updatedName, updatedHours, newBank, updatedEmpNum, id);
    
    res.json({ success: true, newBank });
  });

  // Admin: Get all users
  app.get("/api/admin/users", (req, res) => {
    const { admin_id } = req.query;
    const admin = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(admin_id)) as any;
    if (!admin || admin.role !== 'admin') return res.status(403).json({ error: "Unauthorized" });

    const users = db.prepare("SELECT id, name, employee_number, role, contract_hours_per_week, current_year_bank FROM users").all();
    res.json(users);
  });

  // Admin: Delete user
  app.delete("/api/admin/users/:id", (req, res) => {
    const admin_id = req.query.admin_id;
    const target_id = req.params.id;
    
    console.log(`[DELETE USER] Request - Admin ID: ${admin_id}, Target ID: ${target_id}`);

    if (!admin_id) {
      console.error("[DELETE USER] Missing admin_id in query");
      return res.status(400).json({ error: "Admin ID is required" });
    }

    const admin = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(admin_id)) as any;
    if (!admin) {
      console.error(`[DELETE USER] Admin not found for ID: ${admin_id}`);
      return res.status(403).json({ error: "Admin not found" });
    }
    
    if (admin.role !== 'admin') {
      console.error(`[DELETE USER] User ${admin_id} is not an admin. Role: ${admin.role}`);
      return res.status(403).json({ error: "Unauthorized: Not an admin" });
    }

    // Prevent self-deletion
    if (Number(target_id) === Number(admin_id)) {
      console.error("[DELETE USER] Self-deletion attempt blocked");
      return res.status(400).json({ error: "You cannot delete your own account" });
    }

    // Prevent deletion of any admin
    const targetUser = db.prepare("SELECT role FROM users WHERE id = ?").get(Number(target_id)) as any;
    if (targetUser && targetUser.role === 'admin') {
      console.error("[DELETE USER] Admin deletion attempt blocked");
      return res.status(400).json({ error: "Admin accounts cannot be deleted" });
    }

    try {
      // Execute deletion
      db.prepare("DELETE FROM leave_requests WHERE user_id = ?").run(Number(target_id));
      const result = db.prepare("DELETE FROM users WHERE id = ?").run(Number(target_id));
      
      console.log(`[DELETE USER] Database changes: ${result.changes}`);
      
      if (result.changes === 0) {
        console.warn(`[DELETE USER] User ${target_id} not found in database`);
        return res.status(404).json({ error: "User not found" });
      }

      // Return the updated list immediately
      const users = db.prepare("SELECT id, name, employee_number, role, contract_hours_per_week, current_year_bank FROM users").all();
      console.log(`[DELETE USER] Success. Returning ${users.length} users.`);
      res.json({ success: true, users });
    } catch (err) {
      console.error("[DELETE USER] Database error:", err);
      res.status(500).json({ error: "Failed to delete user from database" });
    }
  });

  // Admin: Update user role (Promote/Demote)
  app.patch("/api/admin/users/:id/role", (req, res) => {
    const { admin_id } = req.query;
    const { role } = req.body;
    const admin = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(admin_id)) as any;
    if (!admin || admin.role !== 'admin') return res.status(403).json({ error: "Unauthorized" });

    const { id } = req.params;
    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, Number(id));
    
    // Return updated list
    const users = db.prepare("SELECT id, name, employee_number, role, contract_hours_per_week, current_year_bank FROM users").all();
    res.json({ success: true, users });
  });

  // Admin: Add new user
  app.post("/api/admin/users", (req, res) => {
    const { admin_id } = req.query;
    const { name, employee_number, contract_hours_per_week } = req.body;
    
    const admin = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(admin_id)) as any;
    if (!admin || admin.role !== 'admin') return res.status(403).json({ error: "Unauthorized" });

    if (!name || !employee_number) {
      return res.status(400).json({ error: "Name and employee number are required" });
    }

    // Check if employee number already exists
    const existing = db.prepare("SELECT * FROM users WHERE employee_number = ?").get(employee_number);
    if (existing) {
      return res.status(400).json({ error: "Employee number already exists" });
    }

    try {
      const hours = Number(contract_hours_per_week) || 40;
      const initialBank = hours * 5.6;
      const email = `${employee_number}@tora.com`;
      
      db.prepare(`
        INSERT INTO users (name, email, employee_number, role, contract_hours_per_week, current_year_bank) 
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(name, email, employee_number, "employee", hours, initialBank);
      
      const users = db.prepare("SELECT id, name, employee_number, role, contract_hours_per_week, current_year_bank FROM users").all();
      res.json({ success: true, users });
    } catch (err) {
      console.error("Error adding user:", err);
      res.status(500).json({ error: "Failed to add user to database" });
    }
  });

  let vite: any = null;
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  console.log("Starting server on port", PORT);
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log("Vite middleware attached:", !!vite);
  });
}

startServer();
