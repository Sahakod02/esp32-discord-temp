-- ============================================================================
-- XAMPP (phpMyAdmin) Schema ตามรูปแบบห้องปฏิบัติการ (iotdb.temperature_logs)
-- คอลัมน์: id | device | temperature | humidity | created_at
-- วิธีรัน: เปิด http://localhost/phpmyadmin > แท็บ SQL > วางโค้ดนี้แล้วกด Go
-- ============================================================================

CREATE DATABASE IF NOT EXISTS iotdb
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE iotdb;

CREATE TABLE IF NOT EXISTS temperature_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device VARCHAR(50) NULL DEFAULT 'ESP32',
  temperature FLOAT NULL,
  humidity FLOAT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_device_created (device, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
