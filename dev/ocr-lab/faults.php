<?php
/** Local CLI-only test helper. The /proof mount is not web-served or shipped in the app. */
declare(strict_types=1);
define('OC_CONSOLE', 1);
require '/var/www/html/lib/base.php';
$uid = $argv[1] ?? '';
if (!str_starts_with($uid, 'ocr')) { throw new RuntimeException('test users only'); }
$id = $argv[2] ?? ''; $action = $argv[3] ?? '';
$config = \OC::$server->get(\OCP\IConfig::class);
$root = $config->getSystemValue('datadirectory') . '/appdata_' . $config->getSystemValue('instanceid') . '/paperflow_ocr';
$w = new \OCA\Paperflow\Service\OcrWorkspace($root);
if ($action === 'expire') { $w->update($uid, $id, function (&$d) { $d['expires'] = time() - 1; }); }
if ($action === 'stale') { $w->update($uid, $id, function (&$d) { $d['attempts']['1111111111111111'] = ['id' => '1111111111111111', 'status' => 'running', 'source' => 'server', 'started' => time() - 1000]; }); }
if ($action === 'cleanup') { \OC::$server->get(\OCA\Paperflow\Service\OcrImports::class)->cleanup(); }
if ($action === 'exists') { echo is_file($w->path($uid, $id) . '/original') ? 'yes' : 'no'; }

if ($action === 'pending') {
 $folder=\OC::$server->get(\OCP\Files\IRootFolder::class)->getUserFolder($uid);
 $temp=$folder->nodeExists('.paperflow-imports')?$folder->get('.paperflow-imports'):$folder->newFolder('.paperflow-imports');
 $node=$temp->newFile($id.'.pending','synthetic interrupted commit');
 $w->update($uid,$id,function(&$d)use($node){$d['status']='committing';$d['fileId']=$node->getId();});
}
if ($action === 'pending-exists') {
 $folder=\OC::$server->get(\OCP\Files\IRootFolder::class)->getUserFolder($uid);
 echo $folder->nodeExists('.paperflow-imports/'.$id.'.pending')?'yes':'no';
}
if (preg_match('/^process-(\d+)$/D', $action, $match) || $action === 'raw') {
 $server=\OC::$server; $processor=$server->get(\OCA\Paperflow\Service\Processor::class);
 $folder=$server->get(\OCP\Files\IRootFolder::class)->getUserFolder($uid);
 if ($action === 'raw') {
  $file=$processor->ensureInbox($uid)->newFile('raw-mixed-'.bin2hex(random_bytes(5)).'.pdf',file_get_contents('/var/www/html/custom_apps/paperflow/tests/fixtures/ocr/mixed-page.pdf'));
 } else {$file=$folder->getById((int)$match[1])[0];}
 $fileId=$file->getId(); $processor->processFile($uid,$file); $file=$folder->getById($fileId)[0];
 $store=$server->get(\OCA\Paperflow\Db\Store::class);$doc=$store->byFileId($uid,$file->getId());$text=$store->getText($uid,$doc['id']);
 echo json_encode(['engine'=>$doc['engine'],'status'=>$doc['status'],'amount'=>$doc['amount'],'invoiceNo'=>$doc['invoiceNo'],
  'scan'=>str_contains($text,'IMAGEPARTMARKER'),'digital'=>str_contains($text,'DIGITALANCHOR'),
  'sha256'=>hash('sha256',$file->getContent()),'ocrImport'=>$doc['fields']['ocrImport']??null,'assessment'=>$doc['fields']['ocrAssessment']??null]);
}
