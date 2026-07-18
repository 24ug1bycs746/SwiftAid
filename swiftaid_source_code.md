# SwiftAid Complete Source Code

This document contains all the major code files used in the SwiftAid project.

## setup_database.sql
```sql
CREATE DATABASE IF NOT EXISTS swiftaid;
USE swiftaid;

-- Users Table (for Authentication)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('ADMIN', 'DRIVER', 'PATIENT', 'DISPATCHER') NOT NULL,
    email VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- User Logs (for storing login/logout information)
CREATE TABLE IF NOT EXISTS user_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Medical Profiles (linked to users)
CREATE TABLE IF NOT EXISTS profiles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNIQUE,
    name VARCHAR(255) NOT NULL,
    age INT,
    blood_group VARCHAR(10),
    conditions TEXT,
    allergies TEXT,
    previous_records TEXT,
    ec1name VARCHAR(255),
    ec1phone VARCHAR(50),
    ec2name VARCHAR(255),
    ec2phone VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Fleet (Ambulances)
CREATE TABLE IF NOT EXISTS fleet (
    id VARCHAR(50) PRIMARY KEY,
    driver VARCHAR(255),
    severity ENUM('CRITICAL', 'SERIOUS', 'STABLE') DEFAULT 'STABLE',
    status VARCHAR(255),
    lat DOUBLE,
    lng DOUBLE,
    is_live BOOLEAN DEFAULT FALSE
);

-- Hospitals
CREATE TABLE IF NOT EXISTS hospitals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    distance VARCHAR(50),
    beds INT DEFAULT 0,
    capacity INT DEFAULT 0,
    status VARCHAR(50) DEFAULT 'Open',
    lat DOUBLE DEFAULT 0,
    lng DOUBLE DEFAULT 0
);

-- Active Emergency Cases
CREATE TABLE IF NOT EXISTS cases (
    id INT AUTO_INCREMENT PRIMARY KEY,
    patient_id INT,
    ambulance_id VARCHAR(50),
    hospital_id INT,
    status VARCHAR(50) DEFAULT 'DISPATCHED',
    eta INT DEFAULT 300,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES profiles(id),
    FOREIGN KEY (hospital_id) REFERENCES hospitals(id)
);

-- ========================
-- SEED DATA
-- ========================

-- Default Users (password stored as plain text for demo)
INSERT INTO users (username, password, role) VALUES 
('admin', 'admin123', 'ADMIN'),
('dispatcher1', 'disp123', 'DISPATCHER'),
('driver1', 'driver123', 'DRIVER'),
('ravi', 'ravi123', 'PATIENT');

-- Default Fleet
INSERT INTO fleet (id, driver, severity, status, lat, lng, is_live) VALUES 
('AMB-001', 'Kiran B.', 'STABLE', 'Available', 12.958, 77.610, false),
('AMB-002', 'Suresh P.', 'SERIOUS', 'En Route', 12.960, 77.580, false),
('AMB-004', 'Ravi Kumar', 'CRITICAL', 'En Route', 12.996, 77.618, true),
('AMB-007', 'Arjun T.', 'STABLE', 'Standby', 12.990, 77.570, false),
('AMB-009', 'Manoj S.', 'SERIOUS', 'Standby', 12.975, 77.622, false);

-- Default Hospitals
INSERT INTO hospitals (name, distance, beds, capacity, status, lat, lng) VALUES 
('Manipal Hospital', '1.2 km', 12, 65, 'Open', 12.9580, 77.5780),
('Apollo Hospital', '2.8 km', 4, 89, 'Busy', 12.9650, 77.5900),
('Fortis Hospital', '3.5 km', 0, 100, 'Full', 12.9800, 77.5850),
('BGS Gleneagles', '4.1 km', 7, 72, 'Open', 12.9500, 77.5700);

```

## server/.env
```text
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=Venkat_sai@21
DB_NAME=swiftaid
PORT=5000

```

## server/package.json
```json
{
  "name": "swiftaid-server",
  "version": "1.0.0",
  "main": "index.js",
  "type": "module",
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "mysql2": "^3.9.7"
  },
  "scripts": {
    "start": "node index.js",
    "dev": "nodemon index.js"
  }
}

```

## server/index.js
```javascript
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

```

## server/init_db.js
```javascript
import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'swiftaid',
    multipleStatements: true
};

async function setupDatabase() {
    let connection;
    try {
        console.log('Connecting to MySQL...');
        connection = await mysql.createConnection(dbConfig);
        console.log('Connected to MySQL successfully.');

        console.log('Checking database tables...');
        const [rows] = await connection.query('SHOW TABLES');
        console.log('Tables:', rows);
    } catch (error) {
        console.error('Error setting up the database:', error);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

setupDatabase();

```

## package.json
```json
{
  "name": "swiftaid",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "lint": "eslint .",
    "preview": "vite preview"
  },
  "dependencies": {
    "leaflet": "^1.9.4",
    "react": "^19.2.4",
    "react-dom": "^19.2.4",
    "react-leaflet": "^5.0.0"
  },
  "devDependencies": {
    "@eslint/js": "^9.39.4",
    "@tailwindcss/vite": "^4.2.2",
    "@types/react": "^19.2.14",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^6.0.1",
    "eslint": "^9.39.4",
    "eslint-plugin-react-hooks": "^7.0.1",
    "eslint-plugin-react-refresh": "^0.5.2",
    "globals": "^17.4.0",
    "tailwindcss": "^4.2.2",
    "vite": "^8.0.4"
  }
}

```

## src/main.jsx
```jsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

```

