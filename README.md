# ESP32 Temp Monitor (Vercel + Supabase + Discord Webhook)

ระบบวัดอุณหภูมิและความชื้นจาก **ESP32 (DHT22)** ทำงาน 24 ชั่วโมงบนคลาวด์ฟรีด้วย **Vercel (Next.js)** + **Supabase (PostgreSQL)** + **Discord Webhook** พร้อมหน้า **Web Dashboard** แบบเรียลไทม์และระบบป้องกันสแปม (**Cooldown + Hysteresis**)

## โครงสร้างโปรเจกต์

- `app/api/sensor/route.js` — API รับค่า `POST /api/sensor` จาก ESP32 (ตรวจ `x-api-key`, บันทึกลง Supabase, ประเมิน Cooldown + Hysteresis และยิง Discord Webhook) และ `GET /api/sensor` สำหรับหน้า Dashboard
- `app/api/discord/route.js` & `app/api/discord/register/route.js` — Discord Slash Commands (`/temp`, `/status`) สำหรับให้ `ESP32 Temp Bot` ตอบคำสั่งได้ 24 ชม. บน Vercel
- `app/page.js` & `components/` — หน้า Web Dashboard (การ์ดค่าล่าสุด, เกจวัด, กราฟแนวโน้มย้อนหลัง, ตารางประวัติ, รีเฟรชอัตโนมัติทุก 5 วินาที)
- `lib/alerting.js` — ลอจิก Hysteresis (`≥ 35.0 °C` เตือนสีแดง / `≤ 33.0 °C` ปกติสีเขียว) + Cooldown
- `supabase/schema.sql` — คำสั่ง SQL สร้างตาราง `sensor_logs` และ `alert_state`
- `esp32/sketch.ino` — โค้ด ESP32 เวอร์ชัน HTTPS POST สำหรับ Wokwi และต่อยอดสู่บอร์ดจริง
- `esp32/diagram.json` & `esp32/libraries.txt` — วงจร DHT22 (`VCC → 3V3`, `GND → GND`, `SDA → D15`) สำหรับ Wokwi

---

## ขั้นตอนการติดตั้งและ Deploy

### ระยะที่ 1: เตรียม Discord Webhook และ Supabase

1. **สร้าง Discord Webhook ในห้อง `#bot-esp32`**
   - คลิกขวาที่ห้อง `#bot-esp32` → **แก้ไขช่อง (Edit Channel)** → **การเชื่อมต่อ (Integrations)** → **เว็บฮุค (Webhooks)** → **สร้างเว็บฮุคใหม่** → คัดลอก URL เก็บไว้เป็น `DISCORD_WEBHOOK_URL`

2. **ตั้งค่าฐานข้อมูลบน Supabase (ฟรี)**
   - สมัคร/เข้าสู่ระบบที่ [supabase.com](https://supabase.com) ด้วยบัญชี GitHub → สร้างโปรเจกต์ใหม่
   - ไปที่ **SQL Editor → New query** → คัดลอกโค้ดทั้งหมดจากไฟล์ `supabase/schema.sql` มาวางแล้วกด **Run**
   - ไปที่ **Project Settings → API** แล้วคัดลอก:
     - **Project URL** → ใช้เป็น `SUPABASE_URL`
     - **service_role secret key** → ใช้เป็น `SUPABASE_KEY` *(ใช้เฉพาะฝั่ง Server บน Vercel เท่านั้น)*

### ระยะที่ 2: Deploy ขึ้น Vercel

1. เข้า [vercel.com](https://vercel.com) → **Add New Project** → เลือก Repository `Sahakod02/esp32-discord-temp`
2. ในหน้า **Environment Variables** ให้เพิ่มตัวแปรต่อไปนี้:

| ตัวแปร | คำอธิบาย | ค่าตัวอย่าง |
| --- | --- | --- |
| `SUPABASE_URL` | Project URL จาก Supabase | `https://xxxx.supabase.co` |
| `SUPABASE_KEY` | `service_role` key จาก Supabase | `eyJhbGciOi...` |
| `DISCORD_WEBHOOK_URL` | Webhook URL ของห้อง `#bot-esp32` | `https://discord.com/api/webhooks/...` |
| `ESP32_API_KEY` | รหัสลับที่ตั้งเอง (ต้องตรงกับใน `sketch.ino`) | `esp32-secret-2026-xyz` |
| `TEMP_THRESHOLD` *(เสริม)* | เกณฑ์แจ้งเตือนร้อนเกินกำหนด (°C) | `35.0` |
| `HYSTERESIS` *(เสริม)* | ช่วงกันแกว่ง (°C) → กลับปกติที่ `33.0` | `2.0` |
| `ALERT_COOLDOWN` *(เสริม)* | ช่วงหน่วงแจ้งเตือนซ้ำ (วินาที) | `30` *(ทดสอบ)* / `900` *(ใช้งานจริง)* |

3. กด **Deploy** แล้วคัดลอกโดเมนที่ได้ (เช่น `https://esp32-discord-temp.vercel.app`)

### ระยะที่ 3: ทดสอบบน Wokwi

1. เปิดโปรเจกต์ ESP32 บน [wokwi.com](https://wokwi.com)
2. วางโค้ดจาก `esp32/sketch.ino` ลงในแท็บ `sketch.ino` (และตรวจสอบให้แน่ใจว่ามีไลบรารี `DHT sensor library for ESPx` ใน `libraries.txt`)
3. แก้ไข 2 บรรทัดบนสุดใน `sketch.ino`:
   - `API_URL`: เปลี่ยนเป็น `https://<ชื่อเว็บของคุณ>.vercel.app/api/sensor`
   - `API_KEY`: ใส่ค่าให้ตรงกับ `ESP32_API_KEY` บน Vercel
4. กดเริ่มจำลอง (Start Simulation) แล้วลองคลิกที่เซนเซอร์ DHT22 เลื่อนอุณหภูมิขึ้นเกิน `35.0 °C` และลดลงต่ำกว่า `33.0 °C` เพื่อตรวจสอบทั้งการ์ดแจ้งเตือนใน `#bot-esp32` และหน้า Web Dashboard

---

## การทดสอบรันในเครื่อง (Local)

```bash
cp .env.example .env.local
# แก้ไขค่าใน .env.local
npm install
npm run dev
```

ทดสอบยิง API ด้วย `curl`:

```bash
curl -X POST http://localhost:3000/api/sensor \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_ESP32_API_KEY" \
  -d '{"device_id":"esp32-main","temp":36.2,"hum":48.5}'
```

รัน Unit Tests ลอจิกแจ้งเตือน:

```bash
node --test tests/alerting.test.mjs
```
