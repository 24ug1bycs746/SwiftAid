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