## src/App.jsx
```jsx
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, Popup } from 'react-leaflet'
import L from 'leaflet'

const STYLE_TAG = `
  @keyframes rpulse{0%{box-shadow:0 0 0 0 rgba(239,68,68,.8)}70%{box-shadow:0 0 0 18px rgba(239,68,68,0)}100%{box-shadow:0 0 0 0 rgba(239,68,68,0)}}
  @keyframes apulse{0%{box-shadow:0 0 0 0 rgba(245,158,11,.8)}70%{box-shadow:0 0 0 14px rgba(245,158,11,0)}100%{box-shadow:0 0 0 0 rgba(245,158,11,0)}}
  @keyframes gpulse{0%{box-shadow:0 0 0 0 rgba(34,197,94,.6)}70%{box-shadow:0 0 0 10px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}
  @keyframes fadeUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
  @keyframes sosglow{0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,.7),0 0 30px rgba(239,68,68,.3)}50%{box-shadow:0 0 0 22px rgba(239,68,68,0),0 0 45px rgba(239,68,68,.5)}}
  .rp{animation:rpulse 1.5s infinite}.ap{animation:apulse 2s infinite}.gp{animation:gpulse 2.5s infinite}
  .sgl{animation:sosglow 1.8s infinite}.fu{animation:fadeUp .4s ease-out forwards}
  .leaflet-container{background:#071324!important}
  body,*{font-family:'Exo 2',sans-serif}
`

const API = 'http://localhost:5000/api'

const U = [12.9716, 77.5946], AS = [12.9960, 77.6180], HL = [12.9580, 77.5780]
const lerp = (a, b, t) => a + (b - a) * t
const fmt = s => { const m = Math.floor(Math.max(s, 0) / 60); return `${m}:${String(Math.max(s, 0) % 60).padStart(2, '0')}` }
const mkIcon = (bg, cls, sz = 20, label = '') => L.divIcon({ className: '', html: `<div class="${cls}" style="width:${sz}px;height:${sz}px;background:${bg};border-radius:50%;border:2.5px solid rgba(255,255,255,.85);display:flex;align-items:center;justify-content:center;font-size:8px;font-weight:700;color:#fff;">${label}</div>`, iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2] })
const redIcon = () => mkIcon('#ef4444', 'rp', 22)
const amberIcon = (l = '') => mkIcon('#f59e0b', 'ap', 22, l)
const greenIcon = () => mkIcon('#22c55e', 'gp', 18)
const sevIcon = (sev, l) => mkIcon(sev === 'CRITICAL' ? '#ef4444' : sev === 'SERIOUS' ? '#f59e0b' : '#22c55e', sev === 'CRITICAL' ? 'rp' : sev === 'SERIOUS' ? 'ap' : '', 22, l)
const DARK_TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'

const SIGNALS = [{ name: 'Trinity Circle', road: 'MG Road' }, { name: 'Ulsoor Junction', road: 'Ulsoor Road' }, { name: 'Halasuru Signal', road: 'Halasuru Main Rd' }, { name: '100 Feet Junction', road: '100 Feet Road' }]
const NAV = [{ d: '↑', t: 'Head north on MG Road', r: '0.4 km' }, { d: '↰', t: 'Turn left onto Ulsoor Rd', r: '0.8 km' }, { d: '↱', t: 'Turn right toward Halasuru', r: '0.3 km' }]
const signalStates = eta => eta > 240 ? ['cleared', 'preparing', 'ahead', 'ahead'] : eta > 180 ? ['cleared', 'cleared', 'preparing', 'ahead'] : eta > 120 ? ['cleared', 'cleared', 'cleared', 'preparing'] : ['cleared', 'cleared', 'cleared', 'cleared']
const activeNav = eta => eta > 200 ? 0 : eta > 100 ? 1 : 2

const BLOODS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']
const CONDS = ['Diabetes', 'BP', 'Heart Issues', 'Asthma', 'None']
const DEMO_PROFILE = { name: 'Priya Sharma', age: '34', blood: 'O+', conditions: ['Diabetes', 'BP'], allergies: 'Penicillin, NSAIDs', previousRecords: 'C-Section (2018), Typhoid (2021)', ec1name: 'Rahul Sharma', ec1phone: '+91 98765 43210', ec2name: 'Anita Sharma', ec2phone: '+91 87654 32109' }

const speak = (txt) => {
  if (!window.speechSynthesis) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(txt)
  u.rate = 1; u.pitch = 1.1; u.volume = 1
  window.speechSynthesis.speak(u)
}

const Glass = ({ children, className = '' }) => <div className={`bg-[#0d2040]/70 border border-white/10 rounded-2xl backdrop-blur-md shadow-xl ${className}`}>{children}</div>
const Badge = ({ level }) => { const c = { CRITICAL: 'bg-red-600/20 text-red-400 border-red-600/40', SERIOUS: 'bg-amber-500/20 text-amber-400 border-amber-500/40', STABLE: 'bg-green-600/20 text-green-400 border-green-600/40' }; return <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${c[level] || c.STABLE}`}>{level}</span> }
const Toast = ({ msg, on, variant = 'success' }) => <div className={`fixed bottom-6 right-6 z-[9999] ${variant === 'voice' ? 'bg-indigo-600' : variant === 'error' ? 'bg-red-700' : 'bg-green-700'} text-white px-5 py-3 rounded-xl text-sm font-semibold shadow-2xl flex items-center gap-2 transition-all duration-500 ${on ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 pointer-events-none'}`}>{variant === 'voice' ? '🎙️' : variant === 'error' ? '⚠️' : '✅'} {msg}</div>
const Inp = ({ value, onChange, placeholder, type = 'text' }) => <input type={type} value={value} onChange={onChange} placeholder={placeholder} className="w-full bg-[#0a1e38] border border-white/15 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-red-500/50 transition-colors placeholder-slate-600" />

const PatientCard = ({ p, title = 'Patient Medical Info' }) => (
  <Glass className="p-4 border border-blue-500/20">
    <div className="flex items-center gap-2 mb-3"><span className="text-lg">📋</span><h4 className="text-blue-400 font-bold text-sm">{title}</h4></div>
    <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
      <div><span className="text-slate-500">Name </span><span className="text-white font-semibold">{p?.name || 'N/A'}</span></div>
      <div><span className="text-slate-500">Age </span><span className="text-white font-semibold">{p?.age || 'N/A'}</span></div>
      <div><span className="text-slate-500">Blood </span><span className="text-red-400 font-bold text-sm">{p?.blood || 'N/A'}</span></div>
      <div><span className="text-slate-500">Conditions </span><span className="text-amber-400">{(p?.conditions || []).join(', ') || 'None'}</span></div>
      <div className="col-span-2"><span className="text-slate-500">Allergies </span><span className="text-white">{p?.allergies || 'None'}</span></div>
      <div className="col-span-2 mt-1 py-1.5 border-t border-white/5">
        <span className="text-slate-500 block mb-0.5">Previous Medical Records (from Central Database)</span>
        <span className="text-blue-200 italic font-medium">{p?.previousRecords || 'No previous history found in database'}</span>
      </div>
    </div>
  </Glass>
)

const ROLES = [
  { id: 'user', label: 'Emergency User', sub: 'Request ambulance instantly', icon: '🆘', grad: 'from-red-700/30 to-red-950/20', bdr: 'border-red-600/50', btn: 'bg-red-600 hover:bg-red-500' },
  { id: 'driver', label: 'Ambulance Driver', sub: 'Navigate to patient & hospital', icon: '🚑', grad: 'from-amber-600/30 to-amber-950/20', bdr: 'border-amber-500/50', btn: 'bg-amber-500 hover:bg-amber-400 text-black' },
  { id: 'disp', label: 'Dispatcher', sub: 'Monitor & manage fleet operations', icon: '🖥️', grad: 'from-blue-600/30 to-blue-950/20', bdr: 'border-blue-500/50', btn: 'bg-blue-600 hover:bg-blue-500' },
]

function LoginScreen({ onLogin }) {
  const [tab, setTab] = useState('login') // 'login' or 'signup'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [signupRole, setSignupRole] = useState('PATIENT')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const handleLogin = async (e) => {
    e.preventDefault(); setError('')
    try {
      const res = await fetch(`${API}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) })
      const data = await res.json()
      if (res.ok) { onLogin(data) } else { setError(data.message) }
    } catch { setError('Server not reachable. Start the backend server.') }
  }

  const handleSignup = async (e) => {
    e.preventDefault(); setError(''); setSuccess('')
    if (!username.trim() || !password.trim()) return setError('Username and password required')
    try {
      const res = await fetch(`${API}/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password, role: signupRole, email }) })
      const data = await res.json()
      if (res.ok) { setSuccess('Account created! You can sign in now.'); setTab('login'); setPassword('') } else { setError(data.message) }
    } catch { setError('Server not reachable') }
  }

  const inp = 'w-full bg-[#0a1e38] border border-white/15 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-red-500/50 transition-colors placeholder-slate-600'
  const SIGNUP_ROLES = [
    { val: 'PATIENT', label: '🆘 Patient', desc: 'Request emergency help' },
    { val: 'DRIVER', label: '🚑 Driver', desc: 'Drive ambulance' },
    { val: 'DISPATCHER', label: '🖥️ Dispatcher', desc: 'Monitor operations' },
    { val: 'HOSPITAL', label: '🏥 Hospital', desc: 'Manage hospital triage' },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#020b18] via-[#071324] to-[#0c1f3a] flex flex-col items-center justify-center p-6">
      <div className="text-center mb-10 fu">
        <div className="flex items-center justify-center gap-3 mb-3">
          <span className="text-5xl drop-shadow-[0_0_20px_rgba(239,68,68,.6)]">🚨</span>
          <div><h1 className="text-5xl font-black text-white tracking-tight" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Swift<span className="text-red-500">Aid</span></h1>
            <p className="text-[10px] text-red-400/80 uppercase tracking-[.35em] font-semibold mt-0.5">Smart Ambulance Dispatch System</p></div>
        </div>
      </div>

      <Glass className="p-8 w-full max-w-md">
        {/* Tabs */}
        <div className="flex mb-6 bg-white/5 rounded-xl p-1">
          <button onClick={() => { setTab('login'); setError('') }} className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all ${tab === 'login' ? 'bg-red-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}>Sign In</button>
          <button onClick={() => { setTab('signup'); setError('') }} className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all ${tab === 'signup' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}>Sign Up</button>
        </div>

        {success && <div className="bg-green-600/20 border border-green-500/30 text-green-400 text-xs font-bold p-3 rounded-xl mb-4">✅ {success}</div>}

        {tab === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div><label className="text-slate-400 text-xs font-bold uppercase mb-1 block">Username</label><input className={inp} value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter username" /></div>
            <div><label className="text-slate-400 text-xs font-bold uppercase mb-1 block">Password</label><input type="password" className={inp} value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter password" /></div>
            {error && <p className="text-red-500 text-xs font-bold">{error}</p>}
            <button type="submit" className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl transition-all active:scale-[.98]">SIGN IN</button>
            <p className="text-slate-600 text-[10px] text-center uppercase tracking-widest font-bold">Demo: admin / admin123 · ravi / ravi123</p>
          </form>
        ) : (
          <form onSubmit={handleSignup} className="space-y-4">
            <div><label className="text-slate-400 text-xs font-bold uppercase mb-1 block">Username *</label><input className={inp} value={username} onChange={e => setUsername(e.target.value)} placeholder="Choose a username" /></div>
            <div><label className="text-slate-400 text-xs font-bold uppercase mb-1 block">Email</label><input type="email" className={inp} value={email} onChange={e => setEmail(e.target.value)} placeholder="your@email.com (optional)" /></div>
            <div><label className="text-slate-400 text-xs font-bold uppercase mb-1 block">Password *</label><input type="password" className={inp} value={password} onChange={e => setPassword(e.target.value)} placeholder="Create a password" /></div>
            <div>
              <label className="text-slate-400 text-xs font-bold uppercase mb-2 block">I am a...</label>
              <div className="grid grid-cols-3 gap-2">
                {SIGNUP_ROLES.map(r => (
                  <button key={r.val} type="button" onClick={() => setSignupRole(r.val)} className={`p-3 rounded-xl border text-center transition-all ${signupRole === r.val ? 'bg-blue-600/20 border-blue-500/50' : 'bg-white/5 border-white/10 hover:bg-white/8'}`}>
                    <div className="text-lg mb-1">{r.label.split(' ')[0]}</div>
                    <div className="text-white text-xs font-semibold">{r.label.split(' ')[1]}</div>
                  </button>
                ))}
              </div>
            </div>
            {error && <p className="text-red-500 text-xs font-bold">{error}</p>}
            <button type="submit" className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-all active:scale-[.98]">CREATE ACCOUNT</button>
          </form>
        )}
      </Glass>
      <p className="text-slate-700 text-xs mt-8">v3.0 · MySQL Database Connected · © 2026</p>
    </div>
  )
}


