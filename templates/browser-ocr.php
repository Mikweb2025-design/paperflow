<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
$nonce = (string)($_['cspNonce'] ?? '');
?>
<!DOCTYPE html>
<html lang="<?php p($_['lang']); ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Paperflow · Browser OCR</title>
<link rel="stylesheet" href="<?php p($_['css']); ?>">
</head>
<body>
<main id="pf-browser-ocr"
	data-lang="<?php p($_['lang']); ?>"
	data-embedded="<?php p($_['embedded'] ? '1' : '0'); ?>"
	data-font-assets="<?php p($_['fontAssets']); ?>"
	data-assets="<?php p($_['assets']); ?>"
	data-data-assets="<?php p($_['dataAssets']); ?>"
	data-inbox="<?php p($_['inbox']); ?>"
	data-dav="<?php p($_['dav']); ?>"
	data-app="<?php p($_['app']); ?>"
	data-requesttoken="<?php p($_['requesttoken']); ?>">
<noscript>Browser OCR needs JavaScript.</noscript>
</main>
<?php foreach ($_['js'] as $js) { ?>
<script nonce="<?php p($nonce); ?>" src="<?php p($js); ?>"></script>
<?php } ?>
</body>
</html>
