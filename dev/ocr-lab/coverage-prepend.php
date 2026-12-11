<?php
/** Local acceptance instrumentation only. Not part of the app package. No variables or document contents recorded. */
if (!function_exists('xdebug_start_code_coverage')) { return; }
$base = '/var/www/html/custom_apps/paperflow/';
$paths = ['lib/Domain/OcrResult.php', 'lib/Service/OcrImports.php', 'lib/Service/OcrWorkspace.php', 'lib/Service/ServerOcr.php', 'lib/Controller/OcrImportsController.php', 'lib/BackgroundJob/OcrAttemptJob.php', 'lib/BackgroundJob/OcrCleanupJob.php'];
xdebug_set_filter(XDEBUG_FILTER_CODE_COVERAGE, XDEBUG_PATH_INCLUDE, array_map(fn ($p) => $base . $p, $paths));
xdebug_start_code_coverage(XDEBUG_CC_UNUSED | XDEBUG_CC_DEAD_CODE | XDEBUG_CC_BRANCH_CHECK);
register_shutdown_function(function (): void {
    $data = xdebug_get_code_coverage(); xdebug_stop_code_coverage();
    $data = array_filter($data, fn ($path) => str_starts_with($path, '/var/www/html/custom_apps/paperflow/lib/'), ARRAY_FILTER_USE_KEY);
    foreach ($data as &$file) { if (empty($file['functions'])) { continue; } foreach ($file['functions'] as &$fn) { unset($fn['paths']); } unset($fn); } unset($file);
    file_put_contents('/coverage/' . bin2hex(random_bytes(12)) . '.json', json_encode($data));
});