const RMETA = { 
  patient: { label: 'Patient', dot: 'bg-red-500', pill: 'bg-red-600/20 text-red-400 border-red-600/30' }, 
  driver: { label: 'Driver', dot: 'bg-amber-500', pill: 'bg-amber-500/20 text-amber-400 border-amber-500/30' }, 
  dispatcher: { label: 'Dispatcher', dot: 'bg-blue-500', pill: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  hospital: { label: 'Hospital', dot: 'bg-green-500', pill: 'bg-green-600/20 text-green-400 border-green-600/30' }
}
function NavBar({ role, onLogout }) {
  const m = RMETA[role] || {}
  return (
    <nav className="bg-[#050e1d]/95 border-b border-white/10 backdrop-blur-xl sticky top-0 z-[999] px-4 md:px-8 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3"><span className="text-2xl drop-shadow-[0_0_12px_rgba(239,68,68,.5)]">🚨</span><span className="text-xl font-black text-white" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Swift<span className="text-red-500">Aid</span></span></div>
      <div className="flex items-center gap-3">
        <div className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${m.pill}`}><span className={`w-2 h-2 rounded-full ${m.dot} animate-pulse`} />{m.label}</div>
        <button id="logout-btn" onClick={onLogout} className="bg-white/8 hover:bg-white/15 text-white text-xs font-semibold px-4 py-2 rounded-lg border border-white/10 hover:border-white/20 transition-all">← Logout</button>
      </div>
    </nav>
  )
}

function UserProfileScreen({ onContinue, initialData, userId }) {
  const [p, setP] = useState(initialData || { name: '', age: '', blood: 'O+', conditions: [], allergies: '', previousRecords: '', ec1name: '', ec1phone: '', ec2name: '', ec2phone: '' })
  const [saving, setSaving] = useState(false)
  const fld = (k, v) => setP(x => ({ ...x, [k]: v }))
  const toggleC = c => setP(x => {
    if (c === 'None') return { ...x, conditions: x.conditions.includes('None') ? [] : ['None'] }
    const f = x.conditions.filter(i => i !== 'None')
    return { ...x, conditions: f.includes(c) ? f.filter(i => i !== c) : [...f, c] }
  })
  const valid = p.name.trim() && String(p.age).trim()
  const inp = 'w-full bg-[#0a1e38] border border-white/15 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-red-500/50 transition-colors placeholder-slate-600'

  const handleSave = async () => {
    setSaving(true)
    try {
      await fetch(`${API}/profiles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          name: p.name, age: p.age, blood_group: p.blood,
          conditions: p.conditions, allergies: p.allergies,
          previous_records: p.previousRecords,
          ec1name: p.ec1name, ec1phone: p.ec1phone,
          ec2name: p.ec2name, ec2phone: p.ec2phone
        })
      })
      onContinue(p)
    } catch (err) { console.error('Save failed', err) }
    setSaving(false)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#020b18] via-[#071324] to-[#0c1f3a] p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-5 fu">
        <div className="text-center py-4">
          <span className="text-4xl block mb-2">🩺</span>
          <h2 className="text-3xl font-black text-white" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Medical Profile Setup</h2>
          <p className="text-slate-400 text-sm mt-1">Your data is stored securely in our MySQL database</p>
        </div>
        <div className="flex justify-end">
          <button id="autofill-btn" onClick={() => setP(DEMO_PROFILE)} className="text-xs font-semibold text-blue-400 hover:text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 px-4 py-2 rounded-lg transition-all">⚡ Auto-fill Demo Data</button>
        </div>
        <Glass className="p-6 space-y-4">
          <h3 className="text-white font-bold flex items-center gap-2" style={{ fontFamily: 'Rajdhani,sans-serif' }}><span>👤</span> Personal Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2"><label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Full Name *</label><input className={inp} value={p.name} onChange={e => fld('name', e.target.value)} placeholder="Enter your full name" /></div>
            <div><label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Age *</label><input type="number" className={inp} value={p.age} onChange={e => fld('age', e.target.value)} placeholder="Age" /></div>
            <div><label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Blood Group</label>
              <select className={inp} value={p.blood} onChange={e => fld('blood', e.target.value)}>
                {BLOODS.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2"><label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Allergies</label><input className={inp} value={p.allergies} onChange={e => fld('allergies', e.target.value)} placeholder="e.g. Penicillin, NSAIDs" /></div>
            <div className="sm:col-span-2">
              <label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Previous Medical Records</label>
              <textarea className={`${inp} min-h-[80px] resize-none`} value={p.previousRecords} onChange={e => fld('previousRecords', e.target.value)} placeholder="Enter previous surgeries, chronic illnesses, or recent treatments..." />
              <p className="text-[10px] text-blue-400/60 mt-1.5 italic">Stored in your private database. Available to hospitals during emergencies.</p>
            </div>
          </div>
          <div>
            <label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-2">Known Conditions</label>
            <div className="flex flex-wrap gap-2">
              {CONDS.map(c => (
                <button key={c} id={`cond-${c.replace(/\s/g, '-')}`} onClick={() => toggleC(c)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${p.conditions.includes(c) ? 'bg-red-600/30 text-red-400 border-red-600/60' : 'bg-white/5 text-slate-400 border-white/15 hover:bg-white/10'}`}>{c}</button>
              ))}
            </div>
          </div>
        </Glass>
        <Glass className="p-6 space-y-4">
          <h3 className="text-white font-bold flex items-center gap-2" style={{ fontFamily: 'Rajdhani,sans-serif' }}><span>📞</span> Emergency Contacts</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Contact 1 – Name</label><input className={inp} value={p.ec1name} onChange={e => fld('ec1name', e.target.value)} placeholder="Full name" /></div>
            <div><label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Contact 1 – Phone</label><input type="tel" className={inp} value={p.ec1phone} onChange={e => fld('ec1phone', e.target.value)} placeholder="+91 XXXXX XXXXX" /></div>
            <div><label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Contact 2 – Name</label><input className={inp} value={p.ec2name} onChange={e => fld('ec2name', e.target.value)} placeholder="Full name" /></div>
            <div><label className="text-slate-400 text-xs font-semibold uppercase tracking-wider block mb-1.5">Contact 2 – Phone</label><input type="tel" className={inp} value={p.ec2phone} onChange={e => fld('ec2phone', e.target.value)} placeholder="+91 XXXXX XXXXX" /></div>
          </div>
        </Glass>
        <button id="continue-to-sos" onClick={handleSave} disabled={!valid || saving} className={`w-full py-4 rounded-2xl font-black text-lg uppercase tracking-wider transition-all duration-300 shadow-2xl ${valid && !saving ? 'bg-red-600 hover:bg-red-500 text-white shadow-[0_0_30px_rgba(239,68,68,.4)] active:scale-[.98]' : 'bg-slate-800 text-slate-600 cursor-not-allowed'}`} style={{ fontFamily: 'Rajdhani,sans-serif' }}>{saving ? 'Saving to Database...' : 'Save & Continue to SOS Dashboard →'}</button>
      </div>
    </div>
  )
}


const R = 58, C = 2 * Math.PI * R
function UserDashboard({ profile, onEditProfile, selHosp, setSelHosp }) {
  const [hospitals, setHospitals] = useState([])
  const [prog, setprog] = useState(0)
  const [phase, setphase] = useState('idle')
  const [cTimer, setCt] = useState(3)
  const [etaSec, setEta] = useState(287)
  const [ambPos, setAmb] = useState(AS)
  const [ambT, setAmbT] = useState(0)
  const [toast, setToast] = useState({ msg: '', on: false })
  const [toast2, setToast2] = useState({ msg: '', on: false })
  const [toastVoice, setToastVoice] = useState({ msg: '', on: false })
  const [sosFor, setSosFor] = useState(null)
  const [showProfile, setShowProfile] = useState(false)
  const [listening, setListening] = useState(false)
  const pRef = useRef(), iRef = useRef(), cRef = useRef(), aRef = useRef(), eRef = useRef(), recogRef = useRef()

  // Fetch hospitals from database
  useEffect(() => {
    fetch(`${API}/hospitals`).then(r => r.json()).then(data => {
      const mapped = data.map(h => ({ ...h, dist: h.distance, pos: [h.lat || 12.96, h.lng || 77.58] }))
      setHospitals(mapped)
      if (mapped.length > 0 && !selHosp?.id) setSelHosp(mapped[0])
    }).catch(() => {})
  }, [])

  const showToast = (msg, which = 1) => {
    const fn = which === 1 ? setToast : which === 2 ? setToast2 : setToastVoice
    fn({ msg, on: true })
    setTimeout(() => fn(t => ({ ...t, on: false })), 4000)
  }

  const handleSOS = useCallback((who) => {
    clearInterval(cRef.current); setphase('done'); setSosFor(who)
    if (who === 'self') {
      showToast(`📱 SMS sent to ${profile?.ec1name || 'emergency contacts'}!`, 1)
      setTimeout(() => showToast(`📋 Medical data sent to ${selHosp?.name || 'Hospital'}`, 2), 2200)
      speak(`SOS Activated. Dispatching ambulance to ${selHosp?.name || 'nearest hospital'}. Information shared.`)
    }
    aRef.current = setInterval(() => setAmbT(t => { const n = Math.min(t + 0.0015, 1); setAmb([lerp(AS[0], U[0], n), lerp(AS[1], U[1], n)]); return n }), 200)
    eRef.current = setInterval(() => setEta(s => Math.max(s - 1, 0)), 1000)
    setTimeout(() => speak("Ambulance is on the way. Live status updated on your dashboard."), 3000)
  }, [profile, selHosp])

  // Voice SOS Recognition
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition || phase !== 'idle') return;

    const recog = new SpeechRecognition();
    recog.continuous = true;
    recog.lang = 'en-US';
    recog.interimResults = false;

    recog.onstart = () => setListening(true);
    recog.onend = () => { if (phase === 'idle') recog.start(); else setListening(false); };
    recog.onerror = () => { setListening(false); };

    recog.onresult = (event) => {
      const last = event.results.length - 1;
      const cmd = event.results[last][0].transcript.toLowerCase();
      const triggers = ['help me', 'call ambulance', 'emergency', 'save me'];
      if (triggers.some(t => cmd.includes(t))) {
        showToast("Voice SOS Activated", 3);
        setphase('confirm');
        speak("Voice trigger detected. Initializing emergency SOS.");
      }
    };

    recog.start();
    recogRef.current = recog;
    return () => { if (recogRef.current) recogRef.current.stop(); };
  }, [phase]);

  const startPress = useCallback(e => {
    e.preventDefault(); if (phase !== 'idle') return
    pRef.current = Date.now()
    iRef.current = setInterval(() => { const el = (Date.now() - pRef.current) / 3000; if (el >= 1) { clearInterval(iRef.current); setprog(0); setphase('confirm') } else setprog(el) }, 30)
  }, [phase])
  const cancelPress = useCallback(() => { if (phase !== 'idle') return; clearInterval(iRef.current); setprog(0) }, [phase])

  useEffect(() => {
    if (phase === 'confirm') { setCt(3); cRef.current = setInterval(() => setCt(t => { if (t <= 1) { clearInterval(cRef.current); handleSOS('self'); return 0 } return t - 1 }), 1000) }
    return () => clearInterval(cRef.current)
  }, [phase, handleSOS])

  const done = phase === 'done', off = C - prog * C
  const hostBadge = h => h.status === 'Open' ? 'bg-green-600/20 text-green-400 border-green-600/40' : h.status === 'Busy' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : 'bg-red-600/20 text-red-400 border-red-600/40'

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#020b18] via-[#071324] to-[#0b1d36] p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-5">
        
        {/* Voice Indicator */}
        <div className="flex justify-end">
          <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase border transition-all ${listening ? 'bg-green-500/20 text-green-400 border-green-500/30' : done ? 'bg-slate-800 text-slate-500 border-white/5' : 'bg-red-500/20 text-red-400 border-red-500/30'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${listening ? 'bg-green-400 animate-pulse' : done ? 'bg-slate-600' : 'bg-red-500'}`} />
            {listening ? 'Voice Listening' : done ? 'Voice Off' : 'Voice Trigger Active'}
          </div>
        </div>

        {/* profile summary bar */}
        {profile?.name && (
          <div className="flex items-center justify-between bg-[#0d2040]/50 border border-white/10 rounded-xl px-4 py-2.5">
            <div className="flex items-center gap-3">
              <span className="text-lg">👤</span>
              <div>
                <span className="text-white font-semibold text-sm">{profile.name}</span>
                <span className="text-slate-500 text-xs ml-2">· {profile.age}y · <span className="text-red-400 font-bold">{profile.blood}</span></span>
                <div className="flex items-center gap-1 mt-0.5"><span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-pulse" /><span className="text-blue-400 text-[10px] uppercase font-bold tracking-wider">Health Records Synced with Database</span></div>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setShowProfile(v => !v)} className="text-xs text-slate-400 hover:text-white bg-white/8 hover:bg-white/15 px-3 py-1 rounded-lg border border-white/10 transition-all">{showProfile ? 'Hide' : 'View'} Profile</button>
              <button onClick={onEditProfile} className="text-xs text-blue-400 hover:text-white bg-blue-500/10 hover:bg-blue-500/20 px-3 py-1 rounded-lg border border-blue-500/30 transition-all">Edit</button>
            </div>
          </div>
        )}
        {showProfile && profile && <PatientCard p={profile} title="Your Medical Profile" />}

        {/* location */}
        <Glass className="p-4 flex items-center gap-4">
          <span className="text-2xl">📍</span>
          <div><div className="text-white font-bold">Brigade Road, Bengaluru</div><div className="text-slate-400 text-xs font-mono mt-0.5">12.9716° N, 77.5946° E · Karnataka, India</div></div>
          <div className="ml-auto flex items-center gap-1.5"><span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" /><span className="text-green-400 text-xs font-semibold">GPS Active</span></div>
        </Glass>

        {/* nearby hospitals from database */}
        {!done && hospitals.length > 0 && (
          <Glass className="p-5">
            <h3 className="text-white font-bold mb-3 flex items-center gap-2" style={{ fontFamily: 'Rajdhani,sans-serif' }}><span>🏥</span> Nearby Hospitals <span className="text-blue-400 text-[10px] font-normal ml-1 bg-blue-500/10 px-2 py-0.5 rounded-full">🗄️ From Database</span></h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {hospitals.map(h => (
                <button key={h.id} id={`hosp-${h.id}`} onClick={() => h.status !== 'Full' && setSelHosp(h)} className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all ${selHosp?.id === h.id ? 'bg-blue-600/20 border-blue-500/50' : 'bg-white/5 border-white/10 hover:bg-white/8'} ${h.status === 'Full' ? 'opacity-50 cursor-not-allowed' : ''}`}>
                  <div>
                    <div className="text-white text-sm font-semibold">{h.name}</div>
                    <div className="text-slate-500 text-xs mt-0.5">{h.dist} · {h.beds} beds</div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${hostBadge(h)}`}>{h.status}</span>
                    {selHosp?.id === h.id && <span className="text-blue-400 text-[10px] font-bold">✓ Selected</span>}
                  </div>
                </button>
              ))}
            </div>
          </Glass>
        )}

        {/* SOS */}
        <Glass className="p-8 flex flex-col items-center relative overflow-hidden">
          {phase === 'confirm' && (
            <div className="absolute inset-0 bg-[#030c1a]/96 backdrop-blur-sm z-10 flex flex-col items-center justify-center p-8 fu">
              <span className="text-5xl mb-3">🚨</span>
              <h3 className="text-white text-2xl font-black mb-2" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Emergency Alert!</h3>
              <p className="text-slate-300 text-sm mb-1 text-center">Dispatching to <span className="text-blue-400 font-bold">{selHosp?.name || 'Hospital'}</span></p>
              <p className="text-slate-400 text-sm mb-7 text-center">Who is this for? Auto-confirming in <span className="text-red-400 font-bold">{cTimer}s</span></p>
              <div className="flex gap-4 w-full max-w-xs">
                <button id="confirm-self" onClick={() => handleSOS('self')} className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-4 rounded-xl text-sm transition-all active:scale-95">👤 This is ME</button>
                <button id="confirm-other" onClick={() => handleSOS('other')} className="flex-1 bg-slate-700 hover:bg-slate-600 text-white font-bold py-4 rounded-xl text-sm transition-all active:scale-95">👥 Someone ELSE</button>
              </div>
            </div>
          )}
          <p className="text-slate-400 text-sm mb-6 text-center">{done ? '✅ Ambulance dispatched. Help is on the way!' : 'Hold 3 seconds or say "Help me" / "Emergency"'}</p>
          <div className="relative flex items-center justify-center">
            <svg width="170" height="170" className="-rotate-90">
              <circle cx="85" cy="85" r={R} fill="none" stroke={done ? '#16a34a30' : '#1e3a5f'} strokeWidth="9" />
              {!done && <circle cx="85" cy="85" r={R} fill="none" stroke="#ef4444" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${C} ${C}`} strokeDashoffset={off} style={{ transition: 'stroke-dashoffset .03s linear' }} />}
              {done && <circle cx="85" cy="85" r={R} fill="none" stroke="#22c55e" strokeWidth="9" />}
            </svg>
            <button id="sos-btn" onMouseDown={startPress} onMouseUp={cancelPress} onMouseLeave={cancelPress} onTouchStart={startPress} onTouchEnd={cancelPress} disabled={done}
              className={`absolute w-28 h-28 rounded-full flex flex-col items-center justify-center select-none font-black text-white transition-all duration-300 ${done ? 'bg-green-600 shadow-[0_0_50px_rgba(34,197,94,.5)] cursor-default' : 'bg-red-600 hover:bg-red-500 active:scale-95 sgl cursor-pointer shadow-[0_0_40px_rgba(239,68,68,.4)]'}`} style={{ fontFamily: 'Rajdhani,sans-serif' }}>
              {done ? <><span className="text-3xl">✅</span><span className="text-[10px] font-semibold mt-1 text-center leading-tight px-1">Ambulance<br />Dispatched</span></> : <><span className="text-3xl">SOS</span>{prog > 0 && <span className="text-xs font-normal mt-0.5">{Math.ceil((1 - prog) * 3)}s</span>}</>}
            </button>
          </div>
          {!done && prog === 0 && <p className="text-slate-600 text-xs mt-6">Release before 3 seconds to cancel</p>}
        </Glass>

        {done && (
          <>
            <div className="grid grid-cols-2 gap-4 fu">
              <Glass className="p-5"><div className="text-slate-400 text-xs font-semibold mb-2">🚑 Nearest Ambulance</div><div className="text-white font-bold">AMB-004 Victor</div><div className="text-amber-400 text-sm mt-1 font-semibold">2.8 km away</div></Glass>
              <Glass className="p-5"><div className="text-slate-400 text-xs font-semibold mb-2">⏱ Live ETA</div><div className="text-white font-black text-4xl" style={{ fontFamily: 'Rajdhani,sans-serif' }}>{fmt(etaSec)}</div><div className="text-slate-500 text-xs mt-1">Estimated arrival</div></Glass>
            </div>
            <Glass className="p-4 flex items-center gap-4 fu">
              <span className="text-3xl">🏥</span>
              <div className="flex-1"><div className="text-white font-bold">{selHosp?.name || 'Hospital'}</div><div className="text-slate-400 text-xs mt-0.5">{selHosp?.dist || ''} · {selHosp?.beds || 0} beds available</div></div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${selHosp ? hostBadge(selHosp) : ''}`}>{selHosp?.status === 'Open' ? '✓ OPEN' : selHosp?.status === 'Busy' ? '⚡ BUSY' : '⛔ FULL'}</span>
            </Glass>
          </>
        )}

        <Glass className="p-3">
          <p className="text-slate-400 text-xs font-semibold mb-2 px-1">📡 Live Location Map</p>
          <div className="h-64 md:h-80 rounded-xl overflow-hidden border border-white/10">
            <MapContainer center={U} zoom={14} style={{ height: '100%', width: '100%' }} zoomControl={false} key="user-map">
              <TileLayer url={DARK_TILES} attribution="© CartoDB" maxZoom={19} />
              <Marker position={U} icon={redIcon()}><Popup>📍 Your Location</Popup></Marker>
              <Marker position={ambPos} icon={amberIcon('AMB')}><Popup>🚑 AMB-004</Popup></Marker>
              {selHosp?.pos && <Marker position={selHosp.pos} icon={greenIcon()}><Popup>🏥 {selHosp.name}</Popup></Marker>}
              <Polyline positions={[ambPos, U]} pathOptions={{ color: '#f59e0b', weight: 2.5, dashArray: '6, 10', opacity: .8 }} />
            </MapContainer>
          </div>
        </Glass>
      </div>
      <Toast msg={toast.msg} on={toast.on} />
      <Toast msg={toastVoice.msg} on={toastVoice.on} variant="voice" />
      <div className={`fixed bottom-6 left-6 z-[9999] bg-blue-700 text-white px-5 py-3 rounded-xl text-sm font-semibold shadow-2xl flex items-center gap-2 transition-all duration-500 ${toast2.on ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 pointer-events-none'}`}>📋 {toast2.msg}</div>
    </div>
  )
}

