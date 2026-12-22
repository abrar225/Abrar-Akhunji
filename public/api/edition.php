<?php
if (PHP_SAPI !== 'cli' || !isset($db)) { http_response_code(404); exit; }
date_default_timezone_set('Asia/Kolkata');
$day = date('Y-m-d');
$mode = $argv[1] ?? '';
$feed = simplexml_load_file(dirname(__DIR__).'/newsletter.xml',SimpleXMLElement::class,LIBXML_NONET|LIBXML_NOCDATA);
if (!$feed || !isset($feed->channel)) throw new RuntimeException('Invalid feed');
$articles = [];
foreach ($feed->channel->item as $item) {
    $guid = (string)$item->guid;
    if (!str_starts_with($guid,SITE.'/blog/')) throw new RuntimeException('Invalid article URL');
    if (queryDb('SELECT 1 FROM seen WHERE guid=?',[$guid])->fetchColumn()) continue;
    $content = (string)$item->children('http://purl.org/rss/1.0/modules/content/')->encoded;
    if (trim($content)==='') throw new RuntimeException('Missing article content');
    $articles[$guid] = '<h1 style="font:700 29px Arial"><a href="'.htmlspecialchars($guid).'">'
        .htmlspecialchars((string)$item->title).'</a></h1>'.$content;
}
$initialized = queryDb("SELECT 1 FROM editions WHERE day='baseline'")->fetchColumn();
if ($mode === 'initialize' && !$initialized) {
    $db->beginTransaction();
    foreach (array_keys($articles) as $guid) queryDb('INSERT INTO seen VALUES(?)',[$guid]);
    queryDb("INSERT INTO editions VALUES('baseline',NULL,'[]',1)");
    $db->commit();
    exit;
}
if ($mode !== 'deliver' || !$initialized) throw new RuntimeException('Initialize once before delivery');
if (date('H:i') < '09:00') exit;
$pending = queryDb('SELECT * FROM editions WHERE done=0 LIMIT 1')->fetch(PDO::FETCH_ASSOC);
if (!$pending) {
    if (!$articles || queryDb('SELECT 1 FROM editions WHERE day=?',[$day])->fetchColumn()) exit;
    $template = file_get_contents(dirname(__DIR__).'/newsletter-template.html');
    if (!$template || !str_contains($template,'<!-- ARTICLES -->') || !str_contains($template,'{{{RESEND_UNSUBSCRIBE_URL}}}'))
        throw new RuntimeException('Invalid newsletter template');
    $address = trim($config['mailing_address'] ?? '');
    if ($address === '' || !str_contains($template,'<!-- MAILING_ADDRESS -->'))
        throw new RuntimeException('Missing newsletter mailing address');
    $template = str_replace('<!-- MAILING_ADDRESS -->',htmlspecialchars($address,ENT_QUOTES,'UTF-8'),$template);
    $html = str_replace('<!-- ARTICLES -->',implode('<hr>',array_reverse($articles)),$template);
    $draft = resend('broadcasts',[
        'segment_id'=>$config['segment'], 'from'=>SENDER, 'name'=>'Inference Weather '.$day,
        'subject'=>'Inference Weather · '.date('j M Y'), 'html'=>$html, 'send'=>false
    ]);
    if (empty($draft['id'])) throw new RuntimeException('Missing draft ID');
    $pending = ['day'=>$day,'draft'=>$draft['id'],'items'=>json_encode(array_keys($articles),JSON_THROW_ON_ERROR)];
    queryDb('INSERT INTO editions VALUES(?,?,?,0)',array_values($pending));
    $send = true;
} else {
    // Reconcile ambiguous API timeouts against the original broadcast.
    $status = resend('broadcasts/'.$pending['draft'])['status'] ?? '';
    if (!in_array($status,['draft','sent','sending','queued','scheduled'],true))
        throw new RuntimeException('Review broadcast status in Resend');
    $send = $status === 'draft';
}
if ($send) resend('broadcasts/'.$pending['draft'].'/send',[]);
$db->beginTransaction();
foreach (json_decode($pending['items'],true,512,JSON_THROW_ON_ERROR) as $guid)
    queryDb('INSERT OR IGNORE INTO seen VALUES(?)',[$guid]);
queryDb('UPDATE editions SET done=1 WHERE day=?',[$pending['day']]);
$db->commit();
