<?php
/**
 * XAMPP API Endpoint สำหรับรับค่าอุณหภูมิและความชื้นจาก ESP32 แล้วบันทึกลง iotdb.temperature_logs
 * ตำแหน่งไฟล์บน Windows: C:\xampp\htdocs\esp32\save.php
 */

header('Content-Type: application/json; charset=utf-8');

$DB_HOST = '127.0.0.1';
$DB_USER = 'root';
$DB_PASS = '';
$DB_NAME = 'iotdb';

// ต้องตรงกับ API_KEY ในโค้ด ESP32
$EXPECTED_API_KEY = 'YOUR_ESP32_API_KEY';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    echo json_encode([
        'ok' => true,
        'message' => 'XAMPP endpoint (iotdb.temperature_logs) is ready.',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method Not Allowed (use POST)']);
    exit;
}

$providedKey = $_SERVER['HTTP_X_API_KEY'] ?? '';
if ($EXPECTED_API_KEY !== '' && !hash_equals($EXPECTED_API_KEY, trim($providedKey))) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Unauthorized: invalid x-api-key']);
    exit;
}

$rawBody = file_get_contents('php://input');
$data = json_decode($rawBody, true);
if (!is_array($data)) {
    $data = $_POST;
}

$tempRaw = $data['temperature'] ?? $data['temp'] ?? null;
$humRaw = $data['humidity'] ?? $data['hum'] ?? null;

if (!is_numeric($tempRaw) || !is_numeric($humRaw)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Invalid payload: numeric temp/temperature and hum/humidity required']);
    exit;
}

$temperature = round((float)$tempRaw, 1);
$humidity = round((float)$humRaw, 1);
$deviceRaw = $data['device'] ?? $data['device_id'] ?? 'ESP32';
$device = is_string($deviceRaw)
    ? substr(preg_replace('/[^a-zA-Z0-9._-]/', '', trim($deviceRaw)), 0, 50)
    : 'ESP32';
if ($device === '') {
    $device = 'ESP32';
}

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

try {
    $conn = new mysqli($DB_HOST, $DB_USER, $DB_PASS, $DB_NAME);
    $conn->set_charset('utf8mb4');

    $stmt = $conn->prepare('INSERT INTO temperature_logs (device, temperature, humidity) VALUES (?, ?, ?)');
    $stmt->bind_param('sdd', $device, $temperature, $humidity);
    $stmt->execute();

    $insertedId = $conn->insert_id;
    $stmt->close();
    $conn->close();

    http_response_code(201);
    echo json_encode([
        'ok' => true,
        'saved_to' => 'iotdb.temperature_logs',
        'id' => $insertedId,
        'device' => $device,
        'temperature' => $temperature,
        'humidity' => $humidity,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Database error',
        'detail' => $e->getMessage(),
    ], JSON_UNESCAPED_UNICODE);
}
