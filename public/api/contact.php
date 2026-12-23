<?php
declare(strict_types=1);
ini_set('display_errors', '0');
umask(0077);

const RECIPIENT = 'abrar@abrarakhunji.com';
const SENDER = 'Letters from abrarakhunji.com <abrar@abrarakhunji.com>';
const TOPICS = [
    'full-time-role' => 'Full-time role enquiry',
    'project-sprint' => 'Project sprint enquiry',
    'technical-advisory' => 'Technical advisory enquiry',
    'hello' => 'Hello',
];
// Letters per hour: one connection, one address, everyone together.
const LIMITS = ['ip' => 6, 'email' => 4, 'total' => 60];
const SIGNATURE_BYTES = 60000;

/** Answers the page's script with JSON, and a plain form with a redirect to the matching note. */
function answer(int $status, string $result, array $fields = []): never {
    if (str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json')) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $status === 200, 'result' => $result, 'fields' => $fields]);
    } else {
        header('Location: /contact/#letter-'.($status === 200 ? 'sent' : 'returned'), true, 303);
    }
    exit;
}

function field(string $name, int $limit, bool $lines = false): string {
    $value = $_POST[$name] ?? '';
    if (!is_string($value) || !mb_check_encoding($value, 'UTF-8')) return '';
    $value = str_replace(["\r\n", "\r"], "\n", $value);
    // Control characters have no place in a letter, and line breaks have none in a name.
    $value = preg_replace($lines ? '/[^\P{C}\n\t]/u' : '/\p{C}+/u', $lines ? '' : ' ', $value) ?? '';
    $value = trim($value);
    return mb_strlen($value) > $limit ? '' : $value;
}

function signature(): ?string {
    $value = $_POST['signature'] ?? '';
    if (!is_string($value) || $value === '') return null;
    $prefix = 'data:image/png;base64,';
    if (!str_starts_with($value, $prefix) || strlen($value) > SIGNATURE_BYTES * 1.4) return null;
    $image = base64_decode(substr($value, strlen($prefix)), true);
    if ($image === false || strlen($image) > SIGNATURE_BYTES) return null;
    $size = getimagesizefromstring($image);
    if (!$size || $size[2] !== IMAGETYPE_PNG || $size[0] > 1200 || $size[1] > 500) return null;
    return base64_encode($image);
}

function overLimit(PDO $db, string $secret, string $email): bool {
    $hour = intdiv(time(), 3600);
    $db->prepare('DELETE FROM letters WHERE h<?')->execute([$hour]);
    $count = $db->prepare('INSERT INTO letters VALUES(?,?,1) ON CONFLICT(k,h) DO UPDATE SET n=n+1');
    $read = $db->prepare('SELECT n FROM letters WHERE k=? AND h=?');
    $over = false;
    foreach (['ip' => $_SERVER['REMOTE_ADDR'] ?? '', 'email' => strtolower($email), 'total' => ''] as $kind => $value) {
        $key = hash_hmac('sha256', $kind.':'.$value, $secret);
        $count->execute([$key, $hour]);
        $read->execute([$key, $hour]);
        if ($read->fetchColumn() > LIMITS[$kind]) $over = true;
    }
    return $over;
}

function deliver(array $config, array $message, string $id): void {
    $curl = curl_init(($config['api'] ?? 'https://api.resend.com').'/emails');
    curl_setopt_array($curl, [
        CURLOPT_HTTPHEADER => ['Authorization: Bearer '.$config['key'], 'Content-Type: application/json', 'Idempotency-Key: letter-'.$id],
        CURLOPT_USERAGENT => 'PortfolioLetters/1.0',
        CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => 15,
        CURLOPT_POSTFIELDS => json_encode($message, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
    ]);
    curl_exec($curl);
    $code = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    if ($code < 200 || $code >= 300) throw new RuntimeException('Resend HTTP '.$code);
}

header('Cache-Control: private, no-store');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    exit;
}
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && strcasecmp((string)preg_replace('#^https?://#i', '', $origin), $_SERVER['HTTP_HOST'] ?? '') !== 0) answer(403, 'refused');
// People never see this field, so only a script fills it in. It is told the letter was sent.
if (!empty($_POST['website'])) answer(200, 'sent');

$name = field('name', 100);
$email = field('email', 254);
$message = field('message', 5000, true);
$topic = TOPICS[field('topic', 40)] ?? 'New letter';
$missing = array_keys(array_filter([
    'name' => $name === '',
    'email' => !filter_var($email, FILTER_VALIDATE_EMAIL),
    'message' => mb_strlen($message) < 10,
]));
if ($missing) answer(422, 'incomplete', $missing);

try {
    $private = dirname(__DIR__, 2).'/inference-weather';
    $config = require $private.'/config.php';
    if (empty($config['key'])) throw new RuntimeException('Missing configuration');
    $db = new PDO('sqlite:'.$private.'/letters.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 4]);
    $db->exec('CREATE TABLE IF NOT EXISTS letters(k TEXT,h INTEGER,n INTEGER,PRIMARY KEY(k,h))');
    if (overLimit($db, $config['key'], $email)) answer(429, 'busy');

    $signature = signature();
    // A second click on the same letter must not send it twice.
    $id = hash_hmac('sha256', implode("\n", [$email, $topic, $message, $name, $signature ?? '', gmdate('Y-m-d')]), $config['key']);
    deliver($config, array_filter([
        'from' => SENDER,
        'to' => [RECIPIENT],
        'reply_to' => $email,
        'subject' => $topic.' from '.$name,
        'text' => "$message\n\n$name\n$email\n".($signature ? "\nTheir signature is attached.\n" : ''),
        'attachments' => $signature ? [['filename' => 'signature.png', 'content' => $signature]] : null,
    ]), $id);
} catch (Throwable $error) {
    error_log('Letter failure at line '.$error->getLine().' '.($error instanceof RuntimeException ? $error->getMessage() : get_class($error)));
    answer(502, 'failed');
}
answer(200, 'sent');
