<?php
declare(strict_types=1);
ini_set('display_errors','0');
umask(0077);
const SITE = 'https://abrarakhunji.com';
const SENDER = 'Inference Weather by Abrar Akhunji <abrar@abrarakhunji.com>';
const CLI_MODE = PHP_SAPI === 'cli';

function finishSignup(string $status): never {
    header('Location: /blog/?subscription='.$status.'#newsletter', true, 303);
    exit;
}

function resend(string $path, ?array $body = null, bool $allowMissing = false): array {
    global $config;
    $curl = curl_init('https://api.resend.com/'.$path);
    curl_setopt_array($curl, [
        CURLOPT_HTTPHEADER => ['Authorization: Bearer '.$config['key'], 'Content-Type: application/json'],
        CURLOPT_USERAGENT => 'InferenceWeather/1.0',
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20,
    ]);
    if ($body !== null) curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode((object)$body, JSON_THROW_ON_ERROR));
    $result = curl_exec($curl);
    $code = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    if ($allowMissing && $code === 404) return [];
    if ($code < 200 || $code >= 300) throw new RuntimeException('Resend HTTP '.$code);
    return json_decode($result, true, 512, JSON_THROW_ON_ERROR);
}

function queryDb(string $sql, array $args = []): PDOStatement {
    global $db;
    $stmt = $db->prepare($sql);
    $stmt->execute($args);
    return $stmt;
}

function signup(): void {
    global $config;
    $token = $_POST['token'] ?? $_GET['token'] ?? '';
    if ($token !== '') {
        if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D',$token)) finishSignup('expired');
        $hash = hash('sha256',$token);
        $email = queryDb('SELECT email FROM pending WHERE hash=? AND expires>?',[$hash,time()])->fetchColumn();
        if (!$email) finishSignup('expired');
        // Link previews must never grant consent.
        if ($_SERVER['REQUEST_METHOD'] === 'GET') {
            header('Content-Type: text/html; charset=utf-8');
            echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Inference Weather</title></head>
            <body><main style="margin:12vh auto;max-width:32rem;color:#102c49;font:20px Georgia">
            <h1>Inference Weather</h1><p>Receive new articles at 9 AM IST. Unsubscribe anytime.</p>
            <form method="post" action="/api/newsletter.php"><input type="hidden" name="token" value="'.$token.'">
            <button style="padding:1em;font:inherit">Confirm subscription</button></form></main></body></html>';
            return;
        }
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') finishSignup('error');
        $contact = resend('contacts/'.rawurlencode($email),null,true);
        if (!$contact) $contact = resend('contacts',['email'=>$email]);
        $id = rawurlencode($contact['id']);
        if (!empty($contact['unsubscribed'])) {
            // A global opt-out must not be reversed for other publications.
            finishSignup('optout');
        }
        resend('contacts/'.$id.'/segments/'.$config['segment'],[]);
        queryDb('DELETE FROM pending WHERE email=?',[$email]);
        finishSignup('confirmed');
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); return; }
    if (!empty($_POST['email_address_check'])) finishSignup('pending');
    $email = strtolower(trim($_POST['EMAIL'] ?? ''));
    if (strlen($email)>254 || !filter_var($email,FILTER_VALIDATE_EMAIL)) finishSignup('error');
    $hour = intdiv(time(),3600);
    foreach ([$_SERVER['REMOTE_ADDR']=>12,$email=>3,'total'=>100] as $value=>$limit) {
        $key = hash_hmac('sha256',(string)$value,$config['key']);
        queryDb('INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(k,h) DO UPDATE SET n=n+1',[$key,$hour]);
        if (queryDb('SELECT n FROM attempts WHERE k=? AND h=?',[$key,$hour])->fetchColumn()>$limit) finishSignup('error');
    }
    $token = bin2hex(random_bytes(32));
    queryDb('INSERT INTO pending VALUES(?,?,?)',[hash('sha256',$token),$email,time()+86400]);
    $url = SITE.'/api/newsletter.php?token='.$token;
    resend('emails',['from'=>SENDER,'to'=>[$email],
        'template'=>['id'=>'ef0d79d1-9771-4f22-aac6-3c31f673fe8d','variables'=>['CONFIRM_URL'=>$url]]]);
    finishSignup('pending');
}

if (!CLI_MODE) {
    header('Cache-Control: private, no-store');
    header('Referrer-Policy: no-referrer');
    header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
}
try {
    $private = dirname(__DIR__,2).'/inference-weather';
    $config = require $private.'/config.php';
    $config['segment'] ??= '0540aa29-4146-4ed1-8d5c-b18f9a82f347';
    if (empty($config['key']) || empty($config['segment'])) throw new RuntimeException('Missing configuration');
    $db = new PDO('sqlite:'.$private.'/state.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('CREATE TABLE IF NOT EXISTS pending(hash TEXT PRIMARY KEY,email TEXT,expires INTEGER);
        CREATE TABLE IF NOT EXISTS attempts(k TEXT,h INTEGER,n INTEGER,PRIMARY KEY(k,h));
        CREATE TABLE IF NOT EXISTS editions(day TEXT PRIMARY KEY,draft TEXT,items TEXT,done INTEGER);
        CREATE TABLE IF NOT EXISTS seen(guid TEXT PRIMARY KEY)');
    queryDb('DELETE FROM pending WHERE expires<=?',[time()]);
    queryDb('DELETE FROM attempts WHERE h<?',[intdiv(time(),3600)]);
    if (!CLI_MODE) { signup(); exit; }
    $lock = fopen($private.'/delivery.lock','c');
    if (!$lock || !flock($lock,LOCK_EX|LOCK_NB)) throw new RuntimeException('Delivery already running');
    require __DIR__.'/edition.php';
} catch (Throwable $error) {
    error_log('Newsletter failure at line '.$error->getLine().' '.($error instanceof RuntimeException ? $error->getMessage() : get_class($error)));
    if (CLI_MODE) exit(1);
    finishSignup('error');
}
