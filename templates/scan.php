<?php
declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Paperflow Scan - complete standalone document (rendered "blank", without the Nextcloud layout), see ScanController.
 * @var array $_
 */
$nonce = (string)($_['cspNonce'] ?? '');
?>
<!DOCTYPE html>
<html lang="<?php p($_['lang']); ?>" class="pfs-html">
<head>
<meta charset="utf-8">
<title><?php p($_['title']); ?></title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="<?php p($_['bg']); ?>">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Scan">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="format-detection" content="telephone=no">
<meta name="referrer" content="same-origin">
<meta name="robots" content="noindex, nofollow">
<link rel="manifest" href="<?php p($_['manifest']); ?>">
<link rel="apple-touch-icon" sizes="180x180" href="<?php p($_['apple']); ?>">
<link rel="icon" type="image/png" sizes="192x192" href="<?php p($_['icon']); ?>">
<?php foreach ($_['css'] as $css) { ?>
<link rel="stylesheet" href="<?php p($css); ?>">
<?php } ?>
</head>
<body class="pfs-body">
<div id="pf-scan"
	data-lang="<?php p($_['lang']); ?>"
	data-browser-ocr="<?php p($_['browserOcr'] ? '1' : '0'); ?>"
	data-scan-auto="<?php p($_['scanAuto'] ? '1' : '0'); ?>"
	data-uid="<?php p($_['uid']); ?>"
	data-inbox="<?php p($_['inbox']); ?>"
	data-spaces="<?php p($_['spaces']); ?>"
	data-dav="<?php p($_['dav']); ?>"
	data-app="<?php p($_['app']); ?>"
	data-sw="<?php p($_['sw']); ?>"
	data-scope="<?php p($_['scan']); ?>"
	data-requesttoken="<?php p($_['requesttoken']); ?>">
	<noscript><p style="color:#fff;padding:24px"><?php p($_['title']); ?> needs JavaScript.</p></noscript>
</div>
<?php foreach ($_['js'] as $js) { ?>
<script nonce="<?php p($nonce); ?>" src="<?php p($js); ?>"></script>
<?php } ?>
</body>
</html>
