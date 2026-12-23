-- CivicSense – Smart Public Issue Reporting System
-- MySQL 8.0+ Database Schema

CREATE DATABASE IF NOT EXISTS civicsense
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE civicsense;

-- 1. Departments Table
CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  code VARCHAR(30) NOT NULL UNIQUE,
  description TEXT,
  contact_phone VARCHAR(20),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Citizens / Users Table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  mobile_number VARCHAR(20) NOT NULL UNIQUE,
  email VARCHAR(150) NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  address TEXT,
  ward_number VARCHAR(30),
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  reset_token VARCHAR(100) NULL,
  reset_token_expires DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Panchayat Administrators Table
CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(20),
  designation VARCHAR(100) DEFAULT 'Panchayat Administrator',
  password_hash VARCHAR(255) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 4. Field Workers Table
CREATE TABLE IF NOT EXISTS workers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_code VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(150) NULL,
  department_id INT NULL,
  specialization VARCHAR(120),
  password_hash VARCHAR(255) NOT NULL,
  availability_status ENUM('Available', 'Busy', 'On Leave') NOT NULL DEFAULT 'Available',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_workers_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 5. Complaints Table
CREATE TABLE IF NOT EXISTS complaints (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_code VARCHAR(40) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  department_id INT NULL,
  title VARCHAR(200) NOT NULL,
  category ENUM(
    'Damaged Roads / Potholes',
    'Garbage Overflow',
    'Broken Street Lights',
    'Water Leakage',
    'Drainage Problems',
    'Public Property Damage'
  ) NOT NULL,
  description TEXT NOT NULL,
  location_text VARCHAR(255) NOT NULL,
  ward_number VARCHAR(30) NULL,
  latitude DECIMAL(10, 7) NULL,
  longitude DECIMAL(10, 7) NULL,
  priority ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
  status ENUM(
    'Submitted',
    'Under Verification',
    'Verified',
    'Worker Assigned',
    'In Progress',
    'Resolved',
    'Closed'
  ) NOT NULL DEFAULT 'Submitted',
  verified_by INT NULL,
  verified_at DATETIME NULL,
  resolved_at DATETIME NULL,
  closed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_complaints_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_complaints_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_complaints_verified_admin
    FOREIGN KEY (verified_by) REFERENCES admins(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_complaints_status (status),
  INDEX idx_complaints_category (category),
  INDEX idx_complaints_user (user_id),
  INDEX idx_complaints_code (complaint_code)
) ENGINE=InnoDB;

-- 6. Complaint Images Table (Before & After Photos)
CREATE TABLE IF NOT EXISTS complaint_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  image_type ENUM('before', 'after') NOT NULL DEFAULT 'before',
  uploaded_by_role ENUM('citizen', 'worker', 'admin') NOT NULL DEFAULT 'citizen',
  uploaded_by_id INT NOT NULL,
  caption VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_images_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 7. Worker Assignments Table
CREATE TABLE IF NOT EXISTS assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  worker_id INT NOT NULL,
  assigned_by INT NOT NULL,
  instructions TEXT NULL,
  due_date DATE NULL,
  assignment_status ENUM('Assigned', 'In Progress', 'Completed', 'Reassigned') NOT NULL DEFAULT 'Assigned',
  assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  CONSTRAINT fk_assignments_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_assignments_worker
    FOREIGN KEY (worker_id) REFERENCES workers(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_assignments_admin
    FOREIGN KEY (assigned_by) REFERENCES admins(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_assignments_worker (worker_id),
  INDEX idx_assignments_complaint (complaint_id)
) ENGINE=InnoDB;

-- 8. Complaint Status History Table
CREATE TABLE IF NOT EXISTS complaint_status_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  status ENUM(
    'Submitted',
    'Under Verification',
    'Verified',
    'Worker Assigned',
    'In Progress',
    'Resolved',
    'Closed'
  ) NOT NULL,
  remarks TEXT NULL,
  changed_by_role ENUM('citizen', 'admin', 'worker', 'system') NOT NULL,
  changed_by_id INT NULL,
  changed_by_name VARCHAR(120) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_history_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_history_complaint (complaint_id)
) ENGINE=InnoDB;

-- 9. Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  recipient_role ENUM('citizen', 'admin', 'worker') NOT NULL,
  recipient_id INT NOT NULL,
  complaint_id INT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  INDEX idx_notifications_recipient (recipient_role, recipient_id, is_read)
) ENGINE=InnoDB;

-- 10. Citizen Feedback Table
CREATE TABLE IF NOT EXISTS feedback (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL UNIQUE,
  user_id INT NOT NULL,
  rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comments TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_feedback_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_feedback_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Default Seed Departments
INSERT IGNORE INTO departments (name, code, description, contact_phone) VALUES
  ('Roads & Infrastructure', 'DEPT-ROADS', 'Road repairs, pothole filling, and public pathways', '044-2550101'),
  ('Sanitation & Waste Management', 'DEPT-SAN', 'Garbage collection, bin clearance, and public cleanliness', '044-2550102'),
  ('Street Lighting & Electrical', 'DEPT-ELEC', 'Street light maintenance, pole wiring, and LED replacements', '044-2550103'),
  ('Water Supply & Pipeline', 'DEPT-WATER', 'Potable water pipeline leaks, valve repairs, and supply issues', '044-2550104'),
  ('Drainage & Stormwater', 'DEPT-DRAIN', 'Drainage blockages, canal cleaning, and waterlogging mitigation', '044-2550105'),
  ('Public Works & Civic Assets', 'DEPT-CIVIC', 'Parks, bus shelters, signboards, and public property upkeep', '044-2550106');
