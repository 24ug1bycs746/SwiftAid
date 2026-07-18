import express from 'express';
import mysql from 'mysql2/promise';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'swiftaid'
};

let pool;
try {
    pool = mysql.createPool(dbConfig);
    console.log('Connected to MySQL Database');
} catch (error) {
    console.error('Database connection failed:', error);
}

// ========================
// AUTH ROUTES
// ========================

// Login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const [rows] = await pool.query('SELECT * FROM users WHERE username = ? AND password = ?', [username, password]);
        if (rows.length > 0) {
            const user = rows[0];
            // Log the login event
            await pool.query('INSERT INTO user_logs (user_id, event_type) VALUES (?, ?)', [user.id, 'LOGIN']);
            res.json({ id: user.id, username: user.username, role: user.role });
        } else {
            res.status(401).json({ message: 'Invalid username or password' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Register (Sign Up)
app.post('/api/register', async (req, res) => {
    const { username, password, role, email } = req.body;
    try {
        const [existing] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
        if (existing.length > 0) {
            return res.status(400).json({ message: 'Username already exists' });
        }
        const [result] = await pool.query(
            'INSERT INTO users (username, password, role, email) VALUES (?, ?, ?, ?)',
            [username, password, role || 'PATIENT', email || null]
        );
        res.status(201).json({ id: result.insertId, username, role: role || 'PATIENT' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Logout (Log the event)
app.post('/api/logout', async (req, res) => {
    const { userId } = req.body;
    try {
        if (userId) {
            await pool.query('INSERT INTO user_logs (user_id, event_type) VALUES (?, ?)', [userId, 'LOGOUT']);
        }
        res.json({ message: 'Logged out successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get user logs (Admin only)
app.get('/api/logs', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT l.*, u.username, u.role 
            FROM user_logs l 
            JOIN users u ON l.user_id = u.id 
            ORDER BY l.timestamp DESC 
            LIMIT 100
        `);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


// ========================
// PROFILE ROUTES
// ========================

// Get profile by user_id
app.get('/api/profiles/:userId', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM profiles WHERE user_id = ?', [req.params.userId]);
        if (rows.length > 0) {
            const p = rows[0];
            // Parse conditions from JSON string
            try { p.conditions = JSON.parse(p.conditions); } catch { p.conditions = []; }
            res.json(p);
        } else {
            res.status(404).json({ message: 'No profile found' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all profiles (for admin/dispatcher)
app.get('/api/profiles', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM profiles');
        rows.forEach(p => {
            try { p.conditions = JSON.parse(p.conditions); } catch { p.conditions = []; }
        });
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Create or Update profile (linked to user_id)
app.post('/api/profiles', async (req, res) => {
    const { user_id, name, age, blood_group, conditions, allergies, previous_records, ec1name, ec1phone, ec2name, ec2phone } = req.body;
    try {
        const [existing] = await pool.query('SELECT * FROM profiles WHERE user_id = ?', [user_id]);
        const condStr = JSON.stringify(conditions || []);

        if (existing.length > 0) {
            await pool.query(
                `UPDATE profiles SET name=?, age=?, blood_group=?, conditions=?, allergies=?, previous_records=?, ec1name=?, ec1phone=?, ec2name=?, ec2phone=? WHERE user_id=?`,
                [name, age, blood_group, condStr, allergies, previous_records, ec1name, ec1phone, ec2name, ec2phone, user_id]
            );
            const [updated] = await pool.query('SELECT * FROM profiles WHERE user_id = ?', [user_id]);
            const p = updated[0];
            try { p.conditions = JSON.parse(p.conditions); } catch { p.conditions = []; }
            res.json({ message: 'Profile updated', profile: p });
        } else {
            const [result] = await pool.query(
                `INSERT INTO profiles (user_id, name, age, blood_group, conditions, allergies, previous_records, ec1name, ec1phone, ec2name, ec2phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [user_id, name, age, blood_group, condStr, allergies, previous_records, ec1name, ec1phone, ec2name, ec2phone]
            );
            res.status(201).json({ message: 'Profile created', profile: { id: result.insertId, user_id, name, age, blood_group, conditions, allergies, previous_records } });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ========================
// HOSPITAL ROUTES
// ========================

app.get('/api/hospitals', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM hospitals');
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/hospitals', async (req, res) => {
    const { name, distance, beds, capacity, status, lat, lng } = req.body;
    try {
        const [result] = await pool.query(
            'INSERT INTO hospitals (name, distance, beds, capacity, status, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [name, distance || '0 km', beds || 0, capacity || 0, status || 'Open', lat || 0, lng || 0]
        );
        res.status(201).json({ message: 'Hospital added', id: result.insertId });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/hospitals/:id', async (req, res) => {
    const { name, distance, beds, capacity, status, lat, lng } = req.body;
    try {
        await pool.query(
            'UPDATE hospitals SET name=?, distance=?, beds=?, capacity=?, status=?, lat=?, lng=? WHERE id=?',
            [name, distance, beds, capacity, status, lat, lng, req.params.id]
        );
        res.json({ message: 'Hospital updated' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/hospitals/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM hospitals WHERE id = ?', [req.params.id]);
        res.json({ message: 'Hospital deleted' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ========================
// FLEET ROUTES
// ========================

app.get('/api/fleet', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM fleet');
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/fleet', async (req, res) => {
    const { id, driver, severity, status, lat, lng } = req.body;
    try {
        await pool.query(
            'INSERT INTO fleet (id, driver, severity, status, lat, lng) VALUES (?, ?, ?, ?, ?, ?)',
            [id, driver, severity || 'STABLE', status || 'Available', lat || 0, lng || 0]
        );
        res.status(201).json({ message: 'Ambulance registered' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/fleet/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM fleet WHERE id = ?', [req.params.id]);
        res.json({ message: 'Ambulance removed' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ========================
// SOS / CASES
// ========================

app.post('/api/sos', async (req, res) => {
    const { patient_id, hospital_id, ambulance_id } = req.body;
    try {
        const [result] = await pool.query(
            'INSERT INTO cases (patient_id, hospital_id, ambulance_id, status, eta) VALUES (?, ?, ?, ?, ?)',
            [patient_id, hospital_id, ambulance_id || null, 'DISPATCHED', 300]
        );
        if (ambulance_id) {
            await pool.query('UPDATE fleet SET status = "En Route" WHERE id = ?', [ambulance_id]);
        }
        res.status(201).json({ message: 'SOS Triggered', case_id: result.insertId });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/cases/active', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT c.*, p.name as patient_name, h.name as hospital_name
            FROM cases c
            LEFT JOIN profiles p ON c.patient_id = p.id
            LEFT JOIN hospitals h ON c.hospital_id = h.id
            WHERE c.status != 'RESOLVED'
        `);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ========================
// ADMIN: GET ALL USERS
// ========================
app.get('/api/users', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT id, username, role, email, created_at FROM users');
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/users/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM profiles WHERE user_id = ?', [req.params.id]);
        await pool.query('DELETE FROM users WHERE id = ?', [req.params.id]);
        res.json({ message: 'User deleted' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`SwiftAid Server running on http://0.0.0.0:${PORT}`);
    console.log(`Access from other devices: http://192.168.1.21:${PORT}`);
});
