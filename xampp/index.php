<?php
/**
 * หน้าดูข้อมูลย้อนหลังใน XAMPP (iotdb.temperature_logs) พร้อมซิงก์อัตโนมัติทุก 10 วินาที
 * ตำแหน่งไฟล์บน Windows: C:\xampp\htdocs\esp32\index.php
 * เปิดดูที่: http://localhost/esp32/
 */

require_once __DIR__ . '/sync.php';

$DB_HOST = '127.0.0.1';
$DB_USER = 'root';
$DB_PASS = '';
$DB_NAME = 'iotdb';

$syncResult = syncFromVercelToXampp(
    'https://esp32-discord-temp.vercel.app/api/sensor?limit=100',
    $DB_HOST,
    $DB_USER,
    $DB_PASS,
    $DB_NAME,
    'ESP32'
);

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

$rows = [];
$error = null;

try {
    $conn = new mysqli($DB_HOST, $DB_USER, $DB_PASS, $DB_NAME);
    $conn->set_charset('utf8mb4');
    $result = $conn->query(
        'SELECT id, device, temperature, humidity, created_at FROM temperature_logs ORDER BY id DESC LIMIT 50'
    );
    while ($row = $result->fetch_assoc()) {
        $rows[] = $row;
    }
    $conn->close();
} catch (Throwable $e) {
    $error = $e->getMessage();
}
?>
<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="refresh" content="10">
  <title>ESP32 Local Logs (iotdb.temperature_logs)</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f4f5f2; color: #141c24; margin: 0; padding: 24px; }
    .wrap { max-width: 900px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 24px; box-shadow: 0 6px 20px rgba(0,0,0,.06); }
    h1 { margin: 0 0 6px; font-size: 1.4rem; }
    p { margin: 0 0 14px; color: #526071; font-size: .9rem; }
    .status { display: inline-block; padding: 6px 12px; border-radius: 8px; font-size: .84rem; margin-bottom: 16px; }
    .ok { background: #ecfdf5; color: #15803d; }
    .err { background: #fef2f2; color: #991b1b; }
    table { width: 100%; border-collapse: collapse; font-size: .92rem; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e5e7eb; }
    th { color: #64748b; font-size: .8rem; }
    .hot { color: #b91c1c; font-weight: 700; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>ESP32 Local Logs (iotdb.temperature_logs)</h1>
    <p>แสดง 50 รายการล่าสุดจากฐานข้อมูล <code>iotdb.temperature_logs</code> (ซิงก์จาก Vercel และรีเฟรชอัตโนมัติทุก 10 วินาที)</p>

    <?php if (!empty($syncResult['ok'])): ?>
      <div class="status ok">
        ซิงก์จาก Vercel สำเร็จเมื่อ <?= htmlspecialchars($syncResult['synced_at'], ENT_QUOTES, 'UTF-8') ?>
        (ดึงมา <?= (int)$syncResult['fetched'] ?> รายการ · เพิ่มใหม่ลง MySQL <?= (int)$syncResult['inserted'] ?> รายการ)
      </div>
    <?php else: ?>
      <div class="status err">
        แจ้งเตือนการซิงก์: <?= htmlspecialchars($syncResult['error'] ?? 'unknown', ENT_QUOTES, 'UTF-8') ?>
      </div>
    <?php endif; ?>

    <?php if ($error): ?>
      <div class="status err">ไม่สามารถเชื่อมต่อ MySQL ได้: <?= htmlspecialchars($error, ENT_QUOTES, 'UTF-8') ?></div>
    <?php elseif (count($rows) === 0): ?>
      <p>ยังไม่มีข้อมูลในตาราง <code>temperature_logs</code></p>
    <?php else: ?>
      <table>
        <thead>
          <tr>
            <th>id</th>
            <th>device</th>
            <th>temperature</th>
            <th>humidity</th>
            <th>created_at</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($rows as $r): ?>
            <tr>
              <td><?= (int)$r['id'] ?></td>
              <td><?= htmlspecialchars($r['device'] ?? '', ENT_QUOTES, 'UTF-8') ?></td>
              <td class="<?= ((float)$r['temperature'] >= 35.0) ? 'hot' : '' ?>"><?= number_format((float)$r['temperature'], 1) ?> °C</td>
              <td><?= number_format((float)$r['humidity'], 1) ?> %</td>
              <td><?= htmlspecialchars($r['created_at'], ENT_QUOTES, 'UTF-8') ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    <?php endif; ?>
  </div>
</body>
</html>
