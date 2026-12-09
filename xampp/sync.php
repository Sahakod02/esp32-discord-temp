<?php
/**
 * ดึงข้อมูลจาก Vercel API (https://esp32-discord-temp.vercel.app/api/sensor)
 * แล้วบันทึกลงฐานข้อมูล XAMPP: iotdb.temperature_logs (id, device, temperature, humidity, created_at)
 *
 * วางไฟล์นี้ที่: C:\xampp\htdocs\esp32\sync.php
 */

function syncFromVercelToXampp(
    string $apiUrl = 'https://esp32-discord-temp.vercel.app/api/sensor?limit=100',
    string $dbHost = '127.0.0.1',
    string $dbUser = 'root',
    string $dbPass = '',
    string $dbName = 'iotdb',
    string $deviceLabel = 'ESP32'
): array {
    $rawJson = false;
    $fetchError = null;

    if (function_exists('curl_init')) {
        $ch = curl_init($apiUrl);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => 0,
            CURLOPT_USERAGENT => 'XAMPP-ESP32-Sync/1.0',
        ]);
        $rawJson = curl_exec($ch);
        if ($rawJson === false) {
            $fetchError = curl_error($ch);
        }
        curl_close($ch);
    } else {
        $ctx = stream_context_create([
            'http' => ['timeout' => 10],
            'ssl' => ['verify_peer' => false, 'verify_peer_name' => false],
        ]);
        $rawJson = @file_get_contents($apiUrl, false, $ctx);
        if ($rawJson === false) {
            $fetchError = 'ไม่สามารถเรียก URL ได้ (เปิด extension=curl ใน php.ini)';
        }
    }

    if ($rawJson === false) {
        return ['ok' => false, 'error' => 'ดึงข้อมูลจาก Vercel ไม่สำเร็จ: ' . ($fetchError ?: 'unknown')];
    }

    $payload = json_decode($rawJson, true);
    if (!is_array($payload) || !isset($payload['history']) || !is_array($payload['history'])) {
        return ['ok' => false, 'error' => 'รูปแบบข้อมูลจาก Vercel ไม่ถูกต้อง'];
    }

    mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

    try {
        $conn = new mysqli($dbHost, $dbUser, $dbPass, $dbName);
        $conn->set_charset('utf8mb4');

        // ดึงเวลาล่าสุดที่มีอยู่ในตารางก่อน เพื่อเพิ่มเฉพาะแถวที่ใหม่กว่า (ป้องกัน id กระโดดทีละ 100)
        $latestRow = $conn->query('SELECT MAX(created_at) AS max_time FROM temperature_logs')->fetch_assoc();
        $lastSavedTime = $latestRow['max_time'] ?? null;

        $stmt = $conn->prepare(
            'INSERT IGNORE INTO temperature_logs (device, temperature, humidity, created_at) VALUES (?, ?, ?, ?)'
        );

        $tzBangkok = new DateTimeZone('Asia/Bangkok');
        $inserted = 0;

        foreach ($payload['history'] as $row) {
            if (!isset($row['temp'], $row['hum'], $row['created_at'])) {
                continue;
            }

            $dt = new DateTime($row['created_at']);
            $dt->setTimezone($tzBangkok);
            $createdAt = $dt->format('Y-m-d H:i:s');

            // ข้ามแถวเก่าที่มีใน MySQL แล้ว เพื่อไม่ให้ AUTO_INCREMENT id กระโดด
            if ($lastSavedTime !== null && $createdAt <= $lastSavedTime) {
                continue;
            }

            $temp = round((float)$row['temp'], 1);
            $hum = round((float)$row['hum'], 1);

            $stmt->bind_param('sdds', $deviceLabel, $temp, $hum, $createdAt);
            $stmt->execute();
            if ($stmt->affected_rows > 0) {
                $inserted++;
                $lastSavedTime = $createdAt;
            }
        }

        $stmt->close();
        $conn->close();

        return [
            'ok' => true,
            'database' => $dbName,
            'table' => 'temperature_logs',
            'fetched' => count($payload['history']),
            'inserted' => $inserted,
            'synced_at' => (new DateTime('now', $tzBangkok))->format('Y-m-d H:i:s'),
        ];
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => 'Database error: ' . $e->getMessage()];
    }
}

if (realpath(__FILE__) === realpath($_SERVER['SCRIPT_FILENAME'] ?? '')) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(syncFromVercelToXampp(), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
}