function DriverDashboard({ patient, destination }) {
  const [etaP, setEtaP] = useState(287)
  const [etaH, setEtaH] = useState(540)
  const [ambPos, setAmb] = useState(AS)
  const [voiceOn, setVoiceOn] = useState(true)
  const lastStep = useRef(-1)
  const lastSigs = useRef([])

  useEffect(() => {
    const e = setInterval(() => { setEtaP(p => Math.max(p - 1, 0)); setEtaH(h => Math.max(h - 1, 0)) }, 1000)
    const a = setInterval(() => setAmb(pos => [lerp(AS[0], U[0], .0008), lerp(AS[1], U[1], .0008)]), 200) // Simplification for voice watch
    return () => { clearInterval(e); clearInterval(a) }
  }, [])

  const sigs = signalStates(etaP), step = activeNav(etaP)

  // Voice Guidance Logic
  useEffect(() => {
    if (!voiceOn) return;
    if (step !== lastStep.current) {
      speak(NAV[step].t);
      lastStep.current = step;
    }
    const currentSig = sigs[step] || 'ahead';
    if (currentSig === 'cleared' && lastSigs.current[step] !== 'cleared') {
      speak(`Signal at ${SIGNALS[step].name} is now cleared. Proceed with caution.`);
    }
    lastSigs.current = sigs;
  }, [step, sigs, voiceOn]);

  useEffect(() => {
    if (voiceOn) {
      speak("System initialized. Priority case assigned. Navigating to patient at Brigade Road.");
      setTimeout(() => speak("AI Signal corridor activated for your route."), 4000);
    }
  }, [voiceOn]);

  const sigColor = s => s === 'cleared' ? 'bg-green-500' : s === 'preparing' ? 'bg-amber-400 animate-pulse' : 'bg-slate-600'
  const sigLabel = s => s === 'cleared' ? 'Cleared' : s === 'preparing' ? 'Preparing' : 'Ahead'
  
  const destPos = destination?.pos || HL
  const pData = patient || { name: 'Emergency Case', age: '--', blood: '--', conditions: [], allergies: '--', previousRecords: '--' }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#020b18] via-[#071324] to-[#0b1d36] p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-5 shadow-2xl transition-all duration-500 fu">
        
        {/* Voice Control */}
        <div className="flex justify-between items-center bg-[#0d2040]/50 border border-white/10 rounded-xl px-4 py-2.5">
          <div className="flex items-center gap-3">
            <span className="text-xl">🎙️</span>
            <div>
              <div className="text-white font-bold text-sm">AI Voice Guidance</div>
              <div className="text-slate-400 text-[10px] uppercase font-bold tracking-tighter">Current: {voiceOn ? NAV[step].t : 'Silent Mode'}</div>
            </div>
          </div>
          <button onClick={() => setVoiceOn(!voiceOn)} className={`px-4 py-1.5 rounded-lg text-xs font-bold border transition-all ${voiceOn ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-white/5 text-slate-400 border-white/10'}`}>
            Voice {voiceOn ? 'ON' : 'OFF'}
          </button>
        </div>

        <Glass className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1"><span className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Case ID</span><span className="text-amber-400 font-mono font-bold text-sm bg-amber-500/10 px-2 py-0.5 rounded">CASE-2847</span></div>
            <div className="text-white text-2xl font-black" style={{ fontFamily: 'Rajdhani,sans-serif' }}>{pData.name}</div>
            <div className="text-slate-400 text-xs mt-0.5">Patient Status · Cardiac Emergency</div>
          </div>
          <Badge level="CRITICAL" />
        </Glass>

        <PatientCard p={pData} title="Patient Medical Info Card" />

        <div className="grid grid-cols-2 gap-4">
          <Glass className="p-5"><div className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">⏱ ETA to Patient</div><div className="text-4xl font-black text-red-400" style={{ fontFamily: 'Rajdhani,sans-serif' }}>{fmt(etaP)}</div><div className="text-slate-500 text-xs mt-1">Brigade Road, Bengaluru</div></Glass>
          <Glass className="p-5"><div className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">🏥 ETA to Hospital</div><div className="text-4xl font-black text-green-400" style={{ fontFamily: 'Rajdhani,sans-serif' }}>{fmt(etaH)}</div><div className="text-slate-500 text-xs mt-1">{destination?.name || 'Manipal Hospital'}</div></Glass>
        </div>

        <Glass className="p-5">
        <div className="flex items-center gap-2 mb-4"><span className="text-lg">🚦</span><h3 className="text-white font-bold" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Signal Corridor</h3><span className="ml-auto text-xs text-green-400 font-semibold bg-green-500/10 px-2 py-0.5 rounded-full border border-green-500/20">AI Managed</span></div>
          <div className="space-y-3">
            {SIGNALS.map((s, i) => (
              <div key={s.name} className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/5">
                <span className={`w-3 h-3 rounded-full shrink-0 ${sigColor(sigs[i])}`} /><div className="flex-1 min-w-0"><div className="text-white text-sm font-semibold truncate">{s.name}</div><div className="text-slate-500 text-xs">{s.road}</div></div>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${sigs[i] === 'cleared' ? 'text-green-400 bg-green-500/15' : 'text-slate-500 bg-slate-700/50'}`}>{sigLabel(sigs[i])}</span>
              </div>
            ))}
          </div>
        </Glass>
        <Glass className="p-3">
          <div className="h-72 rounded-xl overflow-hidden border border-white/10">
            <MapContainer center={U} zoom={14} style={{ height: '100%', width: '100%' }} zoomControl={false} key="driver-map">
              <TileLayer url={DARK_TILES} attribution="© CartoDB" maxZoom={19} />
              <Marker position={U} icon={redIcon()} />
              <Marker position={destPos} icon={greenIcon()} />
            </MapContainer>
          </div>
        </Glass>
      </div>
    </div>
  )
}

function HospitalDashboard() {
  return <DispatcherDashboard isHospitalView={true} />
}

function DispatcherDashboard({ isHospitalView = false }) {
  const [etaC, setEtaC] = useState(287)
  const [amb4, setAmb4] = useState([12.996, 77.618])
  const [t4, setT4] = useState(0)
  const [fleetData, setFleetData] = useState([])
  const [hospData, setHospData] = useState([])
  const [patients, setPatients] = useState([])

  useEffect(() => {
    fetch(`${API}/fleet`).then(r => r.json()).then(d => setFleetData(Array.isArray(d) ? d : [])).catch(() => {})
    fetch(`${API}/hospitals`).then(r => r.json()).then(d => setHospData(Array.isArray(d) ? d : [])).catch(() => {})
    fetch(`${API}/profiles`).then(r => r.json()).then(d => setPatients(Array.isArray(d) ? d : [])).catch(() => {})
  }, [])

  useEffect(() => {
    const e = setInterval(() => setEtaC(s => Math.max(s - 1, 0)), 1000)
    const a = setInterval(() => setT4(t => { const n = (t + .0015) % 1; setAmb4([lerp(12.996, U[0], n), lerp(77.618, U[1], n)]); return n }), 200)
    return () => { clearInterval(e); clearInterval(a) }
  }, [])

  const fleetWithEta = (Array.isArray(fleetData) ? fleetData : []).map(f => ({ ...f, sev: f.severity || 'STABLE', etaDisplay: f.is_live ? fmt(etaC) : '--', live: f.is_live }))
  const sevDot = s => s === 'CRITICAL' ? 'bg-red-500' : s === 'SERIOUS' ? 'bg-amber-400' : 'bg-green-500'
  const bedColor = h => h.capacity >= 90 ? 'bg-red-600/20 text-red-400 border-red-600/40' : h.capacity >= 70 ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : 'bg-green-600/20 text-green-400 border-green-600/40'
  const bedBar = h => h.capacity >= 90 ? 'bg-red-500' : h.capacity >= 70 ? 'bg-amber-500' : 'bg-green-500'

  const latestPatient = patients.length > 0 ? { ...patients[patients.length - 1], blood: patients[patients.length - 1].blood_group, previousRecords: patients[patients.length - 1].previous_records } : null

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#020b18] via-[#071324] to-[#0b1d36] p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-5 fu">
        <header className="flex justify-between items-center bg-[#0d2040]/50 p-4 rounded-2xl border border-white/10 mb-4">
          <div>
            <h2 className="text-xl font-black text-white" style={{ fontFamily: 'Rajdhani,sans-serif' }}>{isHospitalView ? 'Hospital' : 'Dispatcher'} <span className="text-blue-400">Control Panel</span></h2>
            <p className="text-slate-500 text-[10px] uppercase font-bold tracking-widest">{isHospitalView ? 'Triage & Bed Management' : 'Fleet & Resource Monitoring'}</p>
          </div>
          <div className="flex items-center gap-4">
             <div className="text-right hidden sm:block"><div className="text-white text-xs font-bold">System Status</div><div className="text-green-400 text-[10px] font-black uppercase">● All Systems Nominal</div></div>
          </div>
        </header>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[{ label: 'Active Calls', val: String(fleetWithEta.filter(f => f.status?.includes('Route')).length || 0), icon: '📞', col: 'text-red-400' }, { label: 'Available Units', val: String(fleetWithEta.filter(f => f.status === 'Available').length || 0), icon: '🚑', col: 'text-green-400' }, { label: 'Total Hospitals', val: String(hospData.length), icon: '🏥', col: 'text-amber-400' }, { label: 'Total Patients', val: String(patients.length), icon: '👥', col: 'text-blue-400' }].map(s => <Glass key={s.label} className="p-5"><div className="flex items-center gap-2 mb-2"><span className="text-xl">{s.icon}</span><div className="text-slate-400 text-xs font-semibold leading-tight">{s.label}</div></div><div className={`text-4xl font-black ${s.col}`} style={{ fontFamily: 'Rajdhani,sans-serif' }}>{s.val}</div></Glass>)}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-5">
            <Glass className="p-5">
              <h3 className="text-white font-bold mb-4 flex items-center gap-2" style={{ fontFamily: 'Rajdhani,sans-serif' }}><span>🚑</span> Live Fleet Status</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-slate-500 text-xs uppercase tracking-wider border-b border-white/10"><th className="pb-2 text-left">Unit</th><th className="pb-2 text-left">Severity</th><th className="pb-2 text-left hidden sm:table-cell">Status</th><th className="pb-2 text-right">ETA</th></tr></thead>
                  <tbody className="divide-y divide-white/5">
            {fleetWithEta.length > 0 ? fleetWithEta.map(f => (
                      <tr key={f.id} className="hover:bg-white/5 transition-colors">
                        <td className="py-3 pr-3"><div className="flex items-center gap-2"><span className={`w-2.5 h-2.5 rounded-full shrink-0 ${sevDot(f.sev)}`} /><span className="text-white font-bold font-mono text-xs">{f.id}</span></div><div className="text-slate-500 text-xs pl-[18px] mt-0.5">{f.driver}</div></td>
                        <td className="py-3 pr-3"><Badge level={f.sev} /></td>
                        <td className="py-3 pr-3 hidden sm:table-cell"><span className="text-slate-400 text-xs">{f.status}</span></td>
                        <td className="py-3 text-right"><span className={`font-mono font-bold text-sm ${f.live ? 'text-red-400' : 'text-slate-600'}`}>{f.etaDisplay}</span></td>
                      </tr>
                    )) : <tr><td colSpan="4" className="py-6 text-center text-slate-500 text-sm">No ambulances in database</td></tr>}
                  </tbody>
                </table>
              </div>
            </Glass>
            {latestPatient ? <PatientCard p={latestPatient} title="Latest Patient (from Database)" /> : <Glass className="p-4 text-slate-500 text-sm text-center">No patient profiles in database yet</Glass>}
          </div>

          <Glass className="p-3">
            <p className="text-slate-400 text-xs font-semibold mb-2 px-1">📡 Fleet Map</p>
            <div className="h-80 rounded-xl overflow-hidden border border-white/10">
              <MapContainer center={U} zoom={13} style={{ height: '100%', width: '100%' }} zoomControl={false} key="disp-map">
                <TileLayer url={DARK_TILES} attribution="© CartoDB" maxZoom={19} />
                <Marker position={amb4} icon={sevIcon('CRITICAL', '004')}><Popup>🚑 AMB-004 CRITICAL</Popup></Marker>
                {fleetWithEta.filter(f => f.id !== 'AMB-004').map(f => <Marker key={f.id} position={[f.lat || 12.97, f.lng || 77.59]} icon={sevIcon(f.severity || 'STABLE', f.id.slice(-3))}><Popup>🚑 {f.id}</Popup></Marker>)}
                <Marker position={U} icon={redIcon()}><Popup>🆘 Patient</Popup></Marker>
                <Marker position={HL} icon={greenIcon()}><Popup>🏥 Manipal Hospital</Popup></Marker>
                <Polyline positions={[amb4, U]} pathOptions={{ color: '#ef4444', weight: 2.5, opacity: .8 }} />
              </MapContainer>
            </div>
          </Glass>
        </div>

        <Glass className="p-5">
          <h3 className="text-white font-bold mb-4 flex items-center gap-2" style={{ fontFamily: 'Rajdhani,sans-serif' }}><span>🏥</span> Hospital Bed Availability</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {hospData.map(h => (
              <div key={h.id} className="bg-white/5 border border-white/8 rounded-xl p-4">
                <div className="flex items-start justify-between gap-2 mb-3"><div><div className="text-white font-bold text-sm leading-tight">{h.name}</div><div className="text-slate-500 text-xs mt-0.5">{h.distance}</div></div><span className={`text-xs font-bold px-2 py-0.5 rounded-full border shrink-0 ${bedColor(h)}`}>{h.beds} beds</span></div>
                <div className="mb-2"><div className="flex justify-between text-xs mb-1"><span className="text-slate-500">Capacity</span><span className={`font-semibold ${h.capacity >= 90 ? 'text-red-400' : h.capacity >= 70 ? 'text-amber-400' : 'text-green-400'}`}>{h.capacity}%</span></div><div className="w-full bg-white/10 rounded-full h-2"><div className={`h-2 rounded-full transition-all ${bedBar(h)}`} style={{ width: `${h.capacity}%` }} /></div></div>
                <div className={`text-xs font-semibold ${h.status === 'Full' ? 'text-red-400' : h.status === 'Busy' ? 'text-amber-400' : 'text-green-400'}`}>{h.status === 'Full' ? '⛔' : h.status === 'Busy' ? '⚠️' : '✅'} {h.status}</div>
              </div>
            ))}
          </div>
        </Glass>
      </div>
    </div>
  )
}

function AdminDashboard({ onLogout }) {
  const [hospitals, setHospitals] = useState([])
  const [fleet, setFleet] = useState([])
  const [users, setUsers] = useState([])
  const [logs, setLogs] = useState([])
  const [tab, setTab] = useState('hospitals')
  const [newHosp, setNewHosp] = useState({ name: '', distance: '', beds: 0, capacity: 0, status: 'Open', lat: 0, lng: 0 })
  const [newAmb, setNewAmb] = useState({ id: '', driver: '', severity: 'STABLE', status: 'Available', lat: 0, lng: 0 })
  const inp = 'w-full bg-[#0a1e38] border border-white/15 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50 transition-colors placeholder-slate-600'

  const fetchAll = async () => {
    try {
      const [rh, rf, ru, rl] = await Promise.all([fetch(`${API}/hospitals`), fetch(`${API}/fleet`), fetch(`${API}/users`), fetch(`${API}/logs`)])
      setHospitals(await rh.json()); setFleet(await rf.json()); setUsers(await ru.json()); setLogs(await rl.json())
    } catch {}
  }
  useEffect(() => { fetchAll() }, [])

  const addHosp = async () => {
    if (!newHosp.name) return
    await fetch(`${API}/hospitals`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newHosp) })
    fetchAll(); setNewHosp({ name: '', distance: '', beds: 0, capacity: 0, status: 'Open', lat: 0, lng: 0 })
  }
  const delHosp = async (id) => { await fetch(`${API}/hospitals/${id}`, { method: 'DELETE' }); fetchAll() }

  const addAmb = async () => {
    if (!newAmb.id || !newAmb.driver) return
    await fetch(`${API}/fleet`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newAmb) })
    fetchAll(); setNewAmb({ id: '', driver: '', severity: 'STABLE', status: 'Available', lat: 0, lng: 0 })
  }
  const delAmb = async (id) => { await fetch(`${API}/fleet/${id}`, { method: 'DELETE' }); fetchAll() }
  const delUser = async (id) => { await fetch(`${API}/users/${id}`, { method: 'DELETE' }); fetchAll() }

  const roleBadge = r => r === 'ADMIN' ? 'bg-purple-600/20 text-purple-400 border-purple-500/40' : r === 'DRIVER' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : r === 'DISPATCHER' ? 'bg-blue-500/20 text-blue-400 border-blue-500/40' : 'bg-green-600/20 text-green-400 border-green-600/40'

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#020b18] via-[#071324] to-[#0b1d36] p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6 fu">
        {/* Header */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#0d2040]/80 p-6 rounded-2xl border border-white/10 backdrop-blur-md">
          <div>
            <h1 className="text-3xl font-black text-white" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Admin <span className="text-red-500">Control Panel</span></h1>
            <p className="text-slate-400 text-sm mt-1">Manage Hospitals, Fleet & Users — All data stored in MySQL</p>
          </div>
          <button onClick={onLogout} className="bg-white/10 hover:bg-red-600/30 text-white px-6 py-2.5 rounded-xl transition-all border border-white/10 hover:border-red-500/30 text-sm font-semibold">← Logout</button>
        </header>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          <Glass className="p-5 text-center"><div className="text-3xl font-black text-blue-400" style={{ fontFamily: 'Rajdhani,sans-serif' }}>{hospitals.length}</div><div className="text-slate-400 text-xs font-semibold uppercase tracking-wider mt-1">🏥 Hospitals</div></Glass>
          <Glass className="p-5 text-center"><div className="text-3xl font-black text-amber-400" style={{ fontFamily: 'Rajdhani,sans-serif' }}>{fleet.length}</div><div className="text-slate-400 text-xs font-semibold uppercase tracking-wider mt-1">🚑 Ambulances</div></Glass>
          <Glass className="p-5 text-center"><div className="text-3xl font-black text-green-400" style={{ fontFamily: 'Rajdhani,sans-serif' }}>{users.length}</div><div className="text-slate-400 text-xs font-semibold uppercase tracking-wider mt-1">👥 Users</div></Glass>
        </div>

        {/* Tabs */}
        <div className="flex bg-white/5 rounded-xl p-1 gap-1">
          {['hospitals', 'fleet', 'users', 'logs'].map(t => (
            <button key={t} onClick={() => setTab(t)} className={`flex-1 py-3 rounded-lg text-sm font-bold uppercase tracking-wider transition-all ${tab === t ? (t === 'hospitals' ? 'bg-blue-600 text-white' : t === 'fleet' ? 'bg-amber-500 text-black' : t === 'users' ? 'bg-green-600 text-white' : 'bg-purple-600 text-white') : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
              {t === 'hospitals' ? '🏥' : t === 'fleet' ? '🚑' : t === 'users' ? '👥' : '📜'} {t}
            </button>
          ))}
        </div>

        {/* Hospital Tab */}
        {tab === 'hospitals' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Glass className="p-6 lg:col-span-1">
              <h3 className="text-white font-bold mb-4" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Add New Hospital</h3>
              <div className="space-y-3">
                <input className={inp} placeholder="Hospital Name *" value={newHosp.name} onChange={e => setNewHosp({...newHosp, name: e.target.value})} />
                <input className={inp} placeholder="Distance (e.g. 2.5 km)" value={newHosp.distance} onChange={e => setNewHosp({...newHosp, distance: e.target.value})} />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" className={inp} placeholder="Beds" value={newHosp.beds} onChange={e => setNewHosp({...newHosp, beds: parseInt(e.target.value) || 0})} />
                  <input type="number" className={inp} placeholder="Capacity %" value={newHosp.capacity} onChange={e => setNewHosp({...newHosp, capacity: parseInt(e.target.value) || 0})} />
                </div>
                <select className={inp} value={newHosp.status} onChange={e => setNewHosp({...newHosp, status: e.target.value})}>
                  <option value="Open">Open</option><option value="Busy">Busy</option><option value="Full">Full</option>
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" step="0.0001" className={inp} placeholder="Latitude" value={newHosp.lat} onChange={e => setNewHosp({...newHosp, lat: parseFloat(e.target.value) || 0})} />
                  <input type="number" step="0.0001" className={inp} placeholder="Longitude" value={newHosp.lng} onChange={e => setNewHosp({...newHosp, lng: parseFloat(e.target.value) || 0})} />
                </div>
                <button onClick={addHosp} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-all active:scale-[.98]">+ Add Hospital to Database</button>
              </div>
            </Glass>
            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-white font-bold px-1" style={{ fontFamily: 'Rajdhani,sans-serif' }}>All Hospitals ({hospitals.length})</h3>
              {hospitals.map(h => (
                <Glass key={h.id} className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-white font-semibold">{h.name}</div>
                    <div className="text-slate-500 text-xs mt-0.5">{h.distance} · {h.beds} beds · {h.capacity}% capacity</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${h.status === 'Open' ? 'bg-green-600/20 text-green-400 border-green-600/40' : h.status === 'Busy' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : 'bg-red-600/20 text-red-400 border-red-600/40'}`}>{h.status}</span>
                    <button onClick={() => delHosp(h.id)} className="text-red-400 hover:text-red-300 hover:bg-red-600/20 p-2 rounded-lg transition-all text-xs font-bold">✕</button>
                  </div>
                </Glass>
              ))}
              {hospitals.length === 0 && <Glass className="p-6 text-center text-slate-500">No hospitals added yet</Glass>}
            </div>
          </div>
        )}

        {/* Fleet Tab */}
        {tab === 'fleet' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Glass className="p-6 lg:col-span-1">
              <h3 className="text-white font-bold mb-4" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Register Ambulance</h3>
              <div className="space-y-3">
                <input className={inp} placeholder="Ambulance ID (e.g. AMB-010) *" value={newAmb.id} onChange={e => setNewAmb({...newAmb, id: e.target.value})} />
                <input className={inp} placeholder="Driver Name *" value={newAmb.driver} onChange={e => setNewAmb({...newAmb, driver: e.target.value})} />
                <select className={inp} value={newAmb.status} onChange={e => setNewAmb({...newAmb, status: e.target.value})}>
                  <option value="Available">Available</option><option value="En Route">En Route</option><option value="Standby">Standby</option>
                </select>
                <button onClick={addAmb} className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-3 rounded-xl transition-all active:scale-[.98]">+ Register Ambulance</button>
              </div>
            </Glass>
            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-white font-bold px-1" style={{ fontFamily: 'Rajdhani,sans-serif' }}>All Ambulances ({fleet.length})</h3>
              {fleet.map(f => (
                <Glass key={f.id} className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className={`w-3 h-3 rounded-full ${f.severity === 'CRITICAL' ? 'bg-red-500' : f.severity === 'SERIOUS' ? 'bg-amber-400' : 'bg-green-500'}`} />
                    <div>
                      <div className="text-white font-mono font-bold">{f.id}</div>
                      <div className="text-slate-500 text-xs">{f.driver} · {f.status}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge level={f.severity || 'STABLE'} />
                    <button onClick={() => delAmb(f.id)} className="text-red-400 hover:text-red-300 hover:bg-red-600/20 p-2 rounded-lg transition-all text-xs font-bold">✕</button>
                  </div>
                </Glass>
              ))}
              {fleet.length === 0 && <Glass className="p-6 text-center text-slate-500">No ambulances registered</Glass>}
            </div>
          </div>
        )}

        {/* Users Tab */}
        {tab === 'users' && (
          <div className="space-y-3">
            <h3 className="text-white font-bold px-1" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Registered Users ({users.length})</h3>
            {users.map(u => (
              <Glass key={u.id} className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <span className="text-2xl">{u.role === 'ADMIN' ? '👑' : u.role === 'DRIVER' ? '🚑' : u.role === 'DISPATCHER' ? '🖥️' : '🆘'}</span>
                  <div>
                    <div className="text-white font-semibold">{u.username}</div>
                    <div className="text-slate-500 text-xs">{u.email || 'No email'} · Joined {new Date(u.created_at).toLocaleDateString()}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${roleBadge(u.role)}`}>{u.role}</span>
                  {u.role !== 'ADMIN' && <button onClick={() => delUser(u.id)} className="text-red-400 hover:text-red-300 hover:bg-red-600/20 p-2 rounded-lg transition-all text-xs font-bold">✕</button>}
                </div>
              </Glass>
            ))}
          </div>
        )}

        {tab === 'logs' && (
          <div className="space-y-3">
            <h3 className="text-white font-bold px-1" style={{ fontFamily: 'Rajdhani,sans-serif' }}>Activity Timings ({logs.length})</h3>
            <Glass className="overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-white/5"><tr className="text-slate-400 text-[10px] uppercase tracking-widest font-black"><th className="py-3 px-4">User</th><th className="py-3 px-4">Role</th><th className="py-3 px-4">Action</th><th className="py-3 px-4 text-right">Timestamp</th></tr></thead>
                <tbody className="divide-y divide-white/5">
                  {logs.map(l => (
                    <tr key={l.id} className="hover:bg-white/5 transition-colors">
                      <td className="py-3 px-4 font-bold text-white">{l.username}</td>
                      <td className="py-3 px-4 text-slate-500 text-xs">{l.role}</td>
                      <td className="py-3 px-4"><span className={`px-2 py-0.5 rounded text-[10px] font-black ${l.event_type === 'LOGIN' ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-red-500/20 text-red-400 border border-red-500/30'}`}>{l.event_type}</span></td>
                      <td className="py-3 px-4 text-right text-xs text-slate-400 font-mono">{new Date(l.timestamp).toLocaleString()}</td>
                    </tr>
                  ))}
                  {logs.length === 0 && <tr><td colSpan="4" className="py-12 text-center text-slate-600 italic">No activity logs found in database</td></tr>}
                </tbody>
              </table>
            </Glass>
          </div>
        )}

      </div>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [userPhase, setUserPhase] = useState('profile')
  const [medProfile, setMedProfile] = useState(null)
  const [selHosp, setSelHosp] = useState(null)

  useEffect(() => {
    const s = document.createElement('style')
    s.textContent = STYLE_TAG; s.id = 'swiftaid-styles'
    document.head.appendChild(s)
    return () => document.getElementById('swiftaid-styles')?.remove()
  }, [])

  // Load profile from database when patient logs in
  const handleLogin = async (u) => {
    setUser(u)
    if (u.role === 'PATIENT') {
      try {
        const res = await fetch(`${API}/profiles/${u.id}`)
        if (res.ok) {
          const dbProfile = await res.json()
          const mapped = { name: dbProfile.name, age: String(dbProfile.age), blood: dbProfile.blood_group, conditions: dbProfile.conditions || [], allergies: dbProfile.allergies, previousRecords: dbProfile.previous_records, ec1name: dbProfile.ec1name, ec1phone: dbProfile.ec1phone, ec2name: dbProfile.ec2name, ec2phone: dbProfile.ec2phone }
          setMedProfile(mapped)
          setUserPhase('dashboard')
        } else {
          setUserPhase('profile')
        }
      } catch { setUserPhase('profile') }
    }
  }

  const handleLogout = async () => { 
    if (user) {
      await fetch(`${API}/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id })
      }).catch(() => {})
    }
    setUser(null); setUserPhase('profile'); setMedProfile(null) 
  }
  const handleProfileDone = (p) => { setMedProfile(p); setUserPhase('dashboard') }
  const handleEditProfile = () => { setUserPhase('profile') }

  return (
    <div className="min-h-screen bg-[#071324] selection:bg-red-500/30">
      {user && user.role !== 'ADMIN' && <NavBar role={user.role.toLowerCase()} onLogout={handleLogout} />}
      <div className="transition-all duration-700 ease-in-out">
        {!user && <LoginScreen onLogin={handleLogin} />}
        {user?.role === 'ADMIN' && <AdminDashboard onLogout={handleLogout} />}
        {user?.role === 'PATIENT' && userPhase === 'profile' && <UserProfileScreen onContinue={handleProfileDone} initialData={medProfile} userId={user.id} />}
        {user?.role === 'PATIENT' && userPhase === 'dashboard' && <UserDashboard profile={medProfile} onEditProfile={handleEditProfile} selHosp={selHosp} setSelHosp={setSelHosp} />}
        {user?.role === 'DRIVER' && <DriverDashboard patient={medProfile} destination={selHosp} />}
        {user?.role === 'DISPATCHER' && <DispatcherDashboard />}
        {user?.role === 'HOSPITAL' && <HospitalDashboard />}
      </div>
    </div>
  )
}

```

