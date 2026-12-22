<?php
// Contact form handler for the LIB site. Messages go to every address in $recipients.
// Answers with JSON: {"ok": true} or {"ok": false, "error": "..."}.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    echo json_encode(['ok' => false, 'error' => 'method']);
    exit;
}

// Spam trap: the hidden "website" field is empty for people
if (!empty($_POST['website'])) {
    echo json_encode(['ok' => true]);
    exit;
}

$recipients = ['office@lab-ib.com.ua', 'viktoriyaped@wellagro.com.ua'];
$to = implode(', ', $recipients);

$clean = static function ($value) {
    return trim(strip_tags(is_string($value) ? $value : ''));
};

$name    = str_replace(["\r", "\n"], ' ', $clean($_POST['name'] ?? ''));
$email   = trim(is_string($_POST['email'] ?? null) ? $_POST['email'] : '');
$message = $clean($_POST['message'] ?? '');
$lang    = in_array($_POST['lang'] ?? '', ['en', 'uk', 'pl', 'es'], true) ? $_POST['lang'] : 'en';

if ($name === '' || $message === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)
    || mb_strlen($name) > 150 || mb_strlen($email) > 254 || mb_strlen($message) > 5000) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'validation']);
    exit;
}

// The sender domain is fixed: the Host header comes from the visitor and must not pick it
$domain = 'lab-ib.com.ua';
$from   = 'no-reply@' . $domain;
$langNames = ['en' => 'English', 'uk' => 'українська', 'pl' => 'polski', 'es' => 'español'];

$subject = '=?UTF-8?B?' . base64_encode('Новий запит із сайту ЛІБ') . '?=';
$body  = "Ім'я: $name\n";
$body .= "Email: $email\n";
$body .= 'Мова сайту: ' . $langNames[$lang] . "\n\n";
$body .= "Повідомлення:\n$message\n\n";
$body .= "---\nIP: " . ($_SERVER['REMOTE_ADDR'] ?? '') . "\nСайт: https://www.$domain/\n";

$headers  = "MIME-Version: 1.0\r\n";
$headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
$headers .= "Content-Transfer-Encoding: 8bit\r\n";
$headers .= 'From: =?UTF-8?B?' . base64_encode('Сайт ЛІБ') . "?= <$from>\r\n";
$headers .= "Reply-To: $email\r\n";

$sent = @mail($to, $subject, $body, $headers, '-f' . $from);

if ($sent) {
    echo json_encode(['ok' => true]);
} else {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'mail']);
}
